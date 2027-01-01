import { findNearbyMuseums } from '@modules/chat/useCase/enrichment/nearby-museums.provider';
import { isValidSessionListCursor } from '@modules/chat/useCase/image/chat-image.helpers';
import { keepUnlessErased } from '@shared/cache/keep-unless-erased';
import { invalidInput } from '@shared/errors/app.error';
import { nonEmpty } from '@shared/utils/defaults';
import { env } from '@src/config/env';

import { ensureSessionAccess } from './session-access';
import { forgetSessionPages } from './session-cache';
import { toPageLimit, toSessionDTO, toSessionMessageView, withHttpsImages } from './session.view';
import { emptyContext } from './visit-context';

import type {
  CreateSessionInput,
  MessagePageQuery,
  VisitContext,
} from '@modules/chat/domain/chat.types';
import type {
  ChatRepository,
  ChatSessionsPage,
  SessionMessagesPage,
} from '@modules/chat/domain/session/chat.repository.interface';
import type { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import type {
  CreateSessionResult,
  DeleteSessionResult,
  SessionResult,
  ListSessionsResult,
} from '@modules/chat/useCase/orchestration/chat.service.types';
import type { IMuseumRepository } from '@modules/museum/domain/museum/museum.repository.interface';
import type { CacheService } from '@shared/cache/cache.port';

export const deriveLastArtworkTitle = (
  visitContext: VisitContext | null | undefined,
): string | null => {
  const artworks = visitContext?.artworksDiscussed;
  if (!Array.isArray(artworks) || artworks.length === 0) {
    return null;
  }
  const last = artworks[artworks.length - 1];
  const title = typeof last.title === 'string' ? last.title.trim() : '';
  return title.length > 0 ? title : null;
};

const toSessionSummary = ({
  session,
  preview,
  messageCount,
}: ChatSessionsPage['sessions'][number]): ListSessionsResult['sessions'][number] => ({
  id: session.id,
  locale: session.locale,
  museumMode: session.museumMode,
  title: session.title ?? null,
  museumName: session.museumName ?? null,
  museumId: session.museumId ?? null,
  lastArtworkTitle: deriveLastArtworkTitle(session.visitContext),
  createdAt: session.createdAt.toISOString(),
  updatedAt: session.updatedAt.toISOString(),
  intent: session.intent,
  preview: preview && {
    text: nonEmpty(preview.text) ?? '[Image message]',
    createdAt: preview.createdAt.toISOString(),
    role: preview.role,
  },
  messageCount,
});

interface ChatSessionServiceDeps {
  repository: ChatRepository;
  cache?: CacheService;
  museumRepository?: IMuseumRepository;
}

const onOneLine = (text: string | undefined): string | undefined =>
  nonEmpty(text?.replace(/[\s\p{Cc}]+/gu, ' ').trim());

export class ChatSessionService {
  private readonly repository: ChatRepository;
  private readonly cache?: CacheService;
  private readonly museumRepository?: IMuseumRepository;

  constructor(deps: ChatSessionServiceDeps) {
    this.repository = deps.repository;
    this.cache = deps.cache;
    this.museumRepository = deps.museumRepository;
  }

  async createSession(input: CreateSessionInput): Promise<CreateSessionResult> {
    if (input.userId !== undefined && (!Number.isInteger(input.userId) || input.userId <= 0)) {
      throw invalidInput('userId must be a positive integer');
    }

    const museum = await this.resolveMuseumInfo(input);

    const session = await this.repository.createSession({
      userId: input.userId,
      locale: input.locale,
      museumMode: input.museumMode,
      intent: input.intent ?? 'default',
      coordinates: input.coordinates,
      ...museum,
    });

    if (this.cache && input.userId) {
      await this.cache.delByPrefix(`sessions:user:${String(input.userId)}:`);
    }

    return toSessionDTO(session);
  }

  private async findMuseum({
    museumId,
    museumName,
    museumAddress,
  }: CreateSessionInput): Promise<
    Pick<VisitContext, 'museumName' | 'museumAddress' | 'museumDescription'> & { museumId?: number }
  > {
    const museum = museumId ? await this.museumRepository?.findById(museumId) : null;
    if (museum) {
      return {
        museumId: museum.id,
        museumName: museum.name,
        museumAddress: museum.address ?? undefined,
        museumDescription: museum.description ?? undefined,
      };
    }
    return {
      museumId: this.museumRepository ? undefined : museumId,
      museumName: onOneLine(museumName),
      museumAddress: onOneLine(museumAddress),
      museumDescription: undefined,
    };
  }

  private async resolveMuseumInfo(input: CreateSessionInput): Promise<{
    museumId: number | undefined;
    museumName: string | undefined;
    visitContext: VisitContext | undefined;
  }> {
    const { museumId, ...place } = await this.findMuseum(input);
    const { museumName } = place;
    const visitContext = museumName
      ? { ...emptyContext(), ...place, museumConfidence: 1 }
      : undefined;

    const nearbyMuseums =
      input.coordinates && this.museumRepository
        ? await findNearbyMuseums(
            input.coordinates.lat,
            input.coordinates.lng,
            this.museumRepository,
          )
        : [];
    if (nearbyMuseums.length === 0) return { museumId, museumName, visitContext };
    return {
      museumId,
      museumName,
      visitContext: { ...(visitContext ?? emptyContext()), nearbyMuseums },
    };
  }

  private async cachedPage<T extends object>(
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
    conversationOf: (page: T) => string | undefined,
  ): Promise<T> {
    const cache = this.cache;
    if (!cache) return await load();
    const cached = await cache.get<T>(key);
    if (cached) return cached;
    const page = await load();
    const conversation = conversationOf(page);
    await keepUnlessErased(
      cache,
      key,
      async () => {
        await cache.set(key, page, ttlSeconds);
      },
      async () => !conversation || (await this.repository.getSessionById(conversation)) !== null,
    );
    return page;
  }

  async getSession(
    sessionId: string,
    page: MessagePageQuery,
    currentUserId?: number,
  ): Promise<SessionResult> {
    const session = await ensureSessionAccess(sessionId, this.repository, currentUserId);

    const limit = toPageLimit(page.limit);
    const cacheKey = `session:${sessionId}:${page.cursor ?? 'first'}:${String(limit)}`;

    return withHttpsImages(
      await this.cachedPage(
        cacheKey,
        env.cache?.sessionTtlSeconds ?? 3600,
        () => this.loadSessionPage(session, page.cursor, limit),
        () => session.id,
      ),
    );
  }

  private async loadSessionPage(
    session: ChatSession,
    cursor: string | undefined,
    limit: number,
  ): Promise<SessionResult> {
    const rows: SessionMessagesPage = await this.repository.listSessionMessages({
      sessionId: session.id,
      limit,
      cursor,
    });

    return {
      session: toSessionDTO(session),
      messages: rows.messages.map(toSessionMessageView),
      page: {
        nextCursor: rows.nextCursor,
        hasMore: rows.hasMore,
        limit,
      },
    };
  }

  async listSessions(page: MessagePageQuery, currentUserId?: number): Promise<ListSessionsResult> {
    if (currentUserId === undefined || !Number.isInteger(currentUserId) || currentUserId <= 0) {
      throw invalidInput('Authenticated user id is required');
    }
    const userId = currentUserId;

    if (page.cursor && !isValidSessionListCursor(page.cursor)) {
      throw invalidInput('Invalid cursor format');
    }

    const limit = toPageLimit(page.limit);
    const cacheKey = `sessions:user:${String(userId)}:${page.cursor ?? 'first'}:${String(limit)}`;

    return await this.cachedPage(
      cacheKey,
      env.cache?.listTtlSeconds ?? 300,
      async () => {
        const { sessions, nextCursor, hasMore } = await this.repository.listSessions({
          userId,
          limit,
          cursor: page.cursor,
        });
        return { sessions: sessions.map(toSessionSummary), page: { nextCursor, hasMore, limit } };
      },
      ({ sessions }) => sessions.at(0)?.id,
    );
  }

  async deleteSessionIfEmpty(
    sessionId: string,
    currentUserId?: number,
  ): Promise<DeleteSessionResult> {
    const session = await ensureSessionAccess(sessionId, this.repository, currentUserId);

    const deleted = await this.repository.deleteSessionIfEmpty(sessionId);

    if (deleted) await forgetSessionPages(this.cache, sessionId, session.user?.id);

    return {
      sessionId,
      deleted,
    };
  }

  async archiveSession(sessionId: string, currentUserId?: number): Promise<DeleteSessionResult> {
    const { deleted } = await this.deleteSessionIfEmpty(sessionId, currentUserId);
    if (!deleted) {
      await this.repository.archiveSession(sessionId);
      await forgetSessionPages(this.cache, sessionId, currentUserId);
    }
    return { sessionId, deleted: true };
  }
}

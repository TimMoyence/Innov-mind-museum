import { z } from 'zod';

import { ArtworkMatch } from '@modules/chat/domain/art-keyword/artworkMatch.entity';
import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { MessageFeedback } from '@modules/chat/domain/message/messageFeedback.entity';
import { MessageReport } from '@modules/chat/domain/message/messageReport.entity';
import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import { CursorCodec } from '@shared/pagination/cursor-codec';
import { nonEmpty } from '@shared/utils/defaults';

import {
  clearMessageAudio,
  findAudioRefsByUserId,
  findLegacyImageRefsByUserId,
  updateMessageAudio,
} from './chat-repository-audio';
import {
  deleteMessageFeedback,
  getMessageFeedback,
  listMessageFeedbackForUser,
  listMessageReportsForUser,
  upsertMessageFeedback,
} from './chat-repository-feedback';
import {
  fetchMessageCounts,
  fetchMessagePreviews,
  exportUserChatData,
} from './chat-repository-queries';

import type { UserChatExportData } from '@modules/auth/domain/exportUserData.types';
import type { CreateSessionInput } from '@modules/chat/domain/chat.types';
import type { FeedbackValue } from '@modules/chat/domain/message/messageFeedback.entity';
import type {
  ChatRepository,
  ChatSessionsPage,
  ChatMessageWithSessionOwnership,
  PersistMessageInput,
  PersistMessageReportInput,
  ListSessionsParams,
  ListSessionMessagesParams,
  SessionMessagesPage,
} from '@modules/chat/domain/session/chat.repository.interface';
import type { DataSource, EntityManager, Repository } from 'typeorm';

const messageCursor = new CursorCodec(z.object({ createdAt: z.string(), id: z.string() }));
const sessionCursor = new CursorCodec(z.object({ updatedAt: z.string(), id: z.string() }));

const MAX_PAGE_SIZE = 50;

const applySessionUpdates = (
  session: ChatSession,
  updates: PersistMessageInput['sessionUpdates'],
): void => {
  if (!updates) return;
  if (updates.title !== undefined) session.title = updates.title;
  if (updates.museumName !== undefined) session.museumName = updates.museumName;
  if (updates.visitContext !== undefined) session.visitContext = updates.visitContext;
  if (updates.locale !== undefined) session.locale = updates.locale;
};

export class TypeOrmChatRepository implements ChatRepository {
  private readonly sessionRepo: Repository<ChatSession>;
  private readonly messageRepo: Repository<ChatMessage>;
  private readonly reportRepo: Repository<MessageReport>;
  private readonly feedbackRepo: Repository<MessageFeedback>;

  constructor(dataSource: DataSource) {
    this.sessionRepo = dataSource.getRepository(ChatSession);
    this.messageRepo = dataSource.getRepository(ChatMessage);
    this.reportRepo = dataSource.getRepository(MessageReport);
    this.feedbackRepo = dataSource.getRepository(MessageFeedback);
  }

  async createSession(input: CreateSessionInput): Promise<ChatSession> {
    const session = this.sessionRepo.create({
      locale: nonEmpty(input.locale) ?? null,
      museumMode: input.museumMode ?? false,
      intent: input.intent ?? 'default',
      user: input.userId ? { id: input.userId } : null,
      museumId: input.museumId ?? null,
      museumName: input.museumName ?? null,
      title: input.museumName ?? null,
      coordinates: input.coordinates ?? null,
      visitContext: input.visitContext ?? null,
    });

    return await this.sessionRepo.save(session);
  }

  async getSessionById(sessionId: string): Promise<ChatSession | null> {
    return await this.sessionRepo.findOne({
      where: { id: sessionId },
      relations: {
        user: true,
      },
    });
  }

  async getMessageById(messageId: string): Promise<ChatMessageWithSessionOwnership | null> {
    const message = await this.messageRepo.findOne({
      where: { id: messageId },
      relations: {
        session: {
          user: true,
        },
      },
    });

    if (!message?.session) {
      return null;
    }

    return {
      message,
      session: message.session,
    };
  }

  async deleteSessionIfEmpty(sessionId: string): Promise<boolean> {
    return await this.sessionRepo.manager.transaction(async (transactionManager) => {
      const sessionRepository = transactionManager.getRepository(ChatSession);
      const messageRepository = transactionManager.getRepository(ChatMessage);

      const session = await sessionRepository.findOne({
        where: { id: sessionId },
      });

      if (!session) {
        return false;
      }

      const messageCount = await messageRepository
        .createQueryBuilder('message')
        .where('message.sessionId = :sessionId', { sessionId })
        .getCount();

      if (messageCount > 0) {
        return false;
      }

      const deletion = await sessionRepository.delete({ id: sessionId });
      return Boolean(deletion.affected && deletion.affected > 0);
    });
  }

  async archiveSession(sessionId: string): Promise<void> {
    await this.sessionRepo.update(
      { id: sessionId },
      { archivedAt: new Date(), updatedAt: () => '"updatedAt"' },
    );
  }

  private async saveArtworkMatch(
    transactionManager: EntityManager,
    messageId: string,
    match: NonNullable<PersistMessageInput['artworkMatch']>,
  ): Promise<void> {
    const repository = transactionManager.getRepository(ArtworkMatch);
    await repository.save(
      repository.create({
        artworkId: match.artworkId ?? null,
        title: match.title ?? null,
        artist: match.artist ?? null,
        confidence: match.confidence ?? 0,
        source: match.source ?? null,
        room: match.room ?? null,
        message: { id: messageId },
      }),
    );
  }

  private async persistMessageWithinTx(
    transactionManager: EntityManager,
    input: PersistMessageInput,
  ): Promise<ChatMessage> {
    const messageRepository = transactionManager.getRepository(ChatMessage);
    const sessionRepository = transactionManager.getRepository(ChatSession);

    const entity = messageRepository.create({
      role: input.role,
      text: input.text ?? null,
      imageRef: input.imageRef ?? null,
      metadata: input.metadata ?? null,
      cacheKey: input.cacheKey ?? null,
      session: { id: input.sessionId } as ChatSession,
    });

    const saved = await messageRepository.save(entity);

    if (input.artworkMatch) {
      await this.saveArtworkMatch(transactionManager, saved.id, input.artworkMatch);
    }

    const session = await sessionRepository.findOne({
      where: { id: input.sessionId },
      lock: { mode: 'for_no_key_update' },
    });
    if (session) {
      session.updatedAt = new Date();
      applySessionUpdates(session, input.sessionUpdates);
      await sessionRepository.save(session);
    }

    return saved;
  }

  async persistMessage(input: PersistMessageInput): Promise<ChatMessage> {
    return await this.messageRepo.manager.transaction((tx) =>
      this.persistMessageWithinTx(tx, input),
    );
  }

  async persistBlockedExchange(input: {
    userMessage: PersistMessageInput;
    refusal: PersistMessageInput;
  }): Promise<{ userMessage: ChatMessage; refusal: ChatMessage }> {
    return await this.messageRepo.manager.transaction(async (tx) => {
      const userMessage = await this.persistMessageWithinTx(tx, input.userMessage);
      const refusal = await this.persistMessageWithinTx(tx, input.refusal);
      return { userMessage, refusal };
    });
  }

  async listSessionMessages({
    sessionId,
    limit,
    cursor,
  }: ListSessionMessagesParams): Promise<SessionMessagesPage> {
    const effectiveLimit = Math.max(1, Math.min(limit, MAX_PAGE_SIZE));
    const queryBuilder = this.messageRepo
      .createQueryBuilder('message')
      .leftJoin('message.session', 'session')
      .where('session.id = :sessionId', { sessionId })
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(effectiveLimit + 1);

    if (cursor) {
      const decodedCursor = messageCursor.decode(cursor);
      if (decodedCursor) {
        queryBuilder.andWhere(
          '(message.createdAt < :cursorDate OR (message.createdAt = :cursorDate AND message.id < :cursorId))',
          {
            cursorDate: decodedCursor.createdAt,
            cursorId: decodedCursor.id,
          },
        );
      }
    }

    const rows = await queryBuilder.getMany();
    const hasMore = rows.length > effectiveLimit;
    const messages = hasMore ? rows.slice(0, effectiveLimit) : rows;
    const last = messages[messages.length - 1];
    const nextCursor = hasMore
      ? messageCursor.encode({
          createdAt: last.createdAt.toISOString(),
          id: last.id,
        })
      : null;

    return {
      messages: [...messages].reverse(),
      hasMore,
      nextCursor,
    };
  }

  async listSessionHistory(sessionId: string, limit: number): Promise<ChatMessage[]> {
    const rows = await this.messageRepo
      .createQueryBuilder('message')
      .leftJoin('message.session', 'session')
      .where('session.id = :sessionId', { sessionId })
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(Math.max(1, Math.min(limit, MAX_PAGE_SIZE)))
      .getMany();

    return [...rows].reverse();
  }

  async findLookedAtMessage(sessionId: string): Promise<ChatMessage | null> {
    return await this.messageRepo
      .createQueryBuilder('message')
      .where('message.sessionId = :sessionId', { sessionId })
      .andWhere(
        `((message.role = 'user' AND message.imageRef IS NOT NULL)
          OR message.metadata -> 'detectedArtwork' ->> 'title' <> ''
          OR message.metadata ->> 'compareResults' IS NOT NULL)`,
      )
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(1)
      .getOne();
  }

  async listSessions({ userId, limit, cursor }: ListSessionsParams): Promise<ChatSessionsPage> {
    const effectiveLimit = Math.max(1, Math.min(limit, MAX_PAGE_SIZE));
    const queryBuilder = this.sessionRepo
      .createQueryBuilder('session')
      .where('session."userId" = :userId', { userId })
      .andWhere('session.archivedAt IS NULL')
      .orderBy('session.updatedAt', 'DESC')
      .addOrderBy('session.id', 'DESC')
      .take(effectiveLimit + 1);

    if (cursor) {
      const decodedCursor = sessionCursor.decode(cursor);
      if (decodedCursor) {
        queryBuilder.andWhere(
          '(session.updatedAt < :cursorUpdatedAt OR (session.updatedAt = :cursorUpdatedAt AND session.id < :cursorId))',
          {
            cursorUpdatedAt: decodedCursor.updatedAt,
            cursorId: decodedCursor.id,
          },
        );
      }
    }

    const rows = await queryBuilder.getMany();
    const hasMore = rows.length > effectiveLimit;
    const sessions = hasMore ? rows.slice(0, effectiveLimit) : rows;
    const last = sessions[sessions.length - 1];
    const nextCursor = hasMore
      ? sessionCursor.encode({
          updatedAt: last.updatedAt.toISOString(),
          id: last.id,
        })
      : null;

    const sessionIds = sessions.map((session) => session.id);
    if (!sessionIds.length) {
      return {
        sessions: [],
        hasMore,
        nextCursor,
      };
    }

    const [countBySessionId, previewBySessionId] = await Promise.all([
      fetchMessageCounts(this.messageRepo, sessionIds),
      fetchMessagePreviews(this.messageRepo, sessionIds),
    ]);

    return {
      sessions: sessions.map((session) => ({
        session,
        preview: previewBySessionId.get(session.id),
        messageCount: countBySessionId.get(session.id) ?? 0,
      })),
      hasMore,
      nextCursor,
    };
  }

  async hasMessageReport(messageId: string, userId: number): Promise<boolean> {
    const count = await this.reportRepo.count({
      where: { message: { id: messageId }, userId },
    });
    return count > 0;
  }

  async persistMessageReport(input: PersistMessageReportInput): Promise<void> {
    const entity = this.reportRepo.create({
      message: { id: input.messageId },
      userId: input.userId,
      reason: input.reason,
      comment: input.comment ?? null,
    });

    await this.reportRepo.save(entity);
  }

  async exportUserData(userId: number): Promise<UserChatExportData> {
    return await exportUserChatData(this.sessionRepo, userId);
  }

  async upsertMessageFeedback(
    messageId: string,
    userId: number,
    value: FeedbackValue,
  ): Promise<void> {
    await upsertMessageFeedback(this.feedbackRepo, messageId, userId, value);
  }

  async deleteMessageFeedback(messageId: string, userId: number): Promise<void> {
    await deleteMessageFeedback(this.feedbackRepo, messageId, userId);
  }

  async getMessageFeedback(
    messageId: string,
    userId: number,
  ): Promise<{ value: FeedbackValue } | null> {
    return await getMessageFeedback(this.feedbackRepo, messageId, userId);
  }

  async updateMessageAudio(
    messageId: string,
    input: { audioUrl: string; audioGeneratedAt: Date; audioVoice: string },
  ): Promise<void> {
    await updateMessageAudio(this.messageRepo, messageId, input);
  }

  async clearMessageAudio(messageId: string): Promise<void> {
    await clearMessageAudio(this.messageRepo, messageId);
  }

  async findLegacyImageRefsByUserId(userId: number): Promise<string[]> {
    return await findLegacyImageRefsByUserId(this.messageRepo, userId);
  }

  async findAudioRefsByUserId(userId: number): Promise<string[]> {
    return await findAudioRefsByUserId(this.messageRepo, userId);
  }

  async listMessageFeedbackForUser(userId: number) {
    return await listMessageFeedbackForUser(this.feedbackRepo, userId);
  }

  async listMessageReportsForUser(userId: number) {
    return await listMessageReportsForUser(this.reportRepo, userId);
  }

  async updateSessionContext(
    sessionId: string,
    patch: { currentArtworkId?: string | null; currentRoom?: string | null },
  ): Promise<void> {
    const updates: Partial<Pick<ChatSession, 'currentArtworkId' | 'currentRoom'>> = {};
    if (Object.prototype.hasOwnProperty.call(patch, 'currentArtworkId')) {
      updates.currentArtworkId = patch.currentArtworkId ?? null;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'currentRoom')) {
      updates.currentRoom = patch.currentRoom ?? null;
    }
    if (Object.keys(updates).length === 0) return;
    await this.sessionRepo.update({ id: sessionId }, updates);
  }
}

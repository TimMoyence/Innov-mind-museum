import { In, type Repository } from 'typeorm';

import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';

import type { ChatRole } from '@modules/chat/domain/chat.types';
import type { UserChatExportData } from '@modules/chat/domain/session/chat.repository.interface';

const MAX_PAGE_SIZE = 50;

const SESSION_ID_COLUMN = 'message.sessionId';

export async function fetchMessageCounts(
  messageRepo: Repository<ChatMessage>,
  sessionIds: string[],
): Promise<Map<string, number>> {
  const messageCounts = await messageRepo
    .createQueryBuilder('message')
    .select(SESSION_ID_COLUMN, 'sessionId')
    .addSelect('COUNT(message.id)', 'messageCount')
    .where('message.sessionId IN (:...sessionIds)', { sessionIds })
    .groupBy(SESSION_ID_COLUMN)
    .getRawMany<{ sessionId: string; messageCount: string }>();

  const countBySessionId = new Map<string, number>();
  for (const row of messageCounts) {
    countBySessionId.set(row.sessionId, Number(row.messageCount) || 0);
  }
  return countBySessionId;
}

export async function fetchMessagePreviews(
  messageRepo: Repository<ChatMessage>,
  sessionIds: string[],
): Promise<Map<string, { role: ChatRole; text: string | null; createdAt: Date }>> {
  const previewRows = await messageRepo
    .createQueryBuilder('message')
    .select(SESSION_ID_COLUMN, 'sessionId')
    .addSelect('message.role', 'role')
    .addSelect('message.text', 'text')
    .addSelect('message.createdAt', 'createdAt')
    .where('message.sessionId IN (:...sessionIds)', { sessionIds })
    .distinctOn([SESSION_ID_COLUMN])
    .orderBy(SESSION_ID_COLUMN, 'ASC')
    .addOrderBy('message.createdAt', 'DESC')
    .addOrderBy('message.id', 'DESC')
    .getRawMany<{
      sessionId: string;
      role: ChatRole;
      text: string | null;
      createdAt: Date | string;
    }>();

  const previewBySessionId = new Map<
    string,
    { role: ChatRole; text: string | null; createdAt: Date }
  >();
  for (const row of previewRows) {
    previewBySessionId.set(row.sessionId, {
      role: row.role,
      text: row.text,
      createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt),
    });
  }
  return previewBySessionId;
}

type ExportedSession = UserChatExportData['sessions'][number];

const toExportedMessage = (message: ChatMessage): ExportedSession['messages'][number] => ({
  id: message.id,
  role: message.role,
  text: message.text,
  imageRef: message.imageRef,
  audioUrl: message.audioUrl ?? null,
  createdAt: message.createdAt.toISOString(),
  metadata: message.metadata,
  artworkMatches: message.artworkMatches.map((match) => ({
    artworkId: match.artworkId ?? null,
    title: match.title ?? null,
    artist: match.artist ?? null,
    confidence: match.confidence,
    source: match.source ?? null,
    room: match.room ?? null,
    createdAt: match.createdAt.toISOString(),
  })),
});

const toExportedSession = (session: ChatSession, messages: ChatMessage[]): ExportedSession => ({
  id: session.id,
  locale: session.locale,
  museumMode: session.museumMode,
  intent: session.intent,
  museumId: session.museumId ?? null,
  coordinates: session.coordinates ?? null,
  visitContext: session.visitContext ?? null,
  currentRoom: session.currentRoom ?? null,
  currentArtworkId: session.currentArtworkId ?? null,
  title: session.title ?? null,
  museumName: session.museumName ?? null,
  createdAt: session.createdAt.toISOString(),
  updatedAt: session.updatedAt.toISOString(),
  messages: messages.map(toExportedMessage),
});

export async function exportUserChatData(
  sessionRepo: Repository<ChatSession>,
  userId: number,
): Promise<UserChatExportData> {
  return await sessionRepo.manager.transaction('REPEATABLE READ', async (em) => {
    const sessionEM = em.getRepository(ChatSession);
    const messageEM = em.getRepository(ChatMessage);

    const allSessions: UserChatExportData['sessions'] = [];
    let offset = 0;

    for (;;) {
      const sessionBatch = await sessionEM.find({
        where: { user: { id: userId } },
        order: { createdAt: 'DESC' },
        take: MAX_PAGE_SIZE,
        skip: offset,
      });

      if (sessionBatch.length === 0) break;

      const sessionIds = sessionBatch.map((s) => s.id);
      const messages = await messageEM.find({
        where: { session: { id: In(sessionIds) } },
        relations: ['session', 'artworkMatches'],
        order: { createdAt: 'ASC' },
      });

      const messagesBySessionId = new Map<string, ChatMessage[]>();
      for (const msg of messages) {
        const sessionId = msg.session.id;
        const list = messagesBySessionId.get(sessionId) ?? [];
        list.push(msg);
        messagesBySessionId.set(sessionId, list);
      }

      for (const session of sessionBatch) {
        allSessions.push(toExportedSession(session, messagesBySessionId.get(session.id) ?? []));
      }

      if (sessionBatch.length < MAX_PAGE_SIZE) break;
      offset += MAX_PAGE_SIZE;
    }

    return { sessions: allSessions };
  });
}

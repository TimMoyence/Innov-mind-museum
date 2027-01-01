import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import { makeMessage, makeSession, makeSessionUser } from 'tests/helpers/chat/message.fixtures';

import type { DataSource } from 'typeorm';

export interface AskedFixture {
  text?: string | null;
  imageRef?: string;
  at?: Date;
}

interface VisitFixture {
  asked?: AskedFixture[];
  title?: string;
  museumName?: string;
  archivedAt?: Date;
}

export const seedQuestions = async (
  db: DataSource,
  personId: number,
  { asked = [{}], ...visit }: VisitFixture = {},
): Promise<string> => {
  const session = await db
    .getRepository(ChatSession)
    .save(makeSession({ id: undefined, user: makeSessionUser(personId), ...visit }));
  for (const { text = 'Qui a peint ce tableau ?', imageRef, at = new Date() } of asked) {
    for (const message of [
      { role: 'user' as const, text, imageRef, createdAt: at },
      { role: 'assistant' as const, text: 'Réponse du guide.', createdAt: at },
    ]) {
      await db
        .getRepository(ChatMessage)
        .save(makeMessage({ id: undefined, session, sessionId: session.id, ...message }));
    }
  }
  return session.id;
};

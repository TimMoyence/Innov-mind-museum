import { randomUUID } from 'node:crypto';

import {
  IsNull,
  LessThan,
  MoreThan,
  Not,
  type DataSource,
  type EntityManager,
  type Repository,
} from 'typeorm';

import { GUEST_QUESTIONS } from '@modules/auth/domain/guest/guest-trial';
import { User } from '@modules/auth/domain/user/user.entity';
import { UserMemory } from '@modules/chat/domain/memory/userMemory.entity';
import { isSharedAnswer } from '@modules/chat/useCase/llm/llm-cache.service';

import type {
  ErasedVisit,
  FileEraser,
  IGuestRepository,
} from '@modules/auth/domain/guest/guest.repository.interface';

const MOVE_TO_ACCOUNT = [
  'UPDATE "message_feedback" SET "userId" = $2 WHERE "userId" = $1',
  'UPDATE "message_reports" SET "userId" = $2 WHERE "userId" = $1',
  `UPDATE "user_consents" AS trial SET "user_id" = $2 WHERE trial."user_id" = $1
     AND NOT EXISTS (SELECT 1 FROM "user_consents" AS own
       WHERE own."user_id" = $2 AND own."scope" = trial."scope")`,
  `UPDATE "user_memories" SET "user_id" = $2 WHERE "user_id" = $1
     AND NOT EXISTS (SELECT 1 FROM "user_memories" AS own WHERE own."user_id" = $2)`,
  `UPDATE "users" AS account SET "audience_choice" = trial."audience_choice"
     FROM "users" AS trial
     WHERE trial."id" = $1 AND account."id" = $2 AND account."audience_choice" IS NULL`,
];

interface ErasedMessage {
  id: string;
  role: string;
  imageRef: string | null;
  audioUrl: string | null;
  cacheKey: string | null;
}

const isPresent = (value: string | null): value is string => Boolean(value);
const isOurFile = (ref: string): boolean => !/^https?:/i.test(ref);

const lockGuest = async (manager: EntityManager, guestId: number): Promise<User | null> =>
  await manager.findOne(User, {
    where: { id: guestId, guestSince: Not(IsNull()) },
    lock: { mode: 'pessimistic_write' },
  });

const eraseVisitOf = async (
  manager: EntityManager,
  guestId: number,
  files: FileEraser,
): Promise<ErasedVisit | null> => {
  if (!(await lockGuest(manager, guestId))) return null;
  await manager.query('SELECT 1 FROM "chat_sessions" WHERE "userId" = $1 FOR UPDATE', [guestId]);
  const [messages] = await manager.query<[ErasedMessage[], number]>(
    `DELETE FROM "chat_messages" AS message USING "chat_sessions" AS visit
       WHERE visit."id" = message."sessionId" AND visit."userId" = $1
       RETURNING message."id", message."role", message."imageRef", message."audioUrl",
         message."cache_key" AS "cacheKey"`,
    [guestId],
  );
  const refs = [...new Set(messages.flatMap(({ imageRef, audioUrl }) => [imageRef, audioUrl]))]
    .filter(isPresent)
    .filter(isOurFile);
  await manager.delete(UserMemory, { userId: guestId });
  const [conversations] = await manager.query<[{ id: string }[], number]>(
    'DELETE FROM "chat_sessions" WHERE "userId" = $1 RETURNING "id"',
    [guestId],
  );
  if (refs.length > 0) {
    const { failed, skipped } = await files.deleteRefs(refs);
    const left = failed.length + skipped.length;
    if (left > 0) throw new Error(`${String(left)} files not deleted`);
  }
  return {
    conversations: conversations.map(({ id }) => id),
    cachedAnswers: messages
      .map(({ cacheKey }) => cacheKey)
      .filter(isPresent)
      .filter((key) => !isSharedAnswer(key)),
    answers: messages.filter(({ role }) => role === 'assistant').map(({ id }) => id),
  };
};

export class GuestRepositoryPg implements IGuestRepository {
  private readonly users: Repository<User>;

  constructor(private readonly dataSource: DataSource) {
    this.users = dataSource.getRepository(User);
  }

  async open(openedAt: Date): Promise<User> {
    const { id } = await this.users.save(
      this.users.create({
        email: `${randomUUID()}@guest.invalid`,
        password: null,
        guestSince: openedAt,
      }),
    );
    return await this.users.findOneByOrFail({ id });
  }

  async takeQuestion(guestId: number): Promise<boolean> {
    const { affected } = await this.users.update(
      { id: guestId, guestSince: Not(IsNull()), guestQuestions: LessThan(GUEST_QUESTIONS) },
      { guestQuestions: () => 'guest_questions + 1' },
    );
    return affected === 1;
  }

  async returnQuestion(guestId: number): Promise<void> {
    await this.users.update(
      { id: guestId, guestQuestions: MoreThan(0) },
      { guestQuestions: () => 'guest_questions - 1' },
    );
  }

  async claim(guestId: number, accountId: number): Promise<string[]> {
    return await this.dataSource.transaction(async (manager) => {
      if (!(await lockGuest(manager, guestId))) return [];
      const people = [guestId, accountId];
      const [conversations] = await manager.query<[{ id: string }[], number]>(
        'UPDATE "chat_sessions" SET "userId" = $2 WHERE "userId" = $1 RETURNING "id"',
        people,
      );
      for (const move of MOVE_TO_ACCOUNT) await manager.query(move, people);
      await manager.delete(User, guestId);
      return conversations.map(({ id }) => id);
    });
  }

  async eraseVisit(guestId: number, files: FileEraser): Promise<ErasedVisit | null> {
    return await this.dataSource.transaction(
      async (manager) => await eraseVisitOf(manager, guestId, files),
    );
  }

  async erase(guestId: number, files: FileEraser): Promise<ErasedVisit | null> {
    return await this.dataSource.transaction(async (manager) => {
      const erased = await eraseVisitOf(manager, guestId, files);
      if (erased) await manager.delete(User, guestId);
      return erased;
    });
  }
}

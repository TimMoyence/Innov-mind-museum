import { randomUUID } from 'node:crypto';

import { IsNull, LessThan, MoreThan, Not, type DataSource, type Repository } from 'typeorm';

import { GUEST_QUESTIONS } from '@modules/auth/domain/guest/guest-trial';
import { User } from '@modules/auth/domain/user/user.entity';

import type { IGuestRepository } from '@modules/auth/domain/guest/guest.repository.interface';

const MOVE_TO_ACCOUNT = [
  'UPDATE "message_feedback" SET "userId" = $2 WHERE "userId" = $1',
  'UPDATE "message_reports" SET "userId" = $2 WHERE "userId" = $1',
  `UPDATE "user_consents" AS trial SET "user_id" = $2 WHERE trial."user_id" = $1
     AND NOT EXISTS (SELECT 1 FROM "user_consents" AS own
       WHERE own."user_id" = $2 AND own."scope" = trial."scope")`,
  `UPDATE "user_memories" SET "user_id" = $2 WHERE "user_id" = $1
     AND NOT EXISTS (SELECT 1 FROM "user_memories" AS own WHERE own."user_id" = $2)`,
];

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
      const guest = await manager.findOne(User, {
        where: { id: guestId, guestSince: Not(IsNull()) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!guest) return [];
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
}

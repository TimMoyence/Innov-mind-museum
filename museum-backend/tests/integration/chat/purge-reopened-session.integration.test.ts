import { ChatMessage } from '@modules/chat/domain/message/chatMessage.entity';
import { runChatPurge } from '@modules/chat/jobs/chat-purge.job';
import { GuestBench } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

describeIntegration('ADM-14 · une conversation reprise après sa purge se purge encore', () => {
  let bench: GuestBench;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  it('ADM-14 · ses nouvelles questions s’effacent après 180 jours, pas avant', async () => {
    const db = bench.harness.dataSource;
    const messages = () => db.getRepository(ChatMessage).count();
    const person = await bench.account();
    await bench.grant(person, 'third_party_ai_text_openai');
    const id = await bench.converse(person);
    await bench.ask(person, id, 'premiere').expect(201);
    await db.query(`UPDATE chat_sessions SET "updatedAt" = NOW() - INTERVAL '200 days'`);
    await runChatPurge(db);
    expect(await messages()).toBe(0);

    await bench.ask(person, id, 'seconde').expect(201);
    await runChatPurge(db);
    expect(await messages()).toBe(2);

    await db.query(
      `UPDATE chat_sessions SET "updatedAt" = NOW() - INTERVAL '200 days',
                                purged_at = NOW() - INTERVAL '201 days'`,
    );
    expect(await runChatPurge(db)).toMatchObject({ purgedSessions: 1, purgedMessages: 2 });
    expect(await messages()).toBe(0);
    expect(await runChatPurge(db)).toMatchObject({ purgedSessions: 0 });
  });
});

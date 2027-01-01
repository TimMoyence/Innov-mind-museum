import request from 'supertest';

import { AuditRepositoryPg } from '@shared/audit/audit.repository.pg';
import { AuditLog } from '@shared/audit/auditLog.entity';
import { seedPerson } from 'tests/helpers/admin/audience.fixtures';
import { seedQuestions } from 'tests/helpers/admin/visit.fixtures';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

import type { DataSource } from 'typeorm';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const at = (day: number, hour = 10): Date => new Date(Date.UTC(2026, 11, day, hour));
const SECRET = 'Pourquoi ce geste de la main ?';
const TITLE = 'Le geste de la main';

describeIntegration('ADM-7 · seul le super admin lit les questions [vraie base]', () => {
  let bench: GuestBench;
  let db: DataSource;
  let owner: GuestSession;
  let person: number;

  beforeAll(async () => {
    bench = await GuestBench.create();
    db = bench.harness.dataSource;
  });

  beforeEach(async () => {
    await bench.reset();
    owner = await bench.account({ role: 'super_admin' });
    person = await seedPerson(db, { guestSince: at(1), createdAt: at(1) });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  const visits = (reader = owner, id = person, query = '') =>
    request(bench.app)
      .get(`/api/admin/users/${String(id)}/visits?${query}`)
      .set(as(reader));

  const conversation = (id: string, reader = owner) =>
    request(bench.app).get(`/api/admin/chat/sessions/${id}`).set(as(reader));

  const readings = async (): Promise<AuditLog[]> =>
    await db.getRepository(AuditLog).find({
      where: [{ action: 'ADMIN_QUESTIONS_READ' }, { action: 'ADMIN_CHAT_SESSION_VIEWED' }],
    });

  const breakJournal = (): void => {
    jest.spyOn(AuditRepositoryPg.prototype, 'insert').mockRejectedValue(new Error('journal'));
  };

  it('ADM-7 · les questions se rangent par visite, la plus récente d’abord', async () => {
    const orsay = await seedQuestions(db, person, {
      museumName: 'Musée d’Orsay',
      title: TITLE,
      asked: [
        { text: 'Où regarder ?', at: at(2, 11) },
        { text: SECRET, at: at(2, 12) },
      ],
    });
    const louvre = await seedQuestions(db, person, {
      museumName: 'Louvre',
      asked: [
        { text: null, imageRef: 'local://a.jpg', at: at(5, 9) },
        { text: 'Et ici ?', imageRef: 'local://b.jpg', at: at(5, 10) },
      ],
    });

    const answer = await visits();

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
      data: [
        {
          id: louvre,
          museumName: 'Louvre',
          title: null,
          lastQuestionAt: at(5, 10).toISOString(),
          questions: 2,
          asked: [
            {
              id: expect.any(String),
              askedAt: at(5, 9).toISOString(),
              text: null,
              withPhoto: true,
            },
            {
              id: expect.any(String),
              askedAt: at(5, 10).toISOString(),
              text: 'Et ici ?',
              withPhoto: true,
            },
          ],
        },
        {
          id: orsay,
          museumName: 'Musée d’Orsay',
          title: TITLE,
          lastQuestionAt: at(2, 12).toISOString(),
          questions: 2,
          asked: [
            expect.objectContaining({ text: 'Où regarder ?', withPhoto: false }),
            expect.objectContaining({ text: SECRET, withPhoto: false }),
          ],
        },
      ],
    });
  });

  it('ADM-7 · chaque page lue laisse une trace, sans texte ni titre', async () => {
    await seedQuestions(db, person, { title: TITLE, asked: [{ text: SECRET, at: at(2) }] });
    await seedQuestions(db, person, { asked: [{ at: at(3) }] });

    await visits(owner, person, 'limit=1&page=1').expect(200);
    await visits(owner, person, 'limit=1&page=2').expect(200);

    const traces = await readings();
    expect(traces).toEqual([
      expect.objectContaining({
        actorId: owner.user.id,
        targetType: 'user',
        targetId: String(person),
      }),
      expect.objectContaining({ actorId: owner.user.id, targetId: String(person) }),
    ]);
    expect(JSON.stringify(traces)).not.toContain('geste');
  });

  it('ADM-7 · sans question, la liste est vide et la lecture est tracée', async () => {
    await seedQuestions(db, person, { asked: [] });

    expect((await visits().expect(200)).body).toMatchObject({ data: [], total: 0 });
    expect(await readings()).toHaveLength(1);
  });

  it('ADM-7 · si la trace échoue, aucun texte ne sort', async () => {
    const id = await seedQuestions(db, person, { title: TITLE, asked: [{ text: SECRET }] });
    breakJournal();

    for (const answer of [await visits(), await conversation(id)]) {
      expect(answer.status).toBe(503);
      expect(answer.body).toMatchObject({ error: { code: 'READING_NOT_RECORDED' } });
      expect(answer.text).not.toContain('geste');
    }
  });

  it.each(['admin', 'moderator'] as const)(
    'ADM-7 · %s voit la date, le musée et le nombre, jamais le texte ni le titre',
    async (role) => {
      const reader = await bench.account({ role });
      const id = await seedQuestions(db, person, {
        title: TITLE,
        museumName: 'Louvre',
        asked: [{ text: SECRET, at: at(2) }],
      });

      const answer = await visits(reader);

      expect(answer.status).toBe(200);
      expect(answer.body).toMatchObject({
        data: [
          {
            id,
            museumName: 'Louvre',
            lastQuestionAt: at(2).toISOString(),
            questions: 1,
            title: null,
            asked: null,
          },
        ],
      });
      expect(answer.text).not.toContain('geste');
      expect(await readings()).toEqual([]);
      await conversation(id, reader).expect(403);
    },
  );

  it('ADM-7 · une conversation effacée par la personne ne se lit plus', async () => {
    const id = await seedQuestions(db, person, {
      asked: [{ text: SECRET }],
      archivedAt: new Date(),
    });

    expect((await visits().expect(200)).body).toMatchObject({ data: [], total: 0 });
    await conversation(id).expect(404);
  });

  it('ADM-7 · une personne supprimée ou inconnue est introuvable, sans trace', async () => {
    const gone = await seedPerson(db, { deletedAt: new Date() });

    await visits(owner, gone).expect(404);
    await visits(owner, 987_654).expect(404);

    expect(await readings()).toEqual([]);
  });

  it('ADM-7 · la conversation d’un compte supprimé est introuvable par son identifiant', async () => {
    const gone = await seedPerson(db, { deletedAt: new Date() });
    const id = await seedQuestions(db, gone, { asked: [{ text: SECRET }] });

    await conversation(id).expect(404);

    expect(await readings()).toEqual([]);
  });

  it('ADM-7 · le responsable d’un musée et un visiteur n’ont pas les visites', async () => {
    const manager = await bench.account({ role: 'museum_manager', museumId: 42 });
    const visitor = await bench.account();

    expect((await visits(manager)).status).toBe(403);
    expect((await visits(visitor, visitor.user.id)).status).toBe(403);
  });
});

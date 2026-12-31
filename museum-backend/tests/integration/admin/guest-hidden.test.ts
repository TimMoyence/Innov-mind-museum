import request from 'supertest';

import { AdminExportRepositoryPg } from '@modules/admin/adapters/secondary/pg/admin-export.repository.pg';
import { AdminRepositoryPg } from '@modules/admin/adapters/secondary/pg/admin.repository.pg';
import { User } from '@modules/auth/domain/user/user.entity';
import { env } from '@src/config/env';
import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const GUESTS = 4;
const VISITORS = 2;
const ACCOUNTS = VISITORS + 1;

describeIntegration(
  'ESS-6 · les essais restent hors des chiffres d’utilisateurs [vraie base]',
  () => {
    let bench: GuestBench;
    let admin: GuestSession;
    let guests: GuestSession[];

    beforeAll(async () => {
      bench = await GuestBench.create();
    });

    beforeEach(async () => {
      await bench.reset();
      admin = await bench.account({ role: 'super_admin' });
      guests = [];
      for (let index = 0; index < GUESTS; index += 1) {
        const guest = await bench.open([]);
        await bench.converse(guest);
        guests.push(guest);
      }
      for (let index = 0; index < VISITORS; index += 1) {
        await bench.converse(await bench.account());
      }
    });

    afterAll(() => {
      stopRateLimitSweep();
    });

    const read = async <T>(path: string): Promise<T> => {
      const answer = await request(bench.app).get(`/api/admin/${path}`).set(as(admin));
      expect(answer.status).toBe(200);
      return answer.body as T;
    };

    it('ESS-6 · les totaux comptent les comptes seuls, les volumes comptent tout', async () => {
      expect(await read('stats')).toMatchObject({
        totalUsers: ACCOUNTS,
        usersByRole: { visitor: VISITORS, super_admin: 1 },
        recentSignups: ACCOUNTS,
        totalSessions: GUESTS + VISITORS,
      });
    });

    it('ESS-6 · la liste et la recherche ne montrent aucun essai', async () => {
      const { email } = await bench.harness.dataSource
        .getRepository(User)
        .findOneByOrFail({ id: guests[0].user.id });

      const all = await read<{ data: { id: number }[]; total: number }>('users');
      const searched = await read<{ data: unknown[] }>(`users?search=${encodeURIComponent(email)}`);

      expect(all.total).toBe(ACCOUNTS);
      expect(all.data.map(({ id }) => id)).not.toContain(guests[0].user.id);
      expect(searched.data).toEqual([]);
    });

    it('ESS-6 · les utilisateurs actifs sont les comptes actifs', async () => {
      const usage = await read<{
        activeUsers: { count: number }[];
        sessionsCreated: { count: number }[];
      }>('analytics/usage');
      const total = (rows: { count: number }[]) => rows.reduce((sum, { count }) => sum + count, 0);

      expect(total(usage.activeUsers)).toBe(VISITORS);
      expect(total(usage.sessionsCreated)).toBe(GUESTS + VISITORS);
    });

    it('ESS-6 · l’engagement ne compte que les comptes : uniques, récurrents, taux de retour', async () => {
      await bench.converse(guests[0]);

      expect(await read('analytics/engagement')).toMatchObject({
        totalUniqueUsers: VISITORS,
        returningUsers: 0,
        returnUserRate: 0,
      });

      const regular = await bench.account();
      await bench.converse(regular);
      await bench.converse(regular);

      expect(await read('analytics/engagement')).toMatchObject({
        totalUniqueUsers: VISITORS + 1,
        returningUsers: 1,
      });
    });

    it('ESS-6 · la fiche d’un essai est introuvable, et rien ne le change', async () => {
      const accounts = new AdminRepositoryPg(bench.harness.dataSource);
      const { id } = guests[0].user;

      expect(await accounts.getUserById(id)).toBeNull();
      expect(await accounts.changeUserTier(id, 'premium')).toBeNull();
      expect(await accounts.changeUserRole(id, 'admin')).toBeNull();
      expect(await accounts.suspendUser(id)).toBeNull();
      expect(await accounts.softDeleteUser(id)).toBeNull();
      const untouched = await bench.harness.dataSource.getRepository(User).findOneByOrFail({ id });
      expect(untouched).toMatchObject({
        tier: 'free',
        role: 'visitor',
        suspended: false,
        deletedAt: null,
      });
    });

    it('ESS-6 · l’export garde la conversation d’un essai et laisse son utilisateur vide', async () => {
      env.exportPseudonymSalt ??= 'sel-de-test-de-plus-de-trente-deux-caracteres';
      const exported = new AdminExportRepositoryPg(bench.harness.dataSource);
      const users: string[] = [];
      for await (const row of exported.streamChatSessions({ scopeMuseumId: null })) {
        users.push(row.user_id);
      }

      expect(users).toHaveLength(GUESTS + VISITORS);
      expect(users.filter((user) => user === '')).toHaveLength(GUESTS);
    });
  },
);

import { AdminExportRepositoryPg } from '@modules/admin/adapters/secondary/pg/admin-export.repository.pg';
import { AdminRepositoryPg } from '@modules/admin/adapters/secondary/pg/admin.repository.pg';
import { User } from '@modules/auth/domain/user/user.entity';
import { env } from '@src/config/env';
import { GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const GUESTS = 4;
const VISITORS = 2;

describeIntegration(
  'ESS-6 · un essai n’est pas un compte, l’export tait son utilisateur [vraie base]',
  () => {
    let bench: GuestBench;
    let guests: GuestSession[];

    beforeAll(async () => {
      bench = await GuestBench.create();
    });

    beforeEach(async () => {
      await bench.reset();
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

    it('ESS-6 · rien ne change le compte d’un essai', async () => {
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

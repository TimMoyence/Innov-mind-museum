import request from 'supertest';

import { as, GuestBench, type GuestSession } from 'tests/helpers/auth/guest.fixtures';
import { stopRateLimitSweep } from 'tests/helpers/http/route-test-setup';

const describeIntegration = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

const INVALID = [
  ['un nombre suivi de lettres', (id: string) => `${id}abc`],
  ['un nombre décimal', (id: string) => `${id}.5`],
  ['un nombre hors de la base', () => '99999999999'],
  ['zéro', () => '0'],
  ['un nombre hexadécimal', (id: string) => `0x${Number(id).toString(16)}`],
  ['un nombre à exposant', (id: string) => `${id}e0`],
  ['un nombre signé', (id: string) => `+${id}`],
  ['un nombre précédé de zéro', (id: string) => `0${id}`],
  ['un nombre négatif', (id: string) => `-${id}`],
] as const;

describeIntegration('ADM-12 · un identifiant de personne se lit en entier [vraie base]', () => {
  let bench: GuestBench;
  let owner: GuestSession;
  let person: GuestSession;

  beforeAll(async () => {
    bench = await GuestBench.create();
  });

  beforeEach(async () => {
    await bench.reset();
    owner = await bench.account({ role: 'super_admin' });
    person = await bench.account({ role: 'visitor' });
  });

  afterAll(() => {
    stopRateLimitSweep();
  });

  it.each(INVALID)('ADM-12 · %s est refusé sur la fiche et le classement', async (_, written) => {
    const id = written(String(person.user.id));

    const sheet = await request(bench.app).get(`/api/admin/users/${id}`).set(as(owner));
    const choice = await request(bench.app)
      .patch(`/api/admin/users/${id}/audience`)
      .set(as(owner))
      .send({ choice: 'team' });

    expect([sheet.status, choice.status]).toEqual([400, 400]);
  });

  it('ADM-12 · l’identifiant exact ouvre la fiche', async () => {
    const sheet = await request(bench.app)
      .get(`/api/admin/users/${String(person.user.id)}`)
      .set(as(owner));

    expect(sheet.status).toBe(200);
  });
});

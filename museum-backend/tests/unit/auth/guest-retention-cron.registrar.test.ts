import { registerGuestRetentionCron } from '@modules/auth/jobs/guest-retention-cron.registrar';
import { eraseExpiredGuests } from '@modules/auth/jobs/guest-retention.job';
import { noopMediaPurger } from '@modules/chat/jobs/chat-media-purger';
import { registerScheduledJob } from '@shared/queue/scheduled-jobs';
import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';

import type { DataSource } from 'typeorm';

jest.mock('@shared/queue/scheduled-jobs', () => ({ registerScheduledJob: jest.fn() }));
jest.mock('@modules/auth/jobs/guest-retention.job', () => ({
  eraseExpiredGuests: jest.fn(async () => await Promise.resolve({ rowsAffected: 2 })),
}));

it('la purge quotidienne efface les essais expirés avec le stockage et le cache reçus', async () => {
  const dataSource = {} as DataSource;
  const deps = { mediaPurger: noopMediaPurger, cache: new InMemoryCacheService() };

  registerGuestRetentionCron(dataSource, {
    ...deps,
    connection: { host: 'localhost' },
    cronPattern: '0 3 * * *',
  });

  const [job] = jest.mocked(registerScheduledJob).mock.calls[0];
  expect(job).toMatchObject({ name: 'retention-erase-guests', cronPattern: '0 3 * * *' });
  await expect(job.handler()).resolves.toEqual({ rowsAffected: 2 });
  expect(eraseExpiredGuests).toHaveBeenCalledWith(dataSource, expect.objectContaining(deps));
});

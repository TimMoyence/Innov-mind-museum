import { registerAuditCron } from '@shared/audit/audit-cron.registrar';
import { runAuditIpAnonymizer } from '@shared/audit/audit-ip-anonymizer.job';
import { registerScheduledJob } from '@shared/queue/scheduled-jobs';

import type { DataSource } from 'typeorm';

jest.mock('@shared/queue/scheduled-jobs', () => ({ registerScheduledJob: jest.fn() }));
jest.mock('@shared/audit/audit-ip-anonymizer.job', () => ({
  runAuditIpAnonymizer: jest.fn(async () => await Promise.resolve({ anonymized: 3 })),
}));

it('chaque nuit à 3 h, les adresses IP du journal sont anonymisées par la tâche déjà planifiée', async () => {
  const dataSource = {} as DataSource;
  const connection = { host: 'localhost' };

  registerAuditCron(dataSource, connection);

  const [job] = jest.mocked(registerScheduledJob).mock.calls[0];
  expect(job).toMatchObject({
    name: 'audit-cron',
    schedulerId: 'audit-ip-anonymize',
    cronPattern: '0 3 * * *',
    connection,
  });
  await expect(job.handler()).resolves.toEqual({ rowsAffected: 3 });
  expect(runAuditIpAnonymizer).toHaveBeenCalledWith(dataSource);
});

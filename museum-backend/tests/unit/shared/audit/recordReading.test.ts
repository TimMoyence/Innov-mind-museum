import { AuditService } from '@shared/audit/audit.service';

import { makeAuditRepo } from '../../../helpers/audit/repo.fixtures';

const READING = { action: 'ADMIN_QUESTIONS_READ', actorId: 1, targetType: 'user', targetId: '130' };

describe('AuditService.recordReading', () => {
  it('writes the reading in the log', async () => {
    const repo = makeAuditRepo();

    await new AuditService(repo).recordReading(READING);

    expect(repo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ ...READING, actorType: 'user' }),
    );
  });

  it('refuses the reading when the log cannot be written', async () => {
    const repo = makeAuditRepo();
    jest.mocked(repo.insert).mockRejectedValue(new Error('database down'));

    await expect(new AuditService(repo).recordReading(READING)).rejects.toMatchObject({
      statusCode: 503,
      code: 'READING_NOT_RECORDED',
    });
  });
});

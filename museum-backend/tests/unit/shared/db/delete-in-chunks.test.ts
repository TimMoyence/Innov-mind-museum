import { daysAgo, deleteInChunks } from '@shared/db/delete-in-chunks';

import type { DataSource } from 'typeorm';

jest.mock('node:timers/promises', () => ({ setTimeout: jest.fn().mockResolvedValue(undefined) }));

describe('deleteInChunks', () => {
  it('passes values as parameters, the batch size last, and stops on an empty batch', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([[], 2])
      .mockResolvedValueOnce([[], 1])
      .mockResolvedValue([[], 0]);

    const deleted = await deleteInChunks({ query } as unknown as DataSource, {
      table: 'reviews',
      where: '"status" = $1 AND "updatedAt" < $2',
      params: ['pending', '2026-01-01'],
      batchLimit: 2,
      logEvent: 'chunk',
    });

    expect(deleted).toBe(3);
    expect(query).toHaveBeenCalledTimes(3);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('LIMIT $3'), [
      'pending',
      '2026-01-01',
      2,
    ]);
  });
});

describe('daysAgo', () => {
  it('goes back whole days', () => {
    jest.useFakeTimers({ now: new Date('2026-03-10T12:00:00Z') });
    expect(daysAgo(10).toISOString()).toBe('2026-02-28T12:00:00.000Z');
    jest.useRealTimers();
  });
});

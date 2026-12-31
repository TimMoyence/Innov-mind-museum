import { Queue, Worker } from 'bullmq';

import { runS3OrphanPurge } from '@modules/chat/jobs/s3-orphan-purge.job';
import { logger } from '@shared/logger/logger';
import { env } from '@src/config/env';
import { loadRegisterS3OrphanPurgeCron } from 'tests/helpers/chat/orphan-cron.accessor';
import { makeS3Config } from 'tests/helpers/chat/s3-config.fixtures';

import type { ConnectionOptions } from 'bullmq';
import type { DataSource } from 'typeorm';

jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('@shared/observability/sentry', () => ({
  captureExceptionWithContext: jest.fn(),
}));

jest.mock('@modules/chat/jobs/s3-orphan-purge.job', () => ({
  runS3OrphanPurge: jest.fn(),
}));

interface CapturedWorker {
  name: string;
  callback: (job?: unknown) => Promise<unknown>;
  onSpy: jest.Mock;
}

let capturedWorker: CapturedWorker | undefined;
const mockWorkerClose = jest.fn().mockResolvedValue(undefined);
const mockUpsertJobScheduler = jest.fn().mockResolvedValue(undefined);
const mockRemoveJobScheduler = jest.fn().mockResolvedValue(undefined);
const mockQueueClose = jest.fn().mockResolvedValue(undefined);

jest.mock('bullmq', () => ({
  Queue: jest.fn().mockImplementation((name: string) => ({
    name,
    upsertJobScheduler: mockUpsertJobScheduler,
    removeJobScheduler: mockRemoveJobScheduler,
    on: jest.fn(),
    close: mockQueueClose,
  })),
  Worker: jest
    .fn()
    .mockImplementation((name: string, callback: (job?: unknown) => Promise<unknown>) => {
      const onSpy = jest.fn();
      capturedWorker = { name, callback, onSpy };
      return { on: onSpy, close: mockWorkerClose };
    }),
}));

const CONNECTION: ConnectionOptions = { host: 'localhost', port: 6379 };
const FAKE_DATA_SOURCE = {} as unknown as DataSource;

const baseConfig = () => ({ connection: CONNECTION, retentionDays: 180 });

describe('registerS3OrphanPurgeCron (B5 / R10–R11)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    capturedWorker = undefined;
    mockUpsertJobScheduler.mockResolvedValue(undefined);
    (runS3OrphanPurge as jest.Mock).mockResolvedValue({
      scanned: 0,
      deleted: 0,
      referenced: 0,
      tooFresh: 0,
      failed: 0,
    });
  });

  it('registers the scheduler with a stable, non-empty id (idempotent reboot)', async () => {
    const register = await loadRegisterS3OrphanPurgeCron();
    await register(FAKE_DATA_SOURCE, baseConfig());

    expect(mockUpsertJobScheduler).toHaveBeenCalledTimes(1);
    const [schedulerId, schedule] = mockUpsertJobScheduler.mock.calls[0] as [
      string,
      { pattern: string },
      unknown,
    ];
    expect(typeof schedulerId).toBe('string');
    expect(schedulerId.length).toBeGreaterThan(0);
    expect(schedule.pattern.trim().split(/\s+/)).toHaveLength(5);
  });

  it('invokes the injected runS3OrphanPurge stub on a worker tick', async () => {
    const register = await loadRegisterS3OrphanPurgeCron();
    const s3Config = makeS3Config();
    await register(FAKE_DATA_SOURCE, { ...baseConfig(), s3Config });

    expect(capturedWorker).toBeDefined();
    await capturedWorker!.callback({ id: 'tick-1' });

    expect(runS3OrphanPurge).toHaveBeenCalledTimes(1);
    expect(runS3OrphanPurge).toHaveBeenCalledWith(FAKE_DATA_SOURCE, {
      s3Config,
      retentionDays: 180,
    });
  });

  describe('with the settings of the server', () => {
    const initial = { driver: env.storage.driver, s3: env.storage.s3 };
    const complete = makeS3Config({
      signedUrlTtlSeconds: env.storage.signedUrlTtlSeconds,
      requestTimeoutMs: env.requestTimeoutMs,
    });

    afterEach(() => {
      Object.assign(env.storage, initial);
    });

    const tickWith = async (storage: Partial<typeof env.storage>) => {
      Object.assign(env.storage, storage);
      const register = await loadRegisterS3OrphanPurgeCron();
      await register(FAKE_DATA_SOURCE, baseConfig());
      await capturedWorker!.callback({ id: 'tick' });
    };

    it('sweeps the bucket when S3 stores the photos', async () => {
      await tickWith({ driver: 's3', s3: complete });

      expect(runS3OrphanPurge).toHaveBeenCalledTimes(1);
      expect(runS3OrphanPurge).toHaveBeenCalledWith(FAKE_DATA_SOURCE, {
        s3Config: expect.objectContaining({ bucket: complete.bucket }),
        retentionDays: 180,
      });
    });

    it.each([
      ['a setting is missing', { driver: 's3' as const, s3: { ...complete, bucket: '' } }],
      ['photos are stored locally', { driver: 'local' as const, s3: complete }],
    ])('deletes nothing and warns when %s', async (_case, storage) => {
      await tickWith(storage);

      expect(runS3OrphanPurge).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledWith(
        's3_orphan_purge_s3_misconfigured',
        expect.anything(),
      );
    });
  });

  it('attaches a mandatory worker "error" listener (TD-BMQ-01)', async () => {
    const register = await loadRegisterS3OrphanPurgeCron();
    await register(FAKE_DATA_SOURCE, baseConfig());

    expect(capturedWorker).toBeDefined();
    const events = capturedWorker!.onSpy.mock.calls.map((c) => c[0] as string);
    expect(events).toContain('error');
    capturedWorker!.onSpy.mock.calls.forEach((c) => {
      expect(c[1]).toBeInstanceOf(Function);
    });
  });

  it('fails open on registration error — returns a no-op stop() and does NOT rethrow (R11)', async () => {
    mockUpsertJobScheduler.mockRejectedValueOnce(new Error('redis down'));
    const register = await loadRegisterS3OrphanPurgeCron();

    const handle = await register(FAKE_DATA_SOURCE, baseConfig());
    expect(handle).toBeDefined();
    expect(typeof handle.stop).toBe('function');
    await expect(handle.stop()).resolves.not.toThrow();

    expect(Worker).not.toHaveBeenCalled();
  });

  it('constructs a dedicated Queue', async () => {
    const register = await loadRegisterS3OrphanPurgeCron();
    await register(FAKE_DATA_SOURCE, baseConfig());
    expect(Queue).toHaveBeenCalledTimes(1);
  });
});

import { Queue } from 'bullmq';

import { museumEnrichmentJobId } from '@modules/museum/domain/ports/museum-enrichment-queue.port';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { reportBullmqErrors } from '@shared/queue/bullmq-errors';

import type {
  MuseumEnrichmentJob,
  MuseumEnrichmentQueuePort,
} from '@modules/museum/domain/ports/museum-enrichment-queue.port';
import type { ConnectionOptions } from 'bullmq';

export const MUSEUM_ENRICHMENT_QUEUE_NAME = 'museum-enrichment';

const isEnded = (state: string): boolean => state === 'completed' || state === 'failed';

export class BullmqMuseumEnrichmentQueueAdapter implements MuseumEnrichmentQueuePort {
  private readonly queue: Queue<MuseumEnrichmentJob>;

  constructor(connection: ConnectionOptions) {
    this.queue = new Queue<MuseumEnrichmentJob>(MUSEUM_ENRICHMENT_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 500,
        attempts: 2,
        backoff: { type: 'exponential', delay: 30_000 },
      },
    });
    reportBullmqErrors(this.queue, 'queue_error');
  }

  async enqueue(input: MuseumEnrichmentJob): Promise<string> {
    const jobId = museumEnrichmentJobId(input);
    try {
      if (isEnded(await this.queue.getJobState(jobId))) await this.queue.remove(jobId);
      await this.queue.add('enrich', input, { jobId });
      logger.info('museum_enrichment_enqueued', { jobId });
    } catch (err) {
      logger.warn('museum_enrichment_enqueue_error', {
        jobId,
        error: errorMessage(err),
      });
    }
    return jobId;
  }

  async isJobActive(input: MuseumEnrichmentJob): Promise<string | null> {
    const jobId = museumEnrichmentJobId(input);
    const state = await this.queue.getJobState(jobId);
    return state === 'unknown' || isEnded(state) ? null : jobId;
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}

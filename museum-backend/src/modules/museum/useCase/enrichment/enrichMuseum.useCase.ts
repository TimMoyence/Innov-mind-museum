import { museumEnrichmentJobId } from '@modules/museum/domain/ports/museum-enrichment-queue.port';
import { notFound } from '@shared/errors/app.error';
import { resolveLocale } from '@shared/i18n/locale';

import type {
  EnrichMuseumResult,
  MuseumEnrichmentView,
} from '@modules/museum/domain/enrichment/enrichment.types';
import type { IMuseumRepository } from '@modules/museum/domain/museum/museum.repository.interface';
import type { MuseumEnrichmentCachePort } from '@modules/museum/domain/ports/museum-enrichment-cache.port';
import type {
  MuseumEnrichmentJob,
  MuseumEnrichmentQueuePort,
} from '@modules/museum/domain/ports/museum-enrichment-queue.port';

const DEFAULT_FRESH_WINDOW_MS = 30 * 24 * 60 * 60 * 1_000;

export interface EnrichMuseumInput {
  museumId: number;
  locale: string;
}

export class EnrichMuseumUseCase {
  constructor(
    private readonly museumRepo: IMuseumRepository,
    private readonly cache: MuseumEnrichmentCachePort,
    private readonly queue: MuseumEnrichmentQueuePort,
    private readonly freshWindowMs: number = DEFAULT_FRESH_WINDOW_MS,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: EnrichMuseumInput): Promise<EnrichMuseumResult> {
    const job = await this.jobFor(input);

    const hit = await this.findFresh(job);
    if (hit) return ready(hit);

    const active = await this.queue.isJobActive(job);
    if (active) return { status: 'pending', jobId: active };

    const jobId = await this.queue.enqueue(job);
    return { status: 'pending', jobId };
  }

  async getJobStatus(input: EnrichMuseumInput): Promise<EnrichMuseumResult> {
    const job = await this.jobFor(input);
    const hit = await this.findFresh(job);
    return hit ? ready(hit) : { status: 'pending', jobId: museumEnrichmentJobId(job) };
  }

  private async findFresh({ museumId, locale }: MuseumEnrichmentJob) {
    return await this.cache.findFresh({
      museumId,
      locale,
      freshWindowMs: this.freshWindowMs,
      now: this.clock(),
    });
  }

  private async jobFor({ museumId, locale }: EnrichMuseumInput): Promise<MuseumEnrichmentJob> {
    const museum = await this.museumRepo.findById(museumId);
    if (!museum?.isActive) throw notFound('Museum not found');
    return { museumId, locale: resolveLocale([locale]) };
  }
}

const ready = (data: MuseumEnrichmentView): EnrichMuseumResult => ({ status: 'ready', data });

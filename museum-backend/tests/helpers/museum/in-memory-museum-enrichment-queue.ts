import {
  museumEnrichmentJobId,
  type MuseumEnrichmentJob,
  type MuseumEnrichmentQueuePort,
} from '@modules/museum/domain/ports/museum-enrichment-queue.port';

type JobStatus = 'active' | 'completed' | 'failed';

export class InMemoryMuseumEnrichmentQueue implements MuseumEnrichmentQueuePort {
  private readonly jobs = new Map<string, { input: MuseumEnrichmentJob; status: JobStatus }>();

  async enqueue(input: MuseumEnrichmentJob): Promise<string> {
    const jobId = museumEnrichmentJobId(input);
    const existing = this.jobs.get(jobId);
    if (existing?.status === 'active') return jobId;
    this.jobs.set(jobId, { input, status: 'active' });
    return jobId;
  }

  async isJobActive(input: MuseumEnrichmentJob): Promise<string | null> {
    const jobId = museumEnrichmentJobId(input);
    const job = this.jobs.get(jobId);
    return job?.status === 'active' ? jobId : null;
  }

  markCompleted(input: MuseumEnrichmentJob): void {
    const jobId = museumEnrichmentJobId(input);
    const job = this.jobs.get(jobId);
    if (job) job.status = 'completed';
  }

  markFailed(input: MuseumEnrichmentJob): void {
    const jobId = museumEnrichmentJobId(input);
    const job = this.jobs.get(jobId);
    if (job) job.status = 'failed';
  }

  snapshot(): readonly {
    jobId: string;
    input: MuseumEnrichmentJob;
    status: JobStatus;
  }[] {
    return [...this.jobs.entries()].map(([jobId, v]) => ({ jobId, ...v }));
  }
}

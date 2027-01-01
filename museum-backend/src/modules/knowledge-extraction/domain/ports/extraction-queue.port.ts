export interface ExtractionJobPayload {
  url: string;
}

export interface ExtractionQueuePort {
  enqueueUrls(jobs: ExtractionJobPayload[]): Promise<void>;
}

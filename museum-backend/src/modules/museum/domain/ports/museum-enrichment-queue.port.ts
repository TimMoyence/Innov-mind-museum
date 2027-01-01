export interface MuseumEnrichmentJob {
  museumId: number;
  locale: string;
}

export const museumEnrichmentJobId = ({ museumId, locale }: MuseumEnrichmentJob): string =>
  `mus:${String(museumId)}:${locale}`;

export interface MuseumEnrichmentQueuePort {
  enqueue(input: MuseumEnrichmentJob): Promise<string>;

  isJobActive(input: MuseumEnrichmentJob): Promise<string | null>;
}

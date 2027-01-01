import type { PageFacts } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export interface PageFactsExtractorPort {
  extract(text: string): Promise<PageFacts | null>;
}

import type { WebPage } from '@modules/knowledge-extraction/domain/web-page/web-page.entity';
import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export interface WebPageRepoPort {
  findByAddress(url: string): Promise<WebPage | null>;
  findNamed(name: string): Promise<ReadPage[]>;
  saveReading(page: ReadPage, askedUrl: string): Promise<void>;
  rememberRedirect(url: string, askedUrl: string): Promise<void>;
  claimAttempt(url: string, now: Date): Promise<boolean>;
  prune(now: Date): Promise<number>;
}

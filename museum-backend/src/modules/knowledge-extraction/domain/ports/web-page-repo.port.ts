import type {
  NamedPage,
  PageNames,
} from '@modules/knowledge-extraction/domain/web-page/named-page.types';
import type { WebPage } from '@modules/knowledge-extraction/domain/web-page/web-page.entity';
import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export interface WebPageRepoPort {
  findByAddress(url: string): Promise<WebPage | null>;
  findNamed(names: readonly string[]): Promise<NamedPage[]>;
  saveReading(page: ReadPage & PageNames, askedUrl: string): Promise<void>;
  expire(urls: readonly string[], answeredAt: Date): Promise<void>;
  rememberRedirect(url: string, askedUrl: string): Promise<void>;
  claimAttempt(url: string, now: Date): Promise<boolean>;
  prune(now: Date): Promise<number>;
}

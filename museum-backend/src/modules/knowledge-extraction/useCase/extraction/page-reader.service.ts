import { OpenAiPageFactsExtractor } from '@modules/knowledge-extraction/adapters/secondary/llm/openai-page-facts.extractor';
import { HtmlScraper } from '@modules/knowledge-extraction/adapters/secondary/scraper/html-scraper';
import { pageAddress } from '@modules/knowledge-extraction/domain/web-page/canonical-url';
import { cleanFacts } from '@modules/knowledge-extraction/domain/web-page/clean-facts';
import { isToRead } from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { logger } from '@shared/logger/logger';

import type { PageFactsExtractorPort } from '@modules/knowledge-extraction/domain/ports/page-facts-extractor.port';
import type { ScraperPort } from '@modules/knowledge-extraction/domain/ports/scraper.port';
import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';

const MAX_PAGE_BYTES = 2_097_152;
const MAX_TEXT_LENGTH = 51_200;

export interface PageReader {
  read(url: string): Promise<void>;
}

export interface PageReaderConfig {
  openAiApiKey: string;
  llmModel: string;
  timeoutMs: number;
}

class WebPageReader implements PageReader {
  constructor(
    private readonly pages: WebPageRepoPort,
    private readonly scraper: ScraperPort,
    private readonly extractor: PageFactsExtractorPort,
  ) {}

  async read(url: string): Promise<void> {
    const askedUrl = pageAddress(url);
    if (!askedUrl) return;
    const now = new Date();
    const known = await this.pages.findByAddress(askedUrl);
    if (known && !isToRead(known, now)) return;

    if (!(await this.readFrom(url, askedUrl, now))) {
      await this.pages.claimAttempt(known?.url ?? askedUrl, now);
      logger.warn('web_page_unread', { url: askedUrl });
    }
  }

  private async readFrom(url: string, askedUrl: string, now: Date): Promise<boolean> {
    const page = await this.scraper.scrape(url);
    const finalUrl = page && pageAddress(page.url);
    if (!finalUrl) return false;

    const reached = await this.pages.findByAddress(finalUrl);
    if (reached && !isToRead(reached, now)) {
      if (!reached.readAt) return false;
      await this.pages.rememberRedirect(reached.url, askedUrl);
      return true;
    }

    if (!(await this.pages.claimAttempt(reached?.url ?? finalUrl, now))) return false;
    const facts = await this.extractor.extract(page.textContent.slice(0, MAX_TEXT_LENGTH));
    if (!facts) return false;
    await this.pages.saveReading({ url: finalUrl, readAt: now, ...cleanFacts(facts) }, askedUrl);
    logger.info('web_page_read', { url: finalUrl });
    return true;
  }
}

export const buildPageReader = (
  pages: WebPageRepoPort,
  { openAiApiKey, llmModel, timeoutMs }: PageReaderConfig,
): PageReader =>
  new WebPageReader(
    pages,
    new HtmlScraper({ timeoutMs, maxContentBytes: MAX_PAGE_BYTES }),
    new OpenAiPageFactsExtractor(openAiApiKey, llmModel),
  );

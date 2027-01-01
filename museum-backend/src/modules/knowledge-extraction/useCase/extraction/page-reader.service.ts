import { WikidataNamesClient } from '@modules/knowledge-extraction/adapters/secondary/external/wikidata-names.client';
import { OpenAiPageFactsExtractor } from '@modules/knowledge-extraction/adapters/secondary/llm/openai-page-facts.extractor';
import { HtmlScraper } from '@modules/knowledge-extraction/adapters/secondary/scraper/html-scraper';
import { pageAddress } from '@modules/knowledge-extraction/domain/web-page/canonical-url';
import { cleanFacts } from '@modules/knowledge-extraction/domain/web-page/clean-facts';
import { nameOf } from '@modules/knowledge-extraction/domain/web-page/names';
import { isToRead } from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import type { PageFactsExtractorPort } from '@modules/knowledge-extraction/domain/ports/page-facts-extractor.port';
import type { ScraperPort } from '@modules/knowledge-extraction/domain/ports/scraper.port';
import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';
import type {
  ArtworkNames,
  WorkNamesPort,
} from '@modules/knowledge-extraction/domain/ports/work-names.port';
import type { PageNames } from '@modules/knowledge-extraction/domain/web-page/named-page.types';
import type { PageFacts } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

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

const NO_NAMES: ArtworkNames = { titles: [], artists: [] };

const toNames = (texts: readonly string[]): string[] => [
  ...new Set(texts.flatMap((text) => nameOf(text) ?? [])),
];

const orNone = async <T>(asked: Promise<T>, none: T): Promise<T> => {
  try {
    return await asked;
  } catch (error) {
    logger.warn('wikidata_names_unavailable', { error: errorMessage(error) });
    return none;
  }
};

class WebPageReader implements PageReader {
  constructor(
    private readonly pages: WebPageRepoPort,
    private readonly scraper: ScraperPort,
    private readonly extractor: PageFactsExtractorPort,
    private readonly knownNames: WorkNamesPort,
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
    const clean = cleanFacts(facts);
    const names = await this.namesOf(clean);
    await this.pages.saveReading({ url: finalUrl, readAt: now, ...clean, ...names }, askedUrl);
    logger.info('web_page_read', { url: finalUrl });
    return true;
  }

  private async namesOf({ artwork, museum }: PageFacts): Promise<PageNames> {
    const { title = '', artist } = artwork ?? {};
    const museumName = museum?.name ?? '';
    const [work, museums] = await Promise.all([
      artist ? orNone(this.knownNames.ofArtwork(title, artist), NO_NAMES) : NO_NAMES,
      museumName ? orNone(this.knownNames.ofMuseum(museumName), []) : [],
    ]);
    return {
      artworkNames: toNames([title, ...work.titles]),
      artistNames: [...new Set([...(artist ? [artist] : []), ...work.artists])],
      museumNames: toNames([museumName, ...museums]),
    };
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
    new WikidataNamesClient(),
  );

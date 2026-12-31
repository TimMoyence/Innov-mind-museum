import { CREDIT_TIMEOUT_MS } from '@modules/chat/domain/ports/image-source.port';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { maskPersonalData } from '@shared/pii/mask-personal-data';

import { scoreImage, significantWords, wordCoverage } from './image-scoring';

import type {
  EnrichedImage,
  EnrichedImageSource,
  SuggestedImage,
} from '@modules/chat/domain/chat.types';
import type {
  ImageSourceClient,
  ImageSourcePhoto,
  PhotoCredit,
} from '@modules/chat/domain/ports/image-source.port';

export interface ImageEnrichmentConfig {
  cacheTtlMs: number;
  cacheMaxEntries: number;
  fetchTimeoutMs: number;
}

type FoundImage = Omit<EnrichedImage, 'caption' | 'rationale'>;

interface CacheEntry {
  image: FoundImage | undefined;
  expiresAt: number;
}

const MIN_SUBJECT_WORDS = 2;
const OFFICIAL_SOURCES: readonly EnrichedImageSource[] = ['musaium', 'wikidata'];

export class ImageEnrichmentService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly sources: readonly [EnrichedImageSource, ImageSourceClient][];

  constructor(
    unsplashClient: ImageSourceClient | undefined,
    private readonly config: ImageEnrichmentConfig,
    commonsClient?: ImageSourceClient,
    musaiumClient?: ImageSourceClient,
    wikidataClient?: ImageSourceClient,
  ) {
    const byPriority: [EnrichedImageSource, ImageSourceClient | undefined][] = [
      ['musaium', musaiumClient],
      ['wikidata', wikidataClient],
      ['commons', commonsClient],
      ['unsplash', unsplashClient],
    ];
    this.sources = byPriority.filter(
      (entry): entry is [EnrichedImageSource, ImageSourceClient] => entry[1] !== undefined,
    );
  }

  async enrich(
    suggestion: Pick<SuggestedImage, 'query' | 'caption' | 'rationale'>,
  ): Promise<EnrichedImage[]> {
    const subject = suggestion.query.trim();
    if (!subject || maskPersonalData(subject).count > 0) return [];

    const image = await this.findImage(subject);
    if (!image) return [];
    return [{ ...image, caption: suggestion.caption, rationale: suggestion.rationale }];
  }

  private async findImage(subject: string): Promise<FoundImage | undefined> {
    const cacheKey = subject.toLowerCase();
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      logger.info('image_enrichment_cache_hit', { searchTerm: cacheKey });
      return cached.image;
    }
    this.cache.delete(cacheKey);

    const batches = await Promise.all(
      this.sources.map(
        async ([source, client]) => await this.searchSource(client, source, subject),
      ),
    );
    const best = batches
      .flatMap((batch) => batch ?? [])
      .sort((a, b) => b.score - a.score)
      .at(0);
    const credit = best ? await this.findCredit(best, subject) : {};
    const image = best && { ...best, ...credit };

    if (!batches.includes(null) && credit) {
      this.evictIfNeeded();
      this.cache.set(cacheKey, { image, expiresAt: Date.now() + this.config.cacheTtlMs });
    }
    logger.info('image_enrichment_success', { searchTerm: subject, source: image?.source });
    return image;
  }

  private async searchSource(
    client: ImageSourceClient,
    source: EnrichedImageSource,
    subject: string,
  ): Promise<FoundImage[] | null> {
    try {
      const photos = await within(this.config.fetchTimeoutMs, client.searchPhotos(subject));
      return photos.flatMap((photo, index) =>
        showsSubject(photo, source, subject) ? [toFoundImage(photo, index, source, subject)] : [],
      );
    } catch (err) {
      logger.warn(`image_enrichment_${source}_failed`, {
        searchTerm: subject,
        error: errorMessage(err),
      });
      return null;
    }
  }

  private async findCredit(
    { source, url }: FoundImage,
    subject: string,
  ): Promise<Partial<FoundImage> | null> {
    const client = this.sources.find(([name]) => name === source)?.[1];
    if (!client?.findCredit) return {};
    try {
      return toCreditFields(source, await within(CREDIT_TIMEOUT_MS, client.findCredit(url)));
    } catch (err) {
      logger.warn('image_credit_failed', { searchTerm: subject, error: errorMessage(err) });
      return null;
    }
  }

  private evictIfNeeded(): void {
    if (this.cache.size < this.config.cacheMaxEntries) return;
    const oldestKey = this.cache.keys().next().value;
    if (oldestKey !== undefined) {
      this.cache.delete(oldestKey);
    }
  }
}

async function within<T>(timeoutMs: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('IMAGE_ENRICHMENT_TIMEOUT'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

function showsSubject(
  photo: ImageSourcePhoto,
  source: EnrichedImageSource,
  subject: string,
): boolean {
  if (source !== 'musaium' && significantWords(subject).size < MIN_SUBJECT_WORDS) return false;
  return wordCoverage(photo.caption, subject) === 1;
}

function toFoundImage(
  photo: ImageSourcePhoto,
  index: number,
  source: EnrichedImageSource,
  subject: string,
): FoundImage {
  const { url, thumbnailUrl, caption, width, height } = photo;
  return {
    url,
    thumbnailUrl,
    source,
    score: OFFICIAL_SOURCES.includes(source)
      ? 1
      : scoreImage({ caption, source, width, height, apiPosition: index }, subject),
    ...toCreditFields(source, photo),
  };
}

function toCreditFields(
  source: EnrichedImageSource,
  { photographerName, license, pageUrl }: PhotoCredit,
): Pick<FoundImage, 'attribution' | 'license' | 'pageUrl'> {
  return {
    ...buildAttribution(source, photographerName),
    ...(license ? { license } : {}),
    ...(pageUrl ? { pageUrl } : {}),
  };
}

function buildAttribution(
  source: EnrichedImageSource,
  photographerName: string,
): { attribution?: string } {
  if (!photographerName) return {};
  if (source === 'unsplash') return { attribution: `Photo by ${photographerName} on Unsplash` };
  if (source === 'musaium') return {};
  return { attribution: photographerName };
}

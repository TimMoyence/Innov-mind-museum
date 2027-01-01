import { isSameArtist } from '@modules/knowledge-extraction/domain/web-page/same-fact';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';

import { buildLocalKnowledgeBlock } from './db-lookup.prompt';
import { gradeArtwork, gradeMuseum } from './grade-facts';

import type { MuseumEnrichmentRepoPort } from '@modules/knowledge-extraction/domain/ports/museum-enrichment-repo.port';
import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';
import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export interface LookedUpSubject {
  title: string;
  artist?: string | null;
}

const aboutOneArtwork = (
  pages: readonly ReadPage[],
  artist: string | null | undefined,
): readonly ReadPage[] => {
  if (artist) {
    return pages.filter(({ artwork }) => !artwork?.artist || isSameArtist(artwork.artist, artist));
  }
  const artists = pages.flatMap(({ artwork }) => artwork?.artist ?? []);
  const agree = artists.every((one) => artists.every((other) => isSameArtist(one, other)));
  return agree ? pages : [];
};

export class DbLookupService {
  constructor(
    private readonly pages: WebPageRepoPort,
    private readonly museumRepo: MuseumEnrichmentRepoPort,
  ) {}

  async lookup({ title, artist }: LookedUpSubject, locale: string): Promise<string> {
    if (!title.trim()) return '';
    try {
      const [pages, museums] = await Promise.all([
        this.pages.findNamed(title),
        this.museumRepo.searchByName(title, locale),
      ]);
      const now = new Date();
      return buildLocalKnowledgeBlock(
        [gradeArtwork(aboutOneArtwork(pages, artist), now), gradeMuseum(pages, now)],
        museums,
      );
    } catch (err) {
      logger.warn('db_lookup_error', { error: errorMessage(err) });
      return '';
    }
  }
}

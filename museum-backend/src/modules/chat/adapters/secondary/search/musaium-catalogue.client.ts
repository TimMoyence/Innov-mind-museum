import { THUMBNAIL_WIDTH_PX } from '@modules/chat/domain/ports/image-source.port';
import { wordCoverage } from '@modules/chat/useCase/image/image-scoring';
import { artworks } from '@modules/daily-art/adapters/secondary/catalog/artworks.data';

import type {
  ImageSourceClient,
  ImageSourcePhoto,
} from '@modules/chat/domain/ports/image-source.port';
import type { Artwork } from '@modules/daily-art/domain/artwork.types';

const legendOf = ({ title, artist, museum }: Artwork): string =>
  `${title.en}, ${artist.en}, ${museum.en}`;

export class MusaiumCatalogueClient implements ImageSourceClient {
  constructor(private readonly catalogue: readonly Artwork[] = artworks) {}

  searchPhotos(query: string): Promise<ImageSourcePhoto[]> {
    const match = this.catalogue.find(
      (artwork) =>
        wordCoverage(query, artwork.title.en) === 1 && wordCoverage(legendOf(artwork), query) === 1,
    );
    if (!match) return Promise.resolve([]);

    return Promise.resolve([
      {
        url: match.imageUrl,
        thumbnailUrl: match.imageUrl.replace(/\/\d+px-/, `/${String(THUMBNAIL_WIDTH_PX)}px-`),
        caption: legendOf(match),
        photographerName: 'Musaium curated',
      },
    ]);
  }
}

import { nameOf } from '@modules/knowledge-extraction/domain/web-page/names';

import type { NamedPage } from '@modules/knowledge-extraction/domain/web-page/named-page.types';
import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export const makeNamedPage = (page: ReadPage, others: Partial<NamedPage> = {}): NamedPage => ({
  ...page,
  aliases: [],
  artworkNames: [nameOf(page.artwork?.title ?? '') ?? ''].filter(Boolean),
  artistNames: [page.artwork?.artist ?? ''].filter(Boolean),
  museumNames: [nameOf(page.museum?.name ?? '') ?? ''].filter(Boolean),
  ...others,
});

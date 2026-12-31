export const SITE_ARTWORKS = {
  'liberty-leading-the-people': {
    artist: 'Eugène Delacroix',
    en: 'Liberty Leading the People',
    fr: 'La Liberté guidant le peuple',
  },
  'arnolfini-portrait': {
    artist: 'Jan van Eyck',
    en: 'The Arnolfini Portrait',
    fr: 'Les Époux Arnolfini',
  },
  'night-watch': {
    artist: 'Rembrandt van Rijn',
    en: 'The Night Watch',
    fr: 'La Ronde de nuit',
  },
  'wanderer-above-the-sea-of-fog': {
    artist: 'Caspar David Friedrich',
    en: 'Wanderer above the Sea of Fog',
    fr: 'Le Voyageur contemplant une mer de nuages',
  },
  'birth-of-venus': {
    artist: 'Sandro Botticelli',
    en: 'The Birth of Venus',
    fr: 'La Naissance de Vénus',
  },
  'garden-of-earthly-delights': {
    artist: 'Hieronymus Bosch',
    en: 'The Garden of Earthly Delights',
    fr: 'Le Jardin des délices',
  },
} as const;

export type SiteArtworkId = keyof typeof SITE_ARTWORKS;

export const SITE_ARTWORK_IDS = Object.keys(SITE_ARTWORKS) as SiteArtworkId[];

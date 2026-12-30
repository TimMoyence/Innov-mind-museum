import type { MuseumId } from '@/content/artworks';

import type { ModelName } from './modeles';

export interface Exhibit {
  name: ModelName;
  up?: number;
  plinth?: boolean;
  out?: number;
  aside?: number;
  turn?: number;
  size?: number;
}

interface Collection {
  tint: number;
  cloth: 'tissu' | 'brocart' | 'platre';
  floor: { name: string; metres: number; color: number };
  ceiling: 'gilt' | 'wood' | 'plain';
  walls: readonly [readonly Exhibit[], readonly Exhibit[]];
  stands: readonly [Exhibit, Exhibit, Exhibit];
  treasure: Required<Pick<Exhibit, 'name' | 'size' | 'turn'>>;
}

const TABLE = 0.95;
const CABINET = 2.36;

const mirrored: readonly Exhibit[] = [
  { name: 'console', out: 0.36 },
  { name: 'miroir', up: 2.2, out: 0.05, size: 1.25 },
];
const clock: Exhibit = { name: 'pendule', up: TABLE, out: 0.36 };
const candles: Exhibit = { name: 'candelabre', up: TABLE, out: 0.36, size: 0.9 };
const delft: readonly Exhibit[] = [
  { name: 'cabinet', out: 0.62 },
  ...[-0.55, 0, 0.55].map(
    (aside): Exhibit => ({ name: 'vase', up: CABINET, out: 0.6, aside, size: aside ? 0.8 : 1 }),
  ),
];
const antique = (name: ModelName): readonly Exhibit[] => [
  { name, plinth: true, out: 0.85, size: 2.15 },
];

const head = (name: ModelName): Exhibit => ({ name });
const aphrodite: Exhibit = { name: 'aphrodite', size: 0.78 };

export const COLLECTIONS: Record<MuseumId, Collection> = {
  louvre: {
    tint: 0x7f4046,
    cloth: 'brocart',
    floor: { name: 'parquet', metres: 2.4, color: 0xc6bec0 },
    ceiling: 'gilt',
    walls: [
      [...mirrored, clock],
      [...mirrored, candles],
    ],
    stands: [aphrodite, head('buste'), head('cheval')],
    treasure: { name: 'chat', size: 1, turn: 0.4 },
  },
  'national-gallery': {
    tint: 0x456a5a,
    cloth: 'tissu',
    floor: { name: 'biais', metres: 2.4, color: 0xa39a98 },
    ceiling: 'gilt',
    walls: [[...mirrored, candles], antique('zenobie')],
    stands: [head('buste'), head('coursier'), aphrodite],
    treasure: { name: 'cheval', size: 0.85, turn: 1 },
  },
  rijksmuseum: {
    tint: 0x536282,
    cloth: 'tissu',
    floor: { name: 'damier', metres: 2.6, color: 0xd8d4cc },
    ceiling: 'gilt',
    walls: [delft, delft],
    stands: [head('lion'), head('buste'), head('vase')],
    treasure: { name: 'navire', size: 0.98, turn: 0.1 },
  },
  'hamburger-kunsthalle': {
    tint: 0x73828f,
    cloth: 'platre',
    floor: { name: 'lames', metres: 2.4, color: 0xcfc6bb },
    ceiling: 'plain',
    walls: [antique('athena'), antique('mars')],
    stands: [head('coursier'), aphrodite, head('buste')],
    treasure: { name: 'jumelles', size: 1, turn: 0.6 },
  },
  uffizi: {
    tint: 0x9a8272,
    cloth: 'brocart',
    floor: { name: 'tomettes', metres: 2.2, color: 0xbfaea6 },
    ceiling: 'wood',
    walls: [antique('mars'), antique('zenobie')],
    stands: [aphrodite, head('lion'), head('buste')],
    treasure: { name: 'coquillage', size: 1.1, turn: 0.5 },
  },
  prado: {
    tint: 0x57527c,
    cloth: 'brocart',
    floor: { name: 'dalles', metres: 2.4, color: 0xd6cec4 },
    ceiling: 'gilt',
    walls: [
      [...mirrored, candles],
      [...mirrored, clock],
    ],
    stands: [head('taureau'), head('buste'), head('cheval')],
    treasure: { name: 'elephant', size: 1.1, turn: 0.7 },
  },
};

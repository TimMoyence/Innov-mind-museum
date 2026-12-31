import type { MuseumId } from '@/content/artworks';

export const ROOM = { width: 12, height: 5.2, length: 14, eye: 1.9 };

interface Ceiling {
  height: (away: number) => number;
  glass: { from: number; to: number; between?: readonly [number, number] };
}

const HALF = ROOM.width / 2;
const round = (share: number) => Math.sqrt(Math.max(0, 1 - share * share));
const cove = (edge: number, rise: number) => (away: number) =>
  ROOM.height + rise * round(Math.max(0, (away - edge) / (HALF - edge)));
const POINT = 3;

export const CEILINGS: Record<MuseumId, Ceiling> = {
  louvre: { height: cove(3.2, 1.7), glass: { from: 0, to: 2.9 } },
  'national-gallery': {
    height: cove(4.9, 0.9),
    glass: { from: 0, to: 2, between: [1.4, 5.4] },
  },
  rijksmuseum: {
    height: (away) =>
      ROOM.height +
      (2.4 * Math.sqrt(Math.max(0, (HALF + POINT) ** 2 - (away + POINT) ** 2))) /
        Math.sqrt((HALF + POINT) ** 2 - POINT ** 2),
    glass: { from: 0, to: 1.1 },
  },
  'hamburger-kunsthalle': {
    height: (away) => ROOM.height + 0.9 * Math.min(1, (HALF - away) / 1.4),
    glass: { from: 0, to: 4.4 },
  },
  uffizi: {
    height: (away) => ROOM.height + 2.3 * (1 - away / HALF),
    glass: { from: 1.2, to: 2.8 },
  },
  prado: { height: cove(0, 2.7), glass: { from: 0, to: 1.2 } },
};

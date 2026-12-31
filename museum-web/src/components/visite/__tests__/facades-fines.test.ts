import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { type ComponentProps, createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import Visite from '@/components/visite/Visite';
import type { MuseumId } from '@/content/artworks';

interface Picture {
  metadata: () => Promise<{ width: number; height: number }>;
  resize: (size: { width: number; height: number }) => Picture;
  greyscale: () => Picture;
  raw: () => Picture;
  png: () => Picture;
  toBuffer: () => Promise<Buffer>;
}

const load = createRequire(createRequire(import.meta.url).resolve('next/package.json'));
const sharp = load('sharp') as (source: string | Buffer) => Picture;

const FOLDER = join(process.cwd(), 'public/images/visite');
const FORMER = { width: 960, height: 1200 };
const FLOORS = Object.entries({
  louvre: 1.8,
  'national-gallery': 1.2,
  rijksmuseum: 1.75,
  'hamburger-kunsthalle': 1.15,
  uffizi: 1.07,
  prado: 1.2,
} satisfies Record<MuseumId, number>);

const fileOf = (museum: string) => join(FOLDER, `${museum}-telephone.avif`);

const detailBeyondFormerSize = async (file: string) => {
  const { width, height } = await sharp(file).metadata();
  const reduced = await sharp(file).resize(FORMER).png().toBuffer();
  const [fine, coarse] = await Promise.all([
    sharp(file).greyscale().raw().toBuffer(),
    sharp(reduced).resize({ width, height }).greyscale().raw().toBuffer(),
  ]);
  return (
    fine.reduce((sum, value, at) => sum + Math.abs(value - (coarse[at] ?? 0)), 0) / fine.length
  );
};

describe('SITE-IMAGES-3 · la façade du téléphone est fine et légère', () => {
  let served = '';
  beforeAll(() => {
    const page = new DOMParser().parseFromString(
      renderToString(
        createElement(Visite, { locale: 'fr' } as ComponentProps<typeof Visite>, 'fin'),
      ),
      'text/html',
    );
    served = page.querySelector('.visite-porte source')?.getAttribute('srcset') ?? '';
  });

  it('SITE-IMAGES-3 · la page demande la façade sous son nouveau nom', () => {
    expect(served).toBe('/images/visite/louvre-telephone.avif');
    expect(readdirSync(FOLDER).filter((name) => name.endsWith('-etroit.avif'))).toEqual([]);
  });

  it.each(FLOORS)(
    'SITE-IMAGES-3 · %s : 1600 sur 2000, 60 Ko au plus, un vrai détail',
    async (museum, floor) => {
      expect(readdirSync(FOLDER)).toContain(`${museum}-telephone.avif`);
      const { width, height } = await sharp(fileOf(museum)).metadata();

      expect([width, height]).toEqual([1600, 2000]);
      expect(statSync(fileOf(museum)).size).toBeLessThanOrEqual(60 * 1024);
      expect(await detailBeyondFormerSize(fileOf(museum))).toBeGreaterThan(floor);
    },
  );
});

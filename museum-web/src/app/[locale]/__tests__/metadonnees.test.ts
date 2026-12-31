import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Metadata } from 'next';
import { describe, expect, it } from 'vitest';

import * as accessibility from '../accessibility/page';
import * as b2b from '../b2b/page';
import * as cookies from '../cookies/page';
import * as museum from '../musees/[musee]/page';
import * as artwork from '../oeuvres/[oeuvre]/page';
import * as artworks from '../oeuvres/page';
import * as home from '../page';
import * as privacy from '../privacy/page';
import * as security from '../security/page';
import * as subprocessors from '../subprocessors/page';
import * as support from '../support/page';
import * as terms from '../terms/page';

type Generate = (props: { params: Promise<never> }) => Promise<Metadata>;

const PAGES: [string, Generate, Record<string, string>][] = [
  ['', home.generateMetadata, {}],
  ['/b2b', b2b.generateMetadata, {}],
  ['/oeuvres', artworks.generateMetadata, {}],
  ['/oeuvres/night-watch', artwork.generateMetadata, { oeuvre: 'night-watch' }],
  ['/musees/prado', museum.generateMetadata, { musee: 'prado' }],
  ['/support', support.generateMetadata, {}],
  ['/privacy', privacy.generateMetadata, {}],
  ['/terms', terms.generateMetadata, {}],
  ['/cookies', cookies.generateMetadata, {}],
  ['/subprocessors', subprocessors.generateMetadata, {}],
  ['/security', security.generateMetadata, {}],
  ['/accessibility', accessibility.generateMetadata, {}],
];

const jpegSize = (file: string): [number, number] => {
  const bytes = readFileSync(file);
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes.readUInt8(at + 1);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error(`dimensions illisibles : ${file}`);
};

const renderedTitle = ({ title }: Metadata): string => {
  if (typeof title === 'string') return `${title} | Musaium`;
  return title && 'absolute' in title ? title.absolute : '';
};

describe.each(['fr', 'en'])('SITE-SEO-1 · métadonnées en %s', (locale) => {
  it.each(PAGES)('SITE-SEO-1 · page « %s »', async (path, generate, extra) => {
    const metadata = await generate({ params: Promise.resolve({ locale, ...extra } as never) });

    expect(renderedTitle(metadata).match(/musaium/gi)).toHaveLength(1);
    expect(metadata.description?.length ?? 0).toBeGreaterThan(40);
    expect(metadata.alternates?.canonical).toBe(`https://musaium.com/${locale}${path}`);
    const [image] = metadata.openGraph?.images as { url: string; width: number; height: number }[];
    expect([image?.width, image?.height]).toEqual([1200, 630]);
    const file = resolve(process.cwd(), `public${image?.url ?? '/absente'}`);
    expect(existsSync(file)).toBe(true);
    expect(jpegSize(file)).toEqual([1200, 630]);
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image' });
  });

  it('SITE-SEO-1 · chaque page a son titre et sa description', async () => {
    const all = await Promise.all(
      PAGES.map(([, generate, extra]) =>
        generate({ params: Promise.resolve({ locale, ...extra } as never) }),
      ),
    );

    expect(new Set(all.map(renderedTitle)).size).toBe(PAGES.length);
    expect(new Set(all.map(({ description }) => description)).size).toBe(PAGES.length);
  });
});

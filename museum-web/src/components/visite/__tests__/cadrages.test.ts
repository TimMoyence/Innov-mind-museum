import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { differenceBetween, sharp } from './sharp.fixtures';

const FOLDER = join(process.cwd(), 'public/images/oeuvres');
const SHOWN = '-visite.webp';
const VISITED = readdirSync(FOLDER).flatMap((name) =>
  name.endsWith(SHOWN) ? [name.slice(0, -SHOWN.length)] : [],
);

const CLOSER = 3;

const pixelsOf = async (name: string, cut = 0) => {
  const picture = sharp(join(FOLDER, name));
  const { width, height } = await picture.metadata();
  return picture
    .extract({ left: cut, top: cut, width: width - 2 * cut, height: height - 2 * cut })
    .resize({ width: 640, height: 640, fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
};

describe('SITE-IMAGES-6 · le tableau garde son cadrage quand il se précise', () => {
  it('SITE-IMAGES-6 · les six œuvres de la visite sont comparées', () => {
    expect(VISITED).toHaveLength(6);
  });

  it.each(VISITED)(
    'SITE-IMAGES-6 · %s : l’image de la page et celle de la 3D montrent la même toile',
    async (id) => {
      const [page, closer, shown] = await Promise.all([
        pixelsOf(`${id}.webp`),
        pixelsOf(`${id}.webp`, CLOSER),
        pixelsOf(id + SHOWN),
      ]);

      expect(differenceBetween(page, shown)).toBeLessThan(differenceBetween(closer, shown));
    },
  );
});

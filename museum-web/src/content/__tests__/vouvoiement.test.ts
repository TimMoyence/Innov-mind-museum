import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { answersFor } from '@/content/answers';
import { ARTWORKS } from '@/content/artworks';

const TUTOIE =
  /(?<!\p{L})(?:tu|toi|te|ta|tes|t['’]\p{L}+|Regarde|Observe|Imagine|Prends|Remarque|Pense)(?!\p{L})/u;

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

describe('SITE-VRAI-4 · Musaium vouvoie le visiteur', () => {
  it('SITE-VRAI-4 · le repérage reconnaît un tutoiement, pas un mot voisin', () => {
    expect(['Que penses-tu de ce ciel ?', 'Regarde la lumière.'].every((t) => TUTOIE.test(t))).toBe(
      true,
    );
    expect(TUTOIE.test('Le miroir reflète une étendue ; que souhaitez-vous savoir ?')).toBe(false);
  });

  it('SITE-VRAI-4 · aucune réponse française publiée ne tutoie', () => {
    const familiar = ARTWORKS.flatMap(({ id }) =>
      answersFor(id, 'fr')
        .filter(({ text }) => TUTOIE.test(text))
        .map(({ question }) => `${id} ${question}`),
    );

    expect(familiar).toEqual([]);
  });

  it.each(['fr', 'en'] as const)('SITE-VRAI-4 · la voix lit la réponse affichée (%s)', (locale) => {
    const subtitles = readFileSync(
      join(process.cwd(), `public/images/oeuvres/birth-of-venus-${locale}.vtt`),
      'utf8',
    );
    const [spoken] = answersFor('birth-of-venus', locale);

    expect(flat(subtitles)).toContain(flat(spoken?.text ?? 'réponse absente'));
  });
});

import { gradeArtwork } from '@modules/knowledge-extraction/useCase/lookup/grade-facts';
import { makeArtworkPage, NOW } from 'tests/helpers/knowledge-extraction/read-page.fixtures';

import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';

const GALLERY = 'https://nationalgallery.org.uk/paintings/arnolfini';
const TATE = 'https://tate.org.uk/arnolfini';
const BRITANNICA = 'https://britannica.com/topic/arnolfini';
const BLOG = 'https://carnet-dart.fr/arnolfini';
const OTHER_BLOG = 'https://histoires-peintes.com/arnolfini';
const THIRD_BLOG = 'https://regards.net/arnolfini';

const given = (pages: ReadPage[], field: string): [string, number][] =>
  gradeArtwork(pages, NOW)
    .filter((fact) => fact.field === field)
    .map(({ value, note }) => [value, note]);

const dated = (...pages: [url: string, date: string, age?: number][]): [string, number][] =>
  given(
    pages.map(([url, date, age]) => makeArtworkPage(url, { date }, age)),
    'date',
  );

describe('MEM-2 · the grade of a fact comes from the site', () => {
  it.each([
    [GALLERY, 90],
    [BRITANNICA, 75],
    [BLOG, 40],
    ['https://fr.vikidia.org/wiki/Arnolfini', 20],
    ['https://louvre.fr.exemple.com/arnolfini', 40],
  ])('MEM-2 · %s alone is worth %d', (url, note) => {
    expect(dated([url, '1434'])).toEqual([['1434', note]]);
  });

  it('MEM-2 · two sites that agree are worth 15 more, once, up to 100', () => {
    expect(dated([BLOG, '1434'], [OTHER_BLOG, '1434'])).toEqual([['1434', 55]]);
    expect(dated([BLOG, '1434'], [OTHER_BLOG, '1434'], [THIRD_BLOG, '1434'])).toEqual([
      ['1434', 55],
    ]);
    expect(dated([GALLERY, '1434'], [BLOG, '1434'])).toEqual([['1434', 100]]);
    expect(dated([GALLERY, '1434'], [TATE, '1434'])).toEqual([['1434', 100]]);
  });

  it.each([
    [BLOG, 'https://carnet-dart.fr/autre-page'],
    ['https://fr.exemple.com/a', 'https://en.exemple.com/a'],
    ['https://a.wordpress.com/x', 'https://b.wordpress.com/x'],
  ])('MEM-2 · %s and %s are one site', (one, other) => {
    expect(dated([one, '1434'], [other, '1434'])).toEqual([['1434', 40]]);
  });

  it('MEM-2 · the bonus goes to the fact, not to the page', () => {
    const pages = [
      makeArtworkPage(BRITANNICA, { date: '1434', description: 'Un couple dans une chambre.' }),
      makeArtworkPage(BLOG, { date: '1434', description: 'Deux époux se tiennent la main.' }),
    ];
    expect(given(pages, 'date')).toEqual([['1434', 90]]);
    expect(given(pages, 'description')).toEqual([
      ['Un couple dans une chambre.', 75],
      ['Deux époux se tiennent la main.', 40],
    ]);
  });

  it('MEM-2 · an approximate year agrees, a range does not', () => {
    expect(dated([BLOG, 'vers 1434'], [OTHER_BLOG, '1434'])[0][1]).toBe(55);
    expect(dated([BLOG, '1434'], [OTHER_BLOG, '1434-1436'])[0][1]).toBe(40);
  });

  it('MEM-2 · dimensions agree within half a centimetre', () => {
    const sized = (one: string, other: string): number =>
      given(
        [
          makeArtworkPage(BLOG, { dimensions: one }),
          makeArtworkPage(OTHER_BLOG, { dimensions: other }),
        ],
        'dimensions',
      )[0][1];
    expect(sized('82,2 × 60 cm', '82.2 cm × 60 cm')).toBe(55);
    expect(sized('82,2 × 60 cm', '82.7 x 60 cm')).toBe(55);
    expect(sized('82,2 × 60 cm', '82.8 x 60 cm')).toBe(40);
  });

  it('MEM-2 · the same artist agrees whatever the case and the accents', () => {
    const pages = [
      makeArtworkPage(BLOG, { artist: 'Jan van Eyck' }),
      makeArtworkPage(OTHER_BLOG, { artist: 'JAN VAN EYCK' }),
    ];
    expect(given(pages, 'artist')).toEqual([['Jan van Eyck', 55]]);
  });

  it('MEM-2 · a museum wins over any other page, in any reading order', () => {
    expect(dated([GALLERY, '1434'], [BLOG, '1440'])).toEqual([['1434', 90]]);
    expect(dated([BLOG, '1440'], [GALLERY, '1434'])).toEqual([['1434', 90]]);
    expect(dated([BRITANNICA, '1440'], [BLOG, '1440'], [GALLERY, '1434', 5])).toEqual([
      ['1434', 90],
    ]);
  });

  it('MEM-2 · between two museums, the page read last wins', () => {
    expect(dated([GALLERY, '1434', 1], [TATE, '1435', 0])).toEqual([['1435', 90]]);
    expect(dated([TATE, '1435', 0], [GALLERY, '1434', 1])).toEqual([['1435', 90]]);
  });

  it('MEM-2 · only one technique is given, every description is', () => {
    const pages = [
      makeArtworkPage(BLOG, { technique: 'Huile sur toile', context: 'Un contrat de mariage ?' }),
      makeArtworkPage(GALLERY, { technique: 'Huile sur chêne', context: 'Peint à Bruges.' }),
    ];
    expect(given(pages, 'technique')).toEqual([['Huile sur chêne', 90]]);
    expect(given(pages, 'context')).toEqual([
      ['Peint à Bruges.', 90],
      ['Un contrat de mariage ?', 40],
    ]);
  });

  it('MEM-2 · a stale page neither counts nor confirms', () => {
    expect(dated([BLOG, '1434', 1], [OTHER_BLOG, '1434', 90])).toEqual([['1434', 40]]);
    expect(dated([BLOG, '1434', 1], [OTHER_BLOG, '1434', 89])).toEqual([['1434', 55]]);
  });
});

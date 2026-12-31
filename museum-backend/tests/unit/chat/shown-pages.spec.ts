import { isWikidataPage, shownPages } from '@modules/chat/useCase/web-search/shown-pages';

import { makeCitationSource } from '../../helpers/chat/citation-source.fixtures';

const page = (id: string, quote: string) =>
  makeCitationSource({ type: 'web', url: `https://example.org/${id}`, title: id, quote });

const MONA = page('Mona Lisa', 'A half-length portrait by Leonardo, kept in the musée du Louvre.');
const STARRY = page('Starry Night', 'An oil-on-canvas painting by Vincent van Gogh, June 1889.');
const RECEIVED = [MONA, STARRY];

const cite = (quote: string, url = 'https://invente.example/x') =>
  makeCitationSource({ type: 'web', url, quote });

describe('shownPages', () => {
  it.each([
    ['la phrase exacte', cite('A half-length portrait by Leonardo')],
    ['une autre casse', cite('A HALF-LENGTH PORTRAIT BY LEONARDO')],
    ['d’autres espaces', cite('A  half-length\tportrait\nby Leonardo')],
    ['des accents décomposés', cite('kept in the musée du Louvre'.normalize('NFD'))],
    ['le titre et l’extrait', cite('Mona Lisa: A half-length portrait')],
    ['l’adresse de la page', cite('Une phrase reformulée par le guide.', MONA.url)],
  ])('montre la page citée par %s', (_case, cited) => {
    expect(shownPages([cited], RECEIVED)).toEqual([MONA]);
  });

  it.each([
    ['rien n’est cité', []],
    ['la phrase est inventée', [cite('This sentence appears in no received page.')]],
    ['la citation est trop courte pour désigner une page', [cite('Leonardo')]],
  ])('montre toutes les pages reçues quand %s', (_case, cited) => {
    expect(shownPages(cited, RECEIVED)).toEqual(RECEIVED);
  });

  it('garde l’ordre des pages reçues et ignore les citations inventées', () => {
    const cited = [
      cite('An oil-on-canvas painting by Vincent van Gogh'),
      cite('This sentence appears in no received page.'),
      cite('A half-length portrait by Leonardo'),
    ];
    expect(shownPages(cited, [...RECEIVED, page('Other', 'Another text entirely.')])).toEqual(
      RECEIVED,
    );
  });

  it('montre toutes les pages qui contiennent la phrase citée', () => {
    const copy = page('Copie', MONA.quote);
    expect(shownPages([cite('A half-length portrait by Leonardo')], [MONA, STARRY, copy])).toEqual([
      MONA,
      copy,
    ]);
  });

  it('préfère l’adresse d’une page reçue à une phrase partagée', () => {
    const copy = page('Copie', MONA.quote);
    const cited = cite('A half-length portrait by Leonardo', MONA.url);
    expect(shownPages([cited], [MONA, STARRY, copy])).toEqual([MONA]);
  });

  it('montre les pages d’où vient la phrase quand l’adresse est celle d’une autre page reçue', () => {
    const copy = page('Copie', MONA.quote);
    const cited = cite(MONA.quote, STARRY.url);
    expect(shownPages([cited], [MONA, STARRY])).toEqual([MONA]);
    expect(shownPages([cited], [MONA, STARRY, copy])).toEqual([MONA, copy]);
  });

  it('ne montre rien quand aucune page n’a été reçue', () => {
    expect(shownPages([cite('A half-length portrait by Leonardo')], [])).toEqual([]);
  });
});

describe('isWikidataPage', () => {
  it.each([
    ['https://www.wikidata.org/wiki/Q12418', true],
    ['https://m.wikidata.org/wiki/Q12418', true],
    ['https://fr.wikipedia.org/wiki/La_Joconde', false],
    ['https://notwikidata.org/wiki/Q12418', false],
    ['pas une adresse', false],
  ])('%s → %s', (url, expected) => {
    expect(isWikidataPage({ url })).toBe(expected);
  });
});

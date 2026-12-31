import { normalize } from '@modules/chat/useCase/orchestration/sources-validator';
import { distinctPages } from '@modules/chat/useCase/web-search/distinct-pages';

const page = (url: string, title: string) => ({ url, title });

describe('normalize', () => {
  it.each([
    ['', ''],
    ['  ', ''],
    [' La\u00a0 JOCONDE\n', 'la joconde'],
    ['ﬁn', 'fin'],
  ])('reads « %s » as « %s »', (text, expected) => {
    expect(normalize(text)).toBe(expected);
  });
});

describe('distinctPages', () => {
  it('returns nothing for nothing', () => {
    expect(distinctPages([])).toEqual([]);
  });

  it('keeps the first address of a page, whatever the case and spacing of its title', () => {
    const first = page('https://www.louvre.fr/a', 'La Joconde');
    const other = page('https://louvre.fr/c', 'Vénus de Milo');

    expect(distinctPages([first, page('https://louvre.fr/b', ' la  JOCONDE '), other])).toEqual([
      first,
      other,
    ]);
  });

  it('prefers the first citable address, at its own rank', () => {
    const [first, other, second, third] = [
      page('https://louvre.fr/a', 'La Joconde'),
      page('https://louvre.fr/b', 'Vénus de Milo'),
      page('https://louvre.fr/c', 'La Joconde'),
      page('https://louvre.fr/d', 'La Joconde'),
    ];

    expect(distinctPages([first, other, second, third], ({ url }) => url !== first.url)).toEqual([
      other,
      second,
    ]);
  });

  it('never compares pages without a title or a readable address', () => {
    const pages = [
      page('https://louvre.fr/a', ' '),
      page('https://louvre.fr/b', ''),
      page('louvre', 'La Joconde'),
      page('louvre', 'La Joconde'),
    ];

    expect(distinctPages(pages)).toEqual(pages);
  });
});

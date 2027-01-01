import fc from 'fast-check';

import { pagesToRead } from '@modules/chat/useCase/web-search/source-rank';
import { pageAddress } from '@modules/knowledge-extraction/domain/web-page/canonical-url';
import { cleanFacts } from '@modules/knowledge-extraction/domain/web-page/clean-facts';
import {
  isFresh,
  isToRead,
  lastRetryableAttempt,
  oldestFreshReading,
} from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { agree, isSameArtist } from '@modules/knowledge-extraction/domain/web-page/same-fact';
import { museumSite, siteNote } from '@modules/knowledge-extraction/domain/web-page/site-grade';
import { registerWebPageRetentionCron } from '@modules/knowledge-extraction/jobs/web-page-retention-cron.registrar';
import { registerScheduledJob } from '@shared/queue/scheduled-jobs';
import {
  makeArtworkFacts,
  makeMuseumFacts,
  makeStoredPage,
  NOW,
} from 'tests/helpers/knowledge-extraction/read-page.fixtures';

jest.mock('@shared/queue/scheduled-jobs', () => ({ registerScheduledJob: jest.fn() }));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (elapsed: number): Date => new Date(NOW.getTime() - elapsed);

const HOSTS = ['louvre.fr', 'britannica.com', 'carnet-dart.fr', 'vikidia.org', 'www.louvre.fr'];
const anAddress = fc.oneof(
  fc
    .tuple(fc.constantFrom(...HOSTS), fc.webPath(), fc.constantFrom('', '?utm_source=x', '#haut'))
    .map(([host, path, tail]) => `https://${host}${path}${tail}`),
  fc.string(),
);

describe('pageAddress', () => {
  it.each([
    ['https://site.fr/a?utm_source=x#haut', 'https://site.fr/a'],
    ['https://www.site.fr/a/', 'https://site.fr/a'],
    ['https://fr.m.wikipedia.org/wiki/Guernica', 'https://fr.wikipedia.org/wiki/Guernica'],
    ['https://m.fr/a', 'https://m.fr/a'],
    ['pas une adresse', null],
    ['', null],
    [`https://site.fr/${'a'.repeat(2048)}`, null],
  ])('%s → %s', (raw, address) => {
    expect(pageAddress(raw)).toBe(address);
  });
});

describe('pagesToRead', () => {
  it('pays at most five readings, each address once, best sites first', () => {
    fc.assert(
      fc.property(fc.array(anAddress, { maxLength: 20 }), (urls) => {
        const chosen = pagesToRead(urls.map((url) => ({ url }))).map(({ url }) => url);
        const addresses = chosen.map(pageAddress);
        const notes = chosen.map(siteNote);
        const readable = new Set(urls.map(pageAddress).filter((address) => address !== null));

        expect(chosen).toHaveLength(Math.min(5, readable.size));
        expect(new Set(addresses).size).toBe(chosen.length);
        expect(urls).toEqual(expect.arrayContaining(chosen));
        expect(notes).toEqual([...notes].sort((left, right) => right - left));
      }),
    );
  });
});

describe('siteNote', () => {
  it.each([
    ['https://louvre.fr/a', 90],
    ['https://louvre.fr.exemple.com/a', 40],
    ['https://fr.wikipedia.org/a', 75],
    ['https://kids.britannica.com/a', 20],
    ['pas une adresse', 40],
  ])('%s → %d', (url, note) => {
    expect(siteNote(url)).toBe(note);
  });
});

describe('museumSite', () => {
  it.each([
    ['https://collections.louvre.fr/a', 'louvre.fr'],
    ['https://www.petitpalais.paris.fr/a', 'petitpalais.paris.fr'],
    ['https://carnavalet.paris.fr/a', 'carnavalet.paris.fr'],
    ['https://paris.fr/a', undefined],
    ['pas une adresse', undefined],
  ])('%s → %s', (url, site) => {
    expect(museumSite(url)).toBe(site);
  });
});

describe('cleanFacts', () => {
  const described = (description: string) =>
    cleanFacts({ artwork: makeArtworkFacts({ description }), museum: null }).artwork?.description;

  it.each([
    ['Peint à Bruges (voir www.a.fr/b) en 1434.', 'Peint à Bruges (voir en 1434.'],
    ['Selon carnet-dart.fr, un couple.', 'Selon un couple.'],
    ['82.2 cm × 60 cm, 180 av. J.-C.', '82.2 cm × 60 cm, 180 av. J.-C.'],
    ['Écrire à lea@carnet-dart.fr', 'Écrire à'],
    ['https://a.fr', null],
    ['Billets sur Louvre.fr ou LOUVRE.FR', 'Billets sur ou'],
    ['Né à Paris.Il meurt en 1441.', 'Né à Paris.Il meurt en 1441.'],
    ['Ecole fran\u0000aise \ud800', 'Ecole franaise'],
    ['Di-So 10.00-18.00', 'Di-So 10.00-18.00'],
    ['Plus de 1 200 000 objets', 'Plus de 1 200 000 objets'],
  ])('%s → %s', (value, kept) => {
    expect(described(value)).toBe(kept);
  });

  it('keeps no subject without a name', () => {
    expect(
      cleanFacts({
        artwork: makeArtworkFacts({ title: ' ' }),
        museum: makeMuseumFacts({ name: 'https://louvre.fr' }),
      }),
    ).toEqual({ artwork: null, museum: null });
  });
});

describe('page freshness', () => {
  const artworkPage = (elapsed: number) =>
    makeStoredPage({ readAt: ago(elapsed), artwork: makeArtworkFacts() });
  const museumPage = (elapsed: number) =>
    makeStoredPage({ readAt: ago(elapsed), museum: makeMuseumFacts({ admissionFees: '22 €' }) });

  it('pays a reading again exactly when a fact of the page is stale', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 * DAY }), (elapsed) => {
        expect(isToRead(artworkPage(elapsed), NOW)).toBe(elapsed >= 90 * DAY);
        expect(isToRead(museumPage(elapsed), NOW)).toBe(elapsed >= 7 * DAY);
        expect(isFresh('date', ago(elapsed), NOW)).toBe(elapsed < 90 * DAY);
        expect(isFresh('openingHours', ago(elapsed), NOW)).toBe(elapsed < 7 * DAY);
      }),
    );
  });

  it('never pays two attempts within 24 hours, whatever the age of the page', () => {
    fc.assert(
      fc.property(
        fc.option(fc.integer({ min: 0, max: 200 * DAY })),
        fc.integer({ min: 0, max: DAY - 1 }),
        (age, sinceAttempt) => {
          const page = makeStoredPage({
            readAt: age === null ? null : ago(age),
            attemptedAt: ago(sinceAttempt),
          });
          expect(isToRead(page, NOW)).toBe(false);
        },
      ),
    );
  });

  it.each([
    [7 * DAY - 1, false],
    [7 * DAY, true],
  ])('a page with fees read %d ms ago → %s', (elapsed, toRead) => {
    expect(isToRead(museumPage(elapsed), NOW)).toBe(toRead);
  });

  it('sets the bounds of the purge', () => {
    expect(oldestFreshReading(NOW)).toEqual(ago(90 * DAY));
    expect(lastRetryableAttempt(NOW)).toEqual(ago(DAY));
  });
});

describe('agree', () => {
  it.each([
    ['date', 'vers 1434', '1434', true],
    ['date', '1434-1436', '1434', false],
    ['date', 'avant 1434', '1434', false],
    ['date', '190 av. J.-C.', '190', false],
    ['date', '190 avant J.-C.', '190 av. J.-C.', true],
    ['date', '190 avant Jésus-Christ', '190 BC', true],
    ['date', '190 avant notre ère', '190 v. Chr.', true],
    ['date', '190 before Christ', '190 a.C.', true],
    ['date', '190 avant J.-C.', '190 apr. J.-C.', false],
    ['date', '1434, avant juillet', '1434', true],
    ['dimensions', '82,2 × 60 cm', '82.2 cm x 60 cm', true],
    ['dimensions', '822 × 600 mm', '82,2 × 60 cm', true],
    ['dimensions', '82,2 × 60 cm', '82,8 × 60 cm', false],
    ['dimensions', '82 × 60', '82 × 60', false],
    ['artist', 'Van Eyck, Jan', 'Jan van Eyck', true],
    ['artist', '', '', false],
    ['description', 'Un couple.', 'Un couple.', false],
  ])('%s: %s / %s → %s', (field, one, other, same) => {
    const reversed = [other, one] as const;
    expect(agree(field, one, other)).toBe(same);
    expect(agree(field, ...reversed)).toBe(same);
  });
});

describe('isSameArtist', () => {
  it.each([
    ['Van Eyck', 'Jan van Eyck', true],
    ['Édouard Manet', 'Claude Monet', false],
    ['', 'Jan van Eyck', false],
  ])('%s / %s → %s', (one, other, same) => {
    expect(isSameArtist(one, other)).toBe(same);
  });
});

it('the daily purge counts the pages it removes', async () => {
  const prune = jest.fn().mockResolvedValue(3);

  registerWebPageRetentionCron({ prune } as never, {
    connection: { host: 'localhost' },
    cronPattern: '15 3 * * *',
  });

  const [job] = jest.mocked(registerScheduledJob).mock.calls[0];
  expect(job).toMatchObject({ name: 'retention-prune-web-pages', cronPattern: '15 3 * * *' });
  await expect(job.handler()).resolves.toEqual({ rowsAffected: 3 });
  expect(prune).toHaveBeenCalledWith(expect.any(Date));
});

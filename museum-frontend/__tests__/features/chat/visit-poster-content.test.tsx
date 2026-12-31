import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  makeAssistantMessage,
  makeChatUiMessage,
  makeEnrichedImage,
} from '../../helpers/factories';
import { nonNull } from '../../helpers/nonNull';
import { speakAppLanguage } from '../../helpers/real-i18n';
import {
  buildVisitSummary,
  type ChatUiMessage,
  type ChatUiMessageMetadata,
} from '@/features/chat/application/chatSessionLogic.pure';
import { VisitPoster } from '@/features/chat/ui/VisitPoster';

const PHOTO = 'file:///miroir.jpg';
const MIRROR = 'Que voit-on dans le miroir ?';
const ARNOLFINI = {
  title: 'Les Époux Arnolfini',
  artist: 'Jan van Eyck',
  museum: 'National Gallery',
};
const COMMONS = makeEnrichedImage({
  source: 'commons',
  thumbnailUrl: 'https://commons.test/arnolfini.jpg',
  attribution: 'Marie Martin',
  license: 'CC BY-SA 4.0',
});

const at = (day: number, minute = 0): string =>
  new Date(Date.UTC(2026, 11, day, 14, minute)).toISOString();

const ask = (text: string, photo?: string, createdAt = at(28)): ChatUiMessage =>
  makeChatUiMessage({ text, createdAt, image: photo ? { url: photo, expiresAt: '' } : null });

const answer = (metadata: ChatUiMessageMetadata = {}, createdAt = at(28, 1)): ChatUiMessage =>
  makeAssistantMessage({
    createdAt,
    metadata: { detectedArtwork: ARNOLFINI, ...metadata },
  });

const show = (
  messages: ChatUiMessage[],
  language: Parameters<typeof speakAppLanguage>[0] = 'fr',
) => {
  speakAppLanguage(language);
  const [poster] = buildVisitSummary(messages, 'Balade à Bordeaux').posters;
  render(<VisitPoster poster={nonNull(poster)} width={360} onReady={jest.fn()} />);
};

const headline = () => screen.getByTestId('visit-poster-headline').props.children as string;
const picture = () =>
  (screen.queryByTestId('visit-poster-photo')?.props as { source: { uri: string } } | undefined)
    ?.source.uri;

describe("SOU-1 · l'affiche d'une œuvre", () => {
  it('shows the visitor’s photo and question, the artwork, the museum and the day', () => {
    show([ask(MIRROR, PHOTO), answer()]);

    expect(headline()).toBe(MIRROR);
    expect(picture()).toBe(PHOTO);
    expect(screen.getByText('Les Époux Arnolfini · Jan van Eyck')).toBeTruthy();
    expect(screen.getByText('National Gallery · 28 décembre 2026')).toBeTruthy();
    expect(screen.queryByTestId('visit-poster-credit')).toBeNull();
  });

  it('prefers the visitor’s photo to the one found', () => {
    show([
      ask('Qui est-ce ?'),
      answer({ images: [COMMONS] }),
      ask(MIRROR, PHOTO, at(28, 2)),
      answer({ images: [COMMONS] }, at(28, 3)),
    ]);

    expect(picture()).toBe(PHOTO);
    expect(screen.queryByText(/Marie Martin/)).toBeNull();
  });

  it('writes the credit and licence of a found picture', () => {
    show([ask(MIRROR), answer({ images: [COMMONS] })]);

    expect(picture()).toBe('https://commons.test/arnolfini.jpg');
    expect(screen.getByText('Marie Martin · CC BY-SA 4.0')).toBeTruthy();
  });

  it.each([
    ['no author', { attribution: null }],
    ['no licence', { license: null }],
    ['neither', { attribution: null, license: null }],
  ])('shows no found picture with %s', (_case, credit) => {
    show([ask(MIRROR), answer({ images: [{ ...COMMONS, ...credit }] })]);

    expect(picture()).toBeUndefined();
    expect(headline()).toBe(MIRROR);
  });

  it.each([
    ['a public domain picture', { attribution: null, license: 'Public domain' }, 'Public domain'],
    [
      'an Unsplash picture',
      { source: 'unsplash' as const, attribution: 'Photo by Ana on Unsplash', license: null },
      'Photo by Ana on Unsplash',
    ],
  ])('shows %s', (_case, credit, written) => {
    show([ask(MIRROR), answer({ images: [{ ...COMMONS, ...credit }] })]);

    expect(picture()).toBe('https://commons.test/arnolfini.jpg');
    expect(screen.getByTestId('visit-poster-credit').props.children).toContain(written);
  });

  it.each([
    ['thanks', 'Merci'],
    ['a photo alone', 'Image envoyée'],
    ['81 characters', `${'a'.repeat(79)} ?`],
    ['an email address', 'Peux-tu écrire à marie.martin@example.com ?'],
    ['a phone number', 'Mon numéro est le 06 12 34 56 78, tu notes ?'],
    ['a foreign phone number', 'Call me on +44 20 7946 0958?'],
    ['an IBAN', 'Mon IBAN FR76 3000 6000 0112 3456 7890 189 ?'],
    ['a phone number in Arabic digits', 'هل رقمي ٠٦١٢٣٤٥٦٧٨؟'],
    ['a phone number in full-width digits', '私の番号は０９０－１２３４－５６７８ですか？'],
    ['a phone number joined by Japanese long marks', '電話は090ー1234ー5678ですか？'],
    ['a phone number in Persian digits', 'شماره من ۰۶۱۲۳۴۵۶۷۸؟'],
    ['a full-width email address', 'marie＠example.com に書けますか？'],
    ['a card number', 'Ma carte 4111-1111-1111-1111 ?'],
  ])('never writes %s, and shows the title large', (_case, text) => {
    show([ask(text, PHOTO), answer()]);

    expect(headline()).toBe('Les Époux Arnolfini');
    expect(screen.queryByText(text)).toBeNull();
    expect(screen.getByText('Jan van Eyck')).toBeTruthy();
  });

  it.each([
    ['80 characters', `${'a'.repeat(78)} ?`],
    ['two years', 'Que se passe-t-il entre 1434 et 1789 ?'],
    ['a range of years', 'Que représente la guerre de 1914-1918 ?'],
    ['a range of years in Arabic digits', 'ماذا عن حرب ١٩١٤-١٩١٨؟'],
    ['a range of years in Japanese', '1914ー1918年の戦争？'],
    ['three years', 'Peinte en 1503, 1506, 1519 ?'],
    ['Japanese', '鏡に何が映っていますか？'],
    ['Arabic', 'ماذا نرى في المرآة؟'],
  ])('writes a question of %s', (_case, text) => {
    show([ask(text, PHOTO), answer()]);

    expect(headline()).toBe(text);
  });

  it('writes a spoken question, before and after the conversation is reopened', () => {
    const spoken = { ...ask(MIRROR), hasFallbackText: true, voice: { audioUri: 'file:///v.m4a' } };
    show([spoken, answer()]);
    expect(headline()).toBe(MIRROR);

    screen.unmount();
    show([ask(MIRROR), answer()]);
    expect(headline()).toBe(MIRROR);
  });

  it('never cuts a credit: written whole, or no found picture', () => {
    show([ask(MIRROR), answer({ images: [COMMONS] })]);
    expect(screen.getByTestId('visit-poster-credit').props.numberOfLines).toBeUndefined();

    screen.unmount();
    show([ask(MIRROR), answer({ images: [{ ...COMMONS, attribution: 'M'.repeat(581) }] })]);
    expect(picture()).toBeUndefined();
    expect(headline()).toBe(MIRROR);
  });

  it('keeps the last photo the visitor took of the artwork', () => {
    show([
      ask('Qui est-ce ?', 'file:///floue.jpg'),
      answer(),
      ask(MIRROR, PHOTO, at(28, 2)),
      answer({}, at(28, 3)),
    ]);

    expect(picture()).toBe(PHOTO);
  });

  it('keeps the last question about the artwork, and its day', () => {
    show([
      ask('Qui est-ce ?', PHOTO, at(27)),
      answer({}, at(27, 1)),
      ask(MIRROR, undefined, at(28)),
      answer({}, at(28, 1)),
      ask('Merci', undefined, at(29)),
      answer({}, at(29, 1)),
    ]);

    expect(headline()).toBe(MIRROR);
    expect(picture()).toBe(PHOTO);
    expect(screen.getByText(/28 décembre 2026/)).toBeTruthy();
  });

  it('leaves aside a question that was never answered', () => {
    show([
      ask(MIRROR),
      { ...ask('Et le chien ?', undefined, at(28, 1)), sendFailed: true },
      answer({}, at(28, 2)),
    ]);

    expect(headline()).toBe(MIRROR);
  });

  it('drops the lines it knows nothing about, and never takes the conversation for a museum', () => {
    show([ask(MIRROR), answer({ detectedArtwork: { title: 'Statue de la Liberté' } })]);

    expect(screen.getByText('Statue de la Liberté')).toBeTruthy();
    expect(screen.getByText('28 décembre 2026')).toBeTruthy();
    expect(screen.queryByText(/Bordeaux/)).toBeNull();
  });

  it.each([
    ['en', 'December 28, 2026'],
    ['de', '28. Dezember 2026'],
    ['ja', '2026年12月28日'],
  ] as const)('writes the day in %s', (language, day) => {
    show([ask(MIRROR), answer()], language);

    expect(screen.getByText(new RegExp(day))).toBeTruthy();
  });

  it('falls back to a plain background when the photo cannot be read', () => {
    const onReady = jest.fn();
    speakAppLanguage('fr');
    const [poster] = buildVisitSummary([ask(MIRROR, PHOTO), answer()], null).posters;
    render(<VisitPoster poster={nonNull(poster)} width={360} onReady={onReady} />);
    expect(onReady).not.toHaveBeenCalled();

    fireEvent(screen.getByTestId('visit-poster-photo'), 'error');

    expect(picture()).toBeUndefined();
    expect(headline()).toBe(MIRROR);
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});

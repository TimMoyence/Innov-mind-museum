import '../../../helpers/test-utils';
import { Alert, Linking } from 'react-native';
import { openAnswerScreen, settle } from '../../../helpers/answer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

import { makeAssistantMessage, makeCitationSource } from '../../../helpers/factories';
import i18n from '@/shared/i18n/i18n';

const LANGUAGES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'zh'] as const;

const sourcesNamed = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    makeCitationSource({
      title: `Titre ${String(index + 1)}`,
      url: `https://site${String(index + 1)}.example/page`,
    }),
  );

const openWith = (sources: ReturnType<typeof sourcesNamed>) =>
  openAnswerScreen({
    messages: [
      makeAssistantMessage({}, { detectedArtwork: undefined, recommendations: [], sources }),
    ],
  });

const openList = async () => {
  fireEvent.press(screen.getByTestId('source-citation-marker'));
  await settle();
};

const touchedLinks = async (url: string) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await openWith([makeCitationSource({ title: 'Base Joconde', url })]);
  await openList();
  fireEvent.press(screen.getByText('Base Joconde'));
  await settle();
  return { alert, openURL };
};

describe('CHAT-REP-4 · un seul lien pour toutes les sources', () => {
  it('CHAT-REP-4 · cinq sources : un lien « 5 sources », puis cinq titres', async () => {
    await openWith(sourcesNamed(5));

    expect(screen.getByText('5 sources')).toBeTruthy();
    expect(screen.queryByText('[1]')).toBeNull();
    expect(screen.queryByText('Titre 1')).toBeNull();

    await openList();

    expect(screen.getAllByText(/^Titre \d$/)).toHaveLength(5);
  });

  it('CHAT-REP-4 · une source : « 1 source »', async () => {
    await openWith(sourcesNamed(1));

    expect(screen.getByText('1 source')).toBeTruthy();
  });

  it('CHAT-REP-4 · une adresse répétée compte une fois', async () => {
    const [first, second] = sourcesNamed(2);
    if (!first || !second) throw new Error('two sources expected');
    await openWith([first, second, { ...first, quote: 'Autre extrait.' }]);

    expect(screen.getByText('2 sources')).toBeTruthy();
  });

  it('CHAT-REP-4 · aucune source : aucun lien', async () => {
    await openWith([]);

    expect(screen.queryByTestId('source-citation-marker')).toBeNull();
    expect(screen.queryByText(/0 source/)).toBeNull();
  });

  it('CHAT-REP-4 · l’extrait s’affiche s’il existe', async () => {
    const [first, second] = sourcesNamed(2);
    if (!first || !second) throw new Error('two sources expected');
    await openWith([
      { ...first, quote: 'Achevé en 1822.' },
      { ...second, quote: '' },
    ]);
    await openList();

    expect(screen.getByText('Achevé en 1822.')).toBeTruthy();
    expect(screen.queryByText('Aucun extrait disponible pour cette source.')).toBeNull();
  });

  it('CHAT-REP-4 · toucher une source https demande confirmation en nommant le site', async () => {
    const { alert, openURL } = await touchedLinks('https://www.pop.culture.gouv.fr/joconde');

    expect(alert).toHaveBeenCalledWith(
      'Ouvrir le lien ?',
      expect.stringContaining('www.pop.culture.gouv.fr'),
      expect.any(Array),
    );
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each([
    ['en http', new URL('https://site.example/page').href.replace('https', 'http')],
    ['mailto', 'mailto:musee@site.example'],
    ['javascript', ['javascript', 'alert(1)'].join(':')],
  ])('CHAT-REP-4 · source %s : titre affiché, jamais ouverte', async (_case, url) => {
    const { alert, openURL } = await touchedLinks(url);

    expect(screen.getByText('Base Joconde')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(alert).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each(LANGUAGES)('CHAT-REP-4 · le nombre s’accorde en « %s »', (language) => {
    const t = i18n.getFixedT(language);
    const texts = [1, 2, 3, 11].map((count) => t('chat.sources.count', { count }));

    for (const text of texts) {
      expect(text).not.toContain('chat.sources');
      expect(text).not.toContain('{{');
    }
    if (language !== 'ja' && language !== 'zh') expect(texts[0]).not.toBe(texts[1]);
  });
});

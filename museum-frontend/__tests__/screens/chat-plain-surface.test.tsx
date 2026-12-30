import '../helpers/test-utils';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';

import { openComposerScreen, press, wait } from '../helpers/composer-screen.setup';
import { makeApiMessage } from '../helpers/factories';
import { fireEvent, screen } from '../helpers/render-chat-screen';
import { GlassCard } from '@/shared/ui/GlassCard';

const PHOTO = 'Image jointe au message';
const MAESTRO = join(__dirname, '..', '..', '.maestro');
const HERO_FLOW = 'modal-chat-artwork-hero.yaml';

const useRealScreenBackground = () => {
  for (const path of ['liquidTheme', 'LiquidScreen']) {
    Object.assign(
      jest.requireMock<object>(`@/shared/ui/${path}`),
      jest.requireActual<object>(`@/shared/ui/${path}`),
    );
  }
};

type Element = ReturnType<typeof screen.getByTestId>;

const ancestorsOf = (element: Element): Element[] =>
  element.parent ? [element.parent, ...ancestorsOf(element.parent)] : [];

const talk = [
  makeApiMessage({ id: 'q', role: 'user', text: 'Quel âge a ce pont ?' }),
  makeApiMessage({ id: 'a', role: 'assistant', text: 'Il date de 1822.' }),
];

const photoTalk = [
  makeApiMessage({
    id: 'q',
    role: 'user',
    text: 'Et ce tableau ?',
    createdAt: '2026-12-30T10:00:00.000Z',
    image: { url: 'https://example.test/visite.jpg', expiresAt: '2099-01-01T00:00:00.000Z' },
  }),
  makeApiMessage({
    id: 'a',
    role: 'assistant',
    text: 'C’est La Joconde.',
    createdAt: '2026-12-30T10:00:05.000Z',
    metadata: {
      detectedArtwork: { artworkId: 'joconde', title: 'La Joconde', museum: 'Louvre' },
    },
  }),
];

describe('CHAT-ECR-1 · fond uni, sans cadre', () => {
  beforeAll(useRealScreenBackground);

  it('CHAT-ECR-1 · ni illustration, ni dégradé, ni cadre', async () => {
    await openComposerScreen({ messages: talk });
    const around = ancestorsOf(screen.getByTestId('message-list'));

    expect(screen.UNSAFE_queryAllByType(LinearGradient)).toHaveLength(0);
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    expect(around.filter(({ type }) => type === GlassCard)).toHaveLength(0);
    expect(
      around
        .map(({ props }) => StyleSheet.flatten(props.style)?.backgroundColor)
        .find((color) => color !== undefined),
    ).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('CHAT-ECR-1 · un glissement parti d’entre deux messages n’est retenu par aucun bouton', async () => {
    await openComposerScreen({ messages: talk });
    const around = ancestorsOf(screen.getByTestId('message-list'));

    expect(around.filter(({ props }) => props.onPress ?? props.onClick)).toHaveLength(0);
  });

  it('CHAT-ECR-1 · la photo est montrée une fois, et s’ouvre en plein écran', async () => {
    await openComposerScreen({ messages: photoTalk });

    expect(screen.getAllByLabelText(PHOTO)).toHaveLength(1);
    expect(screen.queryByTestId('artwork-hero-card')).toBeNull();

    fireEvent.press(screen.getByLabelText(PHOTO));
    await wait(0);
    expect(screen.getByTestId('image-fullscreen-photo').props.source).toEqual({
      uri: 'https://example.test/visite.jpg',
      cacheKey: 'q',
    });

    await press('image-fullscreen-modal-close');
    expect(screen.queryByTestId('image-fullscreen-photo')).toBeNull();
  });

  it('CHAT-ECR-1 · l’œuvre reconnue garde sa fiche, une fois, qui ouvre le détail', async () => {
    await openComposerScreen({ messages: photoTalk });

    fireEvent.press(screen.getByText('La Joconde'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/museum-detail',
      params: { name: 'Louvre', artworkId: 'joconde' },
    });
  });

  it('CHAT-ECR-1 · le parcours du bandeau disparaît avec lui', () => {
    expect(readFileSync(join(MAESTRO, 'shards.json'), 'utf8')).not.toContain(HERO_FLOW);
    expect(existsSync(join(MAESTRO, HERO_FLOW))).toBe(false);
  });
});

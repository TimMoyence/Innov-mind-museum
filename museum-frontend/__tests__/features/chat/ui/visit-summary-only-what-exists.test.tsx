import '../../../helpers/test-utils';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  makeAssistantMessage,
  makeChatUiMessage,
  makeEnrichedImage,
} from '../../../helpers/factories';
import { speakAppLanguage } from '../../../helpers/real-i18n';
import {
  buildVisitSummary,
  type ChatUiMessage,
  type ChatUiMessageMetadata,
} from '@/features/chat/application/chatSessionLogic.pure';
import { VisitSummarySheetContent } from '@/features/chat/ui/VisitSummarySheetContent';

const at = (seconds: number): string =>
  new Date(Date.UTC(2026, 3, 27, 14, 0, seconds)).toISOString();

const question = (seconds: number, photo?: string): ChatUiMessage =>
  makeChatUiMessage({
    createdAt: at(seconds),
    image: photo ? { url: photo, expiresAt: '' } : null,
  });

const answer = (seconds: number, metadata: ChatUiMessageMetadata = {}): ChatUiMessage =>
  makeAssistantMessage({ createdAt: at(seconds), metadata });

const joconde = { title: 'La Joconde', artist: 'Léonard de Vinci' };

const ICON_NAME = /^[a-z]+(-[a-z]+)*$/;
const open = (
  messages: ChatUiMessage[],
  language: Parameters<typeof speakAppLanguage>[0] = 'fr',
) => {
  speakAppLanguage(language);
  render(
    <VisitSummarySheetContent
      summary={buildVisitSummary(messages, 'Bordeaux')}
      close={jest.fn()}
    />,
  );
};
const texts = (): string[] =>
  screen
    .UNSAFE_getAllByType(Text)
    .map((node) => [node.props.children].flat().join(''))
    .filter((text) => !ICON_NAME.test(text));

const thumbnail = () => screen.queryByLabelText('La Joconde');

describe('CHAT-PAN-2', () => {
  it('CHAT-PAN-2 · un résumé sans vide ni code interne', () => {
    open([question(0), answer(20)]);
    expect(texts()).toEqual(['Bordeaux', '2 messages']);
  });

  it('CHAT-PAN-2 · un seul message, au singulier', () => {
    open([question(0)]);
    expect(texts()).toEqual(['Bordeaux', '1 message']);
  });

  it('CHAT-PAN-2 · la durée arrondie à la minute', () => {
    open([question(0), answer(45)]);
    expect(texts()).toEqual(['Bordeaux', '1 min', '2 messages']);
  });

  it.each([
    ['fr', 'Débutant'],
    ['de', 'Einsteiger'],
    ['ar', 'مبتدئ'],
  ] as const)('CHAT-PAN-2 · le niveau se lit en %s', (language, level) => {
    open([question(0), answer(20, { expertiseSignal: 'beginner' })], language);
    expect(screen.getByText(level)).toBeTruthy();
    expect(screen.queryByText(/beginner/)).toBeNull();
  });

  it.each([
    [2, 'رسالتان'],
    [3, '3 رسائل'],
    [11, '11 رسالة'],
  ])('CHAT-PAN-2 · %i messages accordés en arabe', (count, label) => {
    open(
      Array.from({ length: count }, () => question(0)),
      'ar',
    );
    expect(screen.getByText(label)).toBeTruthy();
  });

  it('CHAT-PAN-2 · la vignette est l’image de la réponse', () => {
    open([
      question(0, 'file:///photo.jpg'),
      answer(20, { detectedArtwork: joconde, images: [makeEnrichedImage()] }),
    ]);
    expect(thumbnail()?.props.source).toEqual([
      expect.objectContaining({ uri: 'https://example.com/thumb.jpg' }),
    ]);
  });

  it('CHAT-PAN-2 · sinon la photo à laquelle la réponse répond', () => {
    open([
      question(0, 'file:///autre.jpg'),
      answer(10),
      question(20, 'file:///photo.jpg'),
      answer(30, { detectedArtwork: joconde }),
    ]);
    expect(thumbnail()?.props.source).toEqual([
      expect.objectContaining({ uri: 'file:///photo.jpg' }),
    ]);
  });

  it('CHAT-PAN-2 · sinon rien, ni cadre vide', () => {
    open([
      question(0, 'file:///autre.jpg'),
      answer(10),
      question(20),
      answer(30, { detectedArtwork: joconde }),
    ]);
    expect(screen.getByText('La Joconde')).toBeTruthy();
    expect(thumbnail()).toBeNull();
    expect(screen.queryByText('image-outline')).toBeNull();
  });

  it('CHAT-PAN-2 · œuvre citée, puis photographiée deux fois : la première photo', () => {
    open([
      question(0),
      answer(10, { detectedArtwork: { title: 'La Joconde' } }),
      question(20, 'file:///photo.jpg'),
      answer(30, { detectedArtwork: joconde }),
      question(40, 'file:///suivante.jpg'),
      answer(50, { detectedArtwork: { ...joconde, artist: 'Un autre' } }),
    ]);
    expect(thumbnail()?.props.source).toEqual([
      expect.objectContaining({ uri: 'file:///photo.jpg' }),
    ]);
    expect(screen.getAllByText('La Joconde')).toHaveLength(1);
    expect(screen.getByText('Léonard de Vinci')).toBeTruthy();
  });

  it('CHAT-PAN-2 · une image introuvable ne laisse pas de cadre vide', () => {
    open([question(0, 'file:///photo.jpg'), answer(20, { detectedArtwork: joconde })]);
    const image = thumbnail();
    expect(image).not.toBeNull();
    if (image) fireEvent(image, 'error', { nativeEvent: { error: 'unreachable' } });
    expect(thumbnail()).toBeNull();
    expect(screen.getByText('La Joconde')).toBeTruthy();
  });
});

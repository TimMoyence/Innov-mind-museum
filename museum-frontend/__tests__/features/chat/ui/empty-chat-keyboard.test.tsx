import '../../../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { captureKeyboard } from '../../../helpers/keyboard';

import { ChatMessageList } from '@/features/chat/ui/ChatMessageList';

jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: { setMessageFeedback: jest.fn() },
}));

jest.mock('@/features/chat/application/useTextToSpeech', () => ({
  useTextToSpeech: () => ({
    isPlaying: false,
    isLoading: false,
    activeMessageId: null,
    togglePlayback: jest.fn(),
    stopPlayback: jest.fn(),
  }),
}));

const listProps = {
  messages: [],
  isSending: false,
  isStreaming: false,
  locale: 'fr',
  onRecommendationPress: jest.fn(),
  onCamera: jest.fn(),
  onImageError: jest.fn(),
  onReport: jest.fn(),
};

describe('M12 · l’accueil vide reste utilisable clavier ouvert', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('M12 · clavier ouvert, l’accueil garde « Ouvrir la caméra » et retire le grand pictogramme et le texte', async () => {
    const emitKeyboard = captureKeyboard();
    render(<ChatMessageList {...listProps} />);
    expect(screen.getByText('empty.chat.description')).toBeTruthy();

    await emitKeyboard('keyboardWillShow');
    await emitKeyboard('keyboardDidShow');

    expect(screen.getByText('empty.chat.actionLabel')).toBeTruthy();
    expect(screen.queryByText('empty.chat.description')).toBeNull();
    expect(screen.queryByText('chatbubble-ellipses-outline')).toBeNull();
  });

  it('M12 · le titre de l’accueil suit la couleur de texte du thème', () => {
    render(<ChatMessageList {...listProps} />);

    const title = StyleSheet.flatten(screen.getByText('empty.chat.title').props.style);

    expect(title.color).toBe('#0F172A');
  });
});

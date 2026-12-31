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

  it('M12 · clavier ouvert, l’accueil garde « Photographier » et retire les suggestions et la mention', async () => {
    const emitKeyboard = captureKeyboard();
    render(<ChatMessageList {...listProps} />);
    expect(screen.getByText('empty.chat.ask_artwork')).toBeTruthy();
    expect(screen.getByText('ai_disclosure.chat_footer')).toBeTruthy();

    await emitKeyboard('keyboardWillShow');
    await emitKeyboard('keyboardDidShow');

    expect(screen.getByText('empty.chat.actionLabel')).toBeTruthy();
    expect(screen.queryByText('empty.chat.ask_artwork')).toBeNull();
    expect(screen.queryByText('ai_disclosure.chat_footer')).toBeNull();
  });

  it('M12 · le titre de l’accueil suit la couleur de texte du thème', () => {
    render(<ChatMessageList {...listProps} />);

    const title = StyleSheet.flatten(screen.getByText('empty.chat.title').props.style);

    expect(title.color).toBe('#0F172A');
  });
});

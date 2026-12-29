import '../helpers/test-utils';
import { render, screen, fireEvent } from '@testing-library/react-native';

import { makeChatUiMessage, makeAssistantMessage } from '../helpers/factories';

jest.mock('@/features/chat/ui/MarkdownBubble', () => {
  const { Text } = require('react-native');
  return {
    MarkdownBubble: ({ text }: { text: string }) => <Text testID="markdown-bubble">{text}</Text>,
  };
});

jest.mock('@/features/chat/ui/ArtworkCard', () => {
  const { Text } = require('react-native');
  return {
    ArtworkCard: ({ title }: { title: string }) => <Text testID="artwork-card">{title}</Text>,
  };
});

jest.mock('@/features/chat/ui/ImageFullscreenModal', () => {
  const { View } = require('react-native');
  return {
    ImageFullscreenModal: () => <View testID="image-fullscreen-modal" />,
  };
});

import { ChatMessageBubble } from '@/features/chat/ui/ChatMessageBubble';

describe('ChatMessageBubble', () => {
  const onImageError = jest.fn();

  const defaultProps = {
    locale: 'en-US',
    onImageError,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders user message text', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'What is this painting?' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByText('What is this painting?')).toBeTruthy();
  });

  it('renders user message with correct a11y label', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'Hello' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByLabelText('a11y.chat.user_message')).toBeTruthy();
  });

  it('renders assistant message with markdown', () => {
    const message = makeAssistantMessage({ text: 'This is the **Mona Lisa**.' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByTestId('markdown-bubble')).toBeTruthy();
    expect(screen.getByText('This is the **Mona Lisa**.')).toBeTruthy();
  });

  it('exposes the real assistant response text to the a11y tree (R8 / I-CMP3(5))', () => {
    const message = makeAssistantMessage({ text: 'Hello visitor' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByText('Hello visitor')).toBeTruthy();
    expect(screen.queryByLabelText('a11y.chat.assistant_message')).toBeNull();
  });

  it('displays timestamp for non-streaming messages', () => {
    const message = makeChatUiMessage({
      role: 'user',
      text: 'Hi',
      createdAt: '2026-01-15T14:30:00Z',
    });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    const timeText = screen.getByText(/\d{2}:\d{2}/);
    expect(timeText).toBeTruthy();
  });

  it('renders image when message has an image URL', () => {
    const message = makeChatUiMessage({
      role: 'user',
      text: 'Look at this',
      image: { url: 'https://example.com/photo.jpg', expiresAt: '2099-01-01T00:00:00Z' },
    });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByText('Look at this')).toBeTruthy();
  });

  it('shows failed state with retry button', () => {
    const onRetry = jest.fn();
    const message = makeChatUiMessage({
      role: 'user',
      text: 'Failed message',
      sendFailed: true,
    });
    render(<ChatMessageBubble {...defaultProps} message={message} onRetry={onRetry} />);
    expect(screen.getByText('chat.sendFailed')).toBeTruthy();
    expect(screen.getByLabelText('common.retry')).toBeTruthy();
  });

  it('fires onRetry when retry button is pressed', () => {
    const onRetry = jest.fn();
    const message = makeChatUiMessage({
      role: 'user',
      text: 'Failed message',
      sendFailed: true,
    });
    render(<ChatMessageBubble {...defaultProps} message={message} onRetry={onRetry} />);
    fireEvent.press(screen.getByLabelText('common.retry'));
    expect(onRetry).toHaveBeenCalledWith(message);
  });

  it('does not show retry when sendFailed is false', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'Good message', sendFailed: false });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.queryByText('chat.sendFailed')).toBeNull();
  });

  it('renders ArtworkCard when assistant message has detected artwork', () => {
    const message = makeAssistantMessage(
      { text: 'Detected artwork' },
      {
        detectedArtwork: {
          title: 'The Starry Night',
          artist: 'Van Gogh',
          museum: 'MoMA',
          room: 'Gallery 5',
          confidence: 0.95,
        },
      },
    );
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByTestId('artwork-card')).toBeTruthy();
    expect(screen.getByText('The Starry Night')).toBeTruthy();
  });

  it('does not render ArtworkCard for user messages', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'No artwork here' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.queryByTestId('artwork-card')).toBeNull();
  });

  it('renders listen button when onToggleSpeech is provided', () => {
    const onToggleTts = jest.fn().mockResolvedValue(undefined);
    const message = makeAssistantMessage({ text: 'Listen to this' });
    render(<ChatMessageBubble {...defaultProps} message={message} onToggleSpeech={onToggleTts} />);
    expect(screen.getByLabelText('chat.listen')).toBeTruthy();
  });

  it('shows listening label while the answer is playing', () => {
    const onToggleTts = jest.fn().mockResolvedValue(undefined);
    const message = makeAssistantMessage({ text: 'Playing now' });
    render(
      <ChatMessageBubble
        {...defaultProps}
        message={message}
        onToggleSpeech={onToggleTts}
        speech="playing"
      />,
    );
    expect(screen.getByLabelText('chat.listening')).toBeTruthy();
  });
});

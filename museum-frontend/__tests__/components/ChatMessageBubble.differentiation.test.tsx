import '../helpers/test-utils';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle, type StyleProp } from 'react-native';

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
  return { ImageFullscreenModal: () => <View testID="image-fullscreen-modal" /> };
});

import { ChatMessageBubble } from '@/features/chat/ui/ChatMessageBubble';

function flattenStyle(style: StyleProp<ViewStyle> | undefined): ViewStyle {
  return StyleSheet.flatten(style) ?? {};
}

function isOpaqueColor(color: string | undefined): boolean {
  if (typeof color !== 'string') return false;
  if (color.startsWith('#')) return true;
  const rgbaOpaque = /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*1(?:\.0+)?\s*\)$/;
  if (rgbaOpaque.test(color)) return true;
  if (/^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/.test(color)) return true;
  return false;
}

describe('ChatMessageBubble — A3 texture differentiation', () => {
  const onImageError = jest.fn();
  const defaultProps = { locale: 'en-US', onImageError };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders a container testID="chat-bubble-user" for user messages', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'Hello' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByTestId('chat-bubble-user')).toBeTruthy();
  });

  it('user bubble container is NOT a BlurView (no intensity prop)', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'Hello' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    const container = screen.getByTestId('chat-bubble-user');
    expect(container.props.intensity).toBeUndefined();
    expect(container.props.tint).toBeUndefined();
  });

  it('user bubble backgroundColor is opaque (alpha === 1) — mat solide', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'Hello' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    const flat = flattenStyle(screen.getByTestId('chat-bubble-user').props.style);
    expect(isOpaqueColor(flat.backgroundColor as string | undefined)).toBe(true);
  });

  it('user bubble preserves alignSelf flex-end + bubble radius/padding', () => {
    const message = makeChatUiMessage({ role: 'user', text: 'Hello' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    const flat = flattenStyle(screen.getByTestId('chat-bubble-user').props.style);
    expect(flat.alignSelf).toBe('flex-end');
    expect(typeof flat.borderRadius).toBe('number');
    expect(typeof flat.padding).toBe('number');
  });

  it('renders a container testID="chat-bubble-assistant" for assistant messages', () => {
    const message = makeAssistantMessage({ text: 'Hello visitor' });
    render(<ChatMessageBubble {...defaultProps} message={message} />);
    expect(screen.getByTestId('chat-bubble-assistant')).toBeTruthy();
  });
});

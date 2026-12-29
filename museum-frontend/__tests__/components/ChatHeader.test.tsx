import { I18nManager, Pressable } from 'react-native';

import '../helpers/test-utils';
import { render, screen, fireEvent } from '@testing-library/react-native';

import { ChatHeader } from '@/features/chat/ui/ChatHeader';

describe('ChatHeader', () => {
  const baseProps = {
    sessionTitle: 'Art Session',
    isClosing: false,
    onClose: jest.fn(),
    onOpenMenu: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders session title', () => {
    render(<ChatHeader {...baseProps} />);
    expect(screen.getByText('Art Session')).toBeTruthy();
  });

  it('passes a press on the title to the area around the header', () => {
    const onPressAround = jest.fn();
    render(
      <Pressable onPress={onPressAround} accessible={false}>
        <ChatHeader {...baseProps} />
      </Pressable>,
    );
    fireEvent.press(screen.getByTestId('chat-header-title'));
    expect(onPressAround).toHaveBeenCalledTimes(1);
    expect(baseProps.onClose).not.toHaveBeenCalled();
  });

  it('renders fallback title when sessionTitle is null', () => {
    render(<ChatHeader {...baseProps} sessionTitle={null} />);
    expect(screen.getByText('chat.fallback_title')).toBeTruthy();
  });

  it('fires onClose when close button is pressed', () => {
    render(<ChatHeader {...baseProps} />);
    const closeButton = screen.getByLabelText('a11y.chat.close');
    fireEvent.press(closeButton);
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores a second press while closing', () => {
    render(<ChatHeader {...baseProps} isClosing />);
    const back = screen.getByLabelText('a11y.chat.close');
    expect(back).toBeDisabled();
    fireEvent.press(back);
    expect(baseProps.onClose).not.toHaveBeenCalled();
  });

  it('opens the menu', () => {
    render(<ChatHeader {...baseProps} />);
    fireEvent.press(screen.getByLabelText('chat.menu.open'));
    expect(baseProps.onOpenMenu).toHaveBeenCalledTimes(1);
  });

  it('points the back arrow to the right in a right-to-left language', () => {
    render(<ChatHeader {...baseProps} />);
    expect(screen.getByText('chevron-back')).toBeTruthy();
    const direction = jest.replaceProperty(I18nManager, 'isRTL', true);
    screen.unmount();
    render(<ChatHeader {...baseProps} />);
    expect(screen.getByText('chevron-forward')).toBeTruthy();
    direction.restore();
  });
});

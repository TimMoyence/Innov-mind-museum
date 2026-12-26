import { Pressable } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import '../../helpers/test-utils';
import { ChatHeader } from '@/features/chat/ui/ChatHeader';
import { ChatInput } from '@/features/chat/ui/ChatInput';

import type { ReactElement } from 'react';

const pressInsideArea = (button: ReactElement, label: string) => {
  const onAreaPress = jest.fn();
  render(<Pressable onPress={onAreaPress}>{button}</Pressable>);
  const target = screen.getByLabelText(label);
  fireEvent.press(target);
  expect(target).toBeDisabled();
  return onAreaPress.mock.calls.length;
};

describe('CHAT-CLAVIER-2', () => {
  it('CHAT-CLAVIER-2 · un bouton occupé ne fait rien et ne ferme pas le clavier', () => {
    const onSend = jest.fn();
    const onClose = jest.fn();
    const input = { value: 'Suite', onChangeText: jest.fn(), onSend };

    expect({
      sendWhileSending: pressInsideArea(<ChatInput {...input} isSending />, 'a11y.chat.send'),
      sendWhileDisabled: pressInsideArea(
        <ChatInput {...input} isSending={false} disabled />,
        'a11y.chat.send',
      ),
      closeWhileClosing: pressInsideArea(
        <ChatHeader sessionTitle="Monet" isClosing onClose={onClose} />,
        'a11y.chat.close',
      ),
    }).toEqual({ sendWhileSending: 0, sendWhileDisabled: 0, closeWhileClosing: 0 });
    expect(onSend).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

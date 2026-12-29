import { Pressable } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import '../../helpers/test-utils';
import { ChatHeader } from '@/features/chat/ui/ChatHeader';
import { Composer } from '@/features/chat/ui/Composer';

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
    const bar = {
      text: 'Suite',
      onChangeText: jest.fn(),
      onSend,
      onSpeak: jest.fn(),
      onOpenAttachments: jest.fn(),
    };

    expect({
      sendWhileSending: pressInsideArea(<Composer {...bar} isSending />, 'a11y.chat.send'),
      sendWhileDisabled: pressInsideArea(
        <Composer {...bar} isSending={false} disabled />,
        'a11y.chat.send',
      ),
      closeWhileClosing: pressInsideArea(
        <ChatHeader sessionTitle="Monet" isClosing onClose={onClose} onOpenMenu={jest.fn()} />,
        'a11y.chat.close',
      ),
    }).toEqual({ sendWhileSending: 0, sendWhileDisabled: 0, closeWhileClosing: 0 });
    expect(onSend).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

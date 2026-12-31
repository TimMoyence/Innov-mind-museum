import { Keyboard } from 'react-native';

import '../helpers/test-utils';
import { mockUseChatSession, defaultChatSession } from '../helpers/chat-screen.setup';
import { fireEvent, render, screen } from '../helpers/render-chat-screen';

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';

jest.mock('@/features/chat/ui/bottom-sheet-router/BottomSheetRouter', () => ({
  BottomSheetRouter: () => null,
}));

const keyboardDismissalsAfterPressing = (testID: string): number => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
  render(<ChatSessionScreen />);
  fireEvent.press(screen.getByTestId(testID));
  const calls = dismiss.mock.calls.length;
  dismiss.mockRestore();
  return calls;
};

describe('CHAT-CLAVIER-1', () => {
  it('CHAT-CLAVIER-1 · un appui autour de la saisie ou sur l’en-tête ferme le clavier', () => {
    mockUseChatSession.mockReturnValue(defaultChatSession());

    expect({
      aroundInput: keyboardDismissalsAfterPressing('chat-input'),
      header: keyboardDismissalsAfterPressing('chat-header'),
      messageList: keyboardDismissalsAfterPressing('chat-message-list'),
      attachButton: keyboardDismissalsAfterPressing('composer-attach-button'),
    }).toEqual({ aroundInput: 1, header: 1, messageList: 0, attachButton: 0 });
  });
});

import '../helpers/test-utils';
import { mockUseChatSession, defaultChatSession } from '../helpers/chat-screen.setup';
import { render, screen } from '../helpers/render-chat-screen';

import ChatSessionScreen from '@/app/(stack)/chat/[sessionId]';

type ClaimTouch = (() => boolean) | undefined;

const touchClaimsAround = (testID: string): boolean[] => {
  const claims: boolean[] = [];
  let node = screen.getByTestId(testID).parent;
  while (node) {
    const claim = node.props.onStartShouldSetResponder as ClaimTouch;
    if (typeof node.type === 'string' && claim) claims.push(claim());
    node = node.parent;
  }
  return claims;
};

describe('CHAT-DEFILEMENT-1', () => {
  it('CHAT-DEFILEMENT-1 · un glissement parti d’entre deux bulles fait défiler la conversation', () => {
    mockUseChatSession.mockReturnValue({
      ...defaultChatSession(),
      messages: [{ id: 'msg-1', role: 'user', text: 'Hello', metadata: {} }],
    });

    render(<ChatSessionScreen />);

    expect(screen.getByTestId('chat-message-list')).toBeTruthy();
    expect(touchClaimsAround('chat-message-list')).not.toContain(true);
  });
});

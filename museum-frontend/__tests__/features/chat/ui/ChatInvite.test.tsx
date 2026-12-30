import '../../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ChatInvite } from '@/features/chat/ui/ChatInvite';

const invite = { hasLocation: true, isAskDisabled: false, onCamera: jest.fn(), onAsk: jest.fn() };
const asked = () => screen.getAllByText(/^empty\.chat\.ask_/).map(({ props }) => props.children);

describe('ChatInvite', () => {
  it('keeps the second question in place when the location arrives', () => {
    const { rerender } = render(<ChatInvite {...invite} hasLocation={false} />);
    expect(asked()).toEqual(['empty.chat.ask_how_to_look', 'empty.chat.ask_artwork']);
    rerender(<ChatInvite {...invite} />);
    expect(asked()).toEqual(['empty.chat.ask_nearby', 'empty.chat.ask_artwork']);
  });

  it('asks nothing while disabled', () => {
    render(<ChatInvite {...invite} isAskDisabled />);
    fireEvent.press(screen.getByText('empty.chat.ask_artwork'));
    expect(invite.onAsk).not.toHaveBeenCalled();
  });
});

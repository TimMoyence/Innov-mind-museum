import '../../../helpers/test-utils';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { makeEnrichedImage } from '../../../helpers/factories';
import { AnswerImage } from '@/features/chat/ui/AnswerImage';
import { AnswerText } from '@/features/chat/ui/AnswerText';

describe('AnswerImage', () => {
  it('opens on press and disappears when the photo cannot be loaded', () => {
    const onPress = jest.fn();
    render(<AnswerImage image={makeEnrichedImage({ caption: 'Le pont' })} onPress={onPress} />);

    fireEvent.press(screen.getByRole('imagebutton', { name: 'Le pont' }));
    expect(onPress).toHaveBeenCalledTimes(1);

    fireEvent(screen.getByTestId('answer-image'), 'error', { nativeEvent: {} });
    expect(screen.queryByRole('imagebutton')).toBeNull();
  });
});

describe('AnswerText', () => {
  const answer = (isArriving: boolean, onRevealed: (id: string) => void) => (
    <AnswerText
      messageId="a"
      text="1822."
      isArriving={isArriving}
      isReadAloud={false}
      onRevealed={onRevealed}
    />
  );

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('says which answer has been revealed', () => {
    const onRevealed = jest.fn();
    render(answer(true, onRevealed));
    expect(onRevealed).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(2_000);
    });
    expect(onRevealed).toHaveBeenCalledWith('a');
  });

  it('counts as revealed when it leaves the screen halfway', () => {
    const onRevealed = jest.fn();
    render(answer(true, onRevealed)).unmount();
    expect(onRevealed).toHaveBeenCalledWith('a');
  });

  it('reveals nothing when the answer was already there', () => {
    const onRevealed = jest.fn();
    render(answer(false, onRevealed));
    act(() => {
      jest.advanceTimersByTime(2_000);
    });
    expect(onRevealed).not.toHaveBeenCalled();
  });
});

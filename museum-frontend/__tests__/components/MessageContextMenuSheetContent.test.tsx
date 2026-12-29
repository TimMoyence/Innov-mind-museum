import '../helpers/test-utils';
import { render, screen, fireEvent } from '@testing-library/react-native';

import { MessageContextMenuSheetContent } from '@/features/chat/ui/MessageContextMenuSheetContent';

describe('MessageContextMenuSheetContent', () => {
  const onFeedback = jest.fn();
  const onReport = jest.fn();
  const close = jest.fn();

  const renderMenu = (feedback: 'positive' | 'negative' | null = null) =>
    render(
      <MessageContextMenuSheetContent
        feedback={feedback}
        onFeedback={onFeedback}
        onReport={onReport}
        close={close}
      />,
    );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ['messageMenu.like', 'positive'],
    ['messageMenu.dislike', 'negative'],
  ])('%s sends %s feedback then closes', (label, value) => {
    renderMenu();
    fireEvent.press(screen.getByLabelText(label));
    expect(onFeedback).toHaveBeenCalledWith(value);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('checks only the feedback already given', () => {
    renderMenu('negative');
    expect(screen.getByLabelText('messageMenu.dislike')).toBeChecked();
    expect(screen.getByLabelText('messageMenu.like')).not.toBeChecked();
  });

  it('reports then closes', () => {
    renderMenu();
    fireEvent.press(screen.getByLabelText('messageMenu.report'));
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('calls close when cancel button is pressed', () => {
    renderMenu();
    fireEvent.press(screen.getByLabelText('a11y.contextMenu.cancel'));
    expect(close).toHaveBeenCalled();
    expect(onFeedback).not.toHaveBeenCalled();
    expect(onReport).not.toHaveBeenCalled();
  });
});

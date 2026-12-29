import '../../../helpers/test-utils';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ChatMenuSheetContent } from '@/features/chat/ui/ChatMenuSheetContent';
import { SheetChoice, SheetMenu } from '@/features/chat/ui/SheetMenu';

const mockSetting = { enabled: false, isLoading: false, toggle: jest.fn() };
jest.mock('@/features/settings/application/useAudioDescriptionMode', () => ({
  useAudioDescriptionMode: () => mockSetting,
}));

beforeEach(() => {
  Object.assign(mockSetting, { enabled: false, isLoading: false });
  mockSetting.toggle.mockReset().mockResolvedValue(null);
});

describe('SheetMenu', () => {
  it('shows its choices and closes on cancel', () => {
    const close = jest.fn();
    const onPress = jest.fn();
    render(
      <SheetMenu close={close}>
        <SheetChoice icon="flag-outline" label="Signaler" onPress={onPress} />
      </SheetMenu>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Signaler' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('a11y.contextMenu.cancel'));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('marks the checked choice and ignores a disabled one', () => {
    const onPress = jest.fn();
    render(
      <SheetMenu close={jest.fn()}>
        <SheetChoice icon="flag" label="Lire" role="switch" isChecked onPress={onPress} />
        <SheetChoice icon="flag" label="Plus tard" isDisabled onPress={onPress} />
      </SheetMenu>,
    );
    expect(screen.getByLabelText('Lire')).toBeChecked();
    expect(screen.getAllByText('checkmark')).toHaveLength(1);
    fireEvent.press(screen.getByLabelText('Plus tard'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('ChatMenuSheetContent', () => {
  const open = () => {
    const close = jest.fn();
    render(<ChatMenuSheetContent onAboutAi={jest.fn()} close={close} />);
    return close;
  };

  it('changes the setting and stays open', async () => {
    const close = open();
    await act(async () => {
      fireEvent.press(screen.getByRole('switch'));
      await Promise.resolve();
    });
    expect(mockSetting.toggle).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('waits until the setting has been read', () => {
    mockSetting.isLoading = true;
    open();
    fireEvent.press(screen.getByRole('switch'));
    expect(mockSetting.toggle).not.toHaveBeenCalled();
  });
});

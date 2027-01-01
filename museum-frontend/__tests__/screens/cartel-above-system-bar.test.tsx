import '../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

jest.mock('expo-camera', () => ({
  CameraView: () => null,
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  useCameraPermissions: () => [{ status: 'granted', granted: true }, jest.fn()],
}));

import { CartelScannerSheetContent } from '@/features/chat/ui/CartelScannerSheetContent';

describe('APP-5 · the advice of the label reader stays above the system bar', () => {
  it.each([
    ['an iPhone', 34, 66],
    ['an Android phone with three buttons', 48, 80],
    ['a phone with a button', 0, 32],
  ])('can be read on %s', (_name, bottom, expected) => {
    jest.requireMock<Record<string, unknown>>('react-native-safe-area-context').useSafeAreaInsets =
      () => ({ top: 0, bottom, left: 0, right: 0 });
    render(<CartelScannerSheetContent onScanned={jest.fn()} close={jest.fn()} />);

    const frame = screen.getByText('chat.cartelScanner.instructions').parent?.parent;
    expect(StyleSheet.flatten(frame?.props.style)).toMatchObject({ bottom: expected });
  });
});

import '@/__tests__/helpers/test-utils';
import { Platform } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { makeQuotaReason } from '../../helpers/factories';
import { captureKeyboard } from '../../helpers/keyboard';
import { quotaBackdrop, quotaBackdropStyle } from '../../helpers/quota-backdrop';

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

const SCREEN_HEIGHT = 800;
const KEYBOARD_TOP = 500;
const KEYBOARD_HEIGHT = 300;

const openKeyboardIn = async (windowHeight: number) => {
  const emitKeyboard = captureKeyboard();
  render(<QuotaUpsellModal visible reason={makeQuotaReason()} onClose={jest.fn()} />);
  fireEvent(quotaBackdrop(), 'layout', {
    persist: jest.fn(),
    nativeEvent: { layout: { x: 0, y: 0, width: 360, height: windowHeight } },
  });
  await emitKeyboard('keyboardDidShow', KEYBOARD_TOP, KEYBOARD_HEIGHT);
  return emitKeyboard;
};

const expectReserved = async (reserved: number) => {
  await waitFor(() => {
    expect(quotaBackdropStyle().flex).toBe(1);
    expect(quotaBackdropStyle().height).toBeUndefined();
    expect(quotaBackdropStyle().paddingBottom).toBe(reserved);
  });
};

describe('PAYWALL-ANDROID-1', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('PAYWALL-ANDROID-1 · la fenêtre réserve la place du clavier, puis la rend', async () => {
    const emitKeyboard = await openKeyboardIn(SCREEN_HEIGHT);
    await expectReserved(KEYBOARD_HEIGHT);

    await emitKeyboard('keyboardDidHide', SCREEN_HEIGHT, 0);
    await expectReserved(0);
  });

  it('PAYWALL-ANDROID-1 · une fenêtre déjà réduite par le système ne l’est pas deux fois', async () => {
    await openKeyboardIn(KEYBOARD_TOP);
    await expectReserved(0);
  });
});

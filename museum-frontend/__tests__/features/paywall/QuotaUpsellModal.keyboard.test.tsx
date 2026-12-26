import '@/__tests__/helpers/test-utils';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { makeQuotaReason } from '../../helpers/factories';
import { captureKeyboard } from '../../helpers/keyboard';
import { quotaBackdrop, quotaBackdropStyle } from '../../helpers/quota-backdrop';

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

const SCREEN = { x: 0, y: 0, width: 375, height: 667 };
const KEYBOARD_TOP = 407;
const KEYBOARD_HEIGHT = 260;

describe('PAYWALL-CLAVIER-1', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('PAYWALL-CLAVIER-1 · la fenêtre se place au-dessus du clavier', async () => {
    const emitKeyboard = captureKeyboard();
    render(<QuotaUpsellModal visible reason={makeQuotaReason()} onClose={jest.fn()} />);
    fireEvent(quotaBackdrop(), 'layout', { persist: jest.fn(), nativeEvent: { layout: SCREEN } });

    await emitKeyboard('keyboardWillShow', KEYBOARD_TOP, KEYBOARD_HEIGHT);
    await waitFor(() => {
      expect(quotaBackdropStyle().paddingBottom ?? 0).toBe(KEYBOARD_HEIGHT);
    });
    expect(quotaBackdropStyle().flex).toBe(1);

    await emitKeyboard('keyboardWillHide', SCREEN.height, KEYBOARD_HEIGHT);
    await waitFor(() => {
      expect(quotaBackdropStyle().paddingBottom ?? 0).toBe(0);
    });
  });
});

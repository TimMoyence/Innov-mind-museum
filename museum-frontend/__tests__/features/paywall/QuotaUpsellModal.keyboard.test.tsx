import '@/__tests__/helpers/test-utils';
import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { makeQuotaReason } from '../../helpers/factories';
import { captureKeyboard } from '../../helpers/keyboard';

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

const SCREEN = { x: 0, y: 0, width: 375, height: 667 };
const KEYBOARD_TOP = 407;
const KEYBOARD_HEIGHT = 260;

const backdrop = () => {
  let node = screen.getByTestId('quota-upsell-modal').parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style as ViewStyle | undefined);
    if (typeof node.type === 'string' && style?.backgroundColor === 'rgba(0,0,0,0.4)') return node;
    node = node.parent;
  }
  throw new Error('fond de la fenêtre introuvable');
};

const backdropStyle = () => StyleSheet.flatten(backdrop().props.style as ViewStyle);

describe('PAYWALL-CLAVIER-1', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('PAYWALL-CLAVIER-1 · la fenêtre se place au-dessus du clavier', async () => {
    const emitKeyboard = captureKeyboard();
    render(<QuotaUpsellModal visible reason={makeQuotaReason()} onClose={jest.fn()} />);
    fireEvent(backdrop(), 'layout', { persist: jest.fn(), nativeEvent: { layout: SCREEN } });

    await emitKeyboard('keyboardWillShow', KEYBOARD_TOP, KEYBOARD_HEIGHT);
    await waitFor(() => {
      expect(backdropStyle().paddingBottom ?? 0).toBe(KEYBOARD_HEIGHT);
    });
    expect(backdropStyle().flex).toBe(1);

    await emitKeyboard('keyboardWillHide', SCREEN.height, KEYBOARD_HEIGHT);
    await waitFor(() => {
      expect(backdropStyle().paddingBottom ?? 0).toBe(0);
    });
  });
});

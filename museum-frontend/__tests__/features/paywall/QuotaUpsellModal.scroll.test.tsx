import '@/__tests__/helpers/test-utils';
import { StyleSheet } from 'react-native';
import type { ScrollViewProps } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { makeQuotaReason } from '../../helpers/factories';

const mockSubmit = jest.fn();

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: {
    submitPaywallInterest: (payload: unknown): unknown => mockSubmit(payload),
  },
}));

import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

const scrollAround = (testID: string): ScrollViewProps => {
  let node = screen.getByTestId(testID).parent;
  while (node && !('contentContainerStyle' in node.props)) node = node.parent;
  return (node?.props ?? {}) as ScrollViewProps;
};

describe('PAYWALL-CLAVIER-2', () => {
  beforeEach(() => {
    mockSubmit.mockReset().mockResolvedValue(undefined);
  });

  it('PAYWALL-CLAVIER-2 · une fenêtre plus haute que la place libre défile', async () => {
    const onClose = jest.fn();
    render(<QuotaUpsellModal visible reason={makeQuotaReason()} onClose={onClose} />);

    for (const testID of [
      'quota-upsell-dismiss',
      'quota-upsell-email',
      'quota-upsell-consent',
      'quota-upsell-submit',
    ]) {
      const scroll = scrollAround(testID);
      expect(scroll.keyboardShouldPersistTaps).toBe('handled');
      expect(StyleSheet.flatten(scroll.contentContainerStyle)).toMatchObject({
        flexGrow: 1,
        justifyContent: 'center',
      });
    }

    fireEvent.press(screen.getByTestId('quota-upsell-submit'));
    expect(mockSubmit).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('quota-upsell-consent'));
    fireEvent.press(screen.getByTestId('quota-upsell-submit'));
    await waitFor(() => {
      expect(screen.getByText('paywall.success')).toBeTruthy();
    });
    expect(mockSubmit).toHaveBeenCalledTimes(1);

    const card = screen.getByTestId('quota-upsell-modal');
    if (card.parent) fireEvent.press(card.parent);
    expect(onClose).not.toHaveBeenCalled();
  });
});

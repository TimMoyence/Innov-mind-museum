import '@/__tests__/helpers/test-utils';
import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { makeQuotaReason } from '../../helpers/factories';

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

const submit = () => screen.getByTestId('quota-upsell-submit');
const opacity = () => StyleSheet.flatten(submit().props.style as ViewStyle).opacity ?? 1;
const toggleConsent = () => {
  fireEvent.press(screen.getByTestId('quota-upsell-consent'));
};

const expectInactive = () => {
  expect(submit()).toBeDisabled();
  expect(opacity()).toBeLessThan(1);
};

const expectActive = () => {
  expect(submit()).toBeEnabled();
  expect(opacity()).toBe(1);
};

describe('PAYWALL-CONSENTEMENT', () => {
  it('PAYWALL-CONSENTEMENT · l’envoi attend le consentement', () => {
    const reason = makeQuotaReason();
    const { rerender } = render(<QuotaUpsellModal visible reason={reason} onClose={jest.fn()} />);
    expectInactive();

    toggleConsent();
    expectActive();

    toggleConsent();
    expectInactive();

    toggleConsent();
    expectActive();
    rerender(<QuotaUpsellModal visible={false} reason={reason} onClose={jest.fn()} />);
    rerender(<QuotaUpsellModal visible reason={reason} onClose={jest.fn()} />);
    expectInactive();
  });
});

import { fireEvent, screen } from '@testing-library/react-native';
import { I18nManager } from 'react-native';

import { renderPage, router, useAuth } from '../../helpers/secondary-pages.setup';

import PrivacyScreen from '@/app/(stack)/privacy';
import TermsScreen from '@/app/(stack)/terms';
import { TERMS_OF_SERVICE_CONTENT } from '@/features/legal/termsOfServiceContent';

const pressBack = () => {
  expect(screen.queryAllByLabelText('common.back')).toHaveLength(1);
  fireEvent.press(screen.getByLabelText('common.back'));
};

describe('the header of a page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    router.canGoBack.mockReturnValue(true);
  });

  it("APP-RETOUR-1 · le retour ramène à la page d'avant, sinon à l'accueil", () => {
    renderPage(TermsScreen);
    pressBack();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();

    router.canGoBack.mockReturnValue(false);
    pressBack();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('announces the way back and the title', () => {
    renderPage(TermsScreen);
    expect(screen.getByRole('button', { name: 'common.back' })).toBeTruthy();
    expect(screen.getByRole('header', { name: TERMS_OF_SERVICE_CONTENT.title })).toBeTruthy();
  });

  it('points the arrow to the right in a right-to-left language', () => {
    const direction = jest.replaceProperty(I18nManager, 'isRTL', true);
    renderPage(TermsScreen);
    expect(screen.getByText('chevron-forward')).toBeTruthy();
    expect(screen.queryByText('chevron-back')).toBeNull();
    direction.restore();
  });

  it('offers no protected page to a signed-out reader', () => {
    useAuth.mockReturnValue({ isAuthenticated: false });
    renderPage(PrivacyScreen);
    expect(screen.queryByLabelText('a11y.privacy.open_support')).toBeNull();
    screen.unmount();

    useAuth.mockReturnValue({ isAuthenticated: true });
    renderPage(PrivacyScreen);
    expect(screen.getByLabelText('a11y.privacy.open_support')).toBeTruthy();
  });
});

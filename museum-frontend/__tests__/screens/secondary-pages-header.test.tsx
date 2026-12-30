import { act, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import { answerSupport, renderPage, setParams } from '../helpers/secondary-pages.setup';

import ChangeEmailScreen from '@/app/(stack)/change-email';
import ChangePasswordScreen from '@/app/(stack)/change-password';
import CreateTicketScreen from '@/app/(stack)/create-ticket';
import MuseumDetailScreen from '@/app/(stack)/museum-detail';
import OfflineMapsScreen from '@/app/(stack)/offline-maps';
import PreferencesScreen from '@/app/(stack)/preferences';
import PrivacyScreen from '@/app/(stack)/privacy';
import ReviewsScreen from '@/app/(stack)/reviews';
import SettingsScreen from '@/app/(stack)/settings';
import SupportScreen from '@/app/(stack)/support';
import TermsScreen from '@/app/(stack)/terms';
import TicketDetailScreen from '@/app/(stack)/ticket-detail';
import TicketsScreen from '@/app/(stack)/tickets';
import { PRIVACY_POLICY_CONTENT } from '@/features/legal/privacyPolicyContent';
import { TERMS_OF_SERVICE_CONTENT } from '@/features/legal/termsOfServiceContent';

const PAGES: [ComponentType, string][] = [
  [SettingsScreen, 'settings.title'],
  [PreferencesScreen, 'preferences.title'],
  [PrivacyScreen, PRIVACY_POLICY_CONTENT.title],
  [TermsScreen, TERMS_OF_SERVICE_CONTENT.title],
  [SupportScreen, 'support.title'],
  [TicketsScreen, 'tickets.title'],
  [TicketDetailScreen, 'Lost badge'],
  [CreateTicketScreen, 'tickets.createTicket'],
  [ReviewsScreen, 'reviews.title'],
  [OfflineMapsScreen, 'offlineMaps.title'],
  [MuseumDetailScreen, 'Louvre'],
  [ChangeEmailScreen, 'change_email.title'],
  [ChangePasswordScreen, 'change_password.title'],
];

const DOUBLE_WAYS_OUT = [
  'terms.menu.settings',
  'privacy.menu.settings',
  'preferences.menu.settings',
  'terms.back_settings',
  'privacy.back_settings',
  'support.back_settings',
  'settings.back_to_home',
];

const openPage = async (Page: ComponentType) => {
  renderPage(Page);
  await act(async () => {
    await Promise.resolve();
  });
};

describe('secondary pages', () => {
  beforeEach(() => {
    answerSupport('Lost badge');
    setParams({ ticketId: 'ticket-1', id: '1', name: 'Louvre', slug: 'louvre' });
  });

  it('APP-RETOUR-2 · chaque page secondaire a un retour et un seul titre', async () => {
    const seen: unknown[] = [];
    for (const [Page, title] of PAGES) {
      await openPage(Page);
      seen.push({
        title,
        backs: screen.queryAllByLabelText('common.back').length,
        titles: screen.queryAllByText(title, { exact: true }).length,
        headers: screen.queryAllByRole('header', { name: title }).length,
        doubles: DOUBLE_WAYS_OUT.filter((key) => screen.queryByText(key)),
      });
      screen.unmount();
    }
    expect(seen).toEqual(
      PAGES.map(([, title]) => ({ title, backs: 1, titles: 1, headers: 1, doubles: [] })),
    );
  });

  it('keeps in the page every destination the floating bar held alone', async () => {
    await openPage(SettingsScreen);
    expect(screen.getByLabelText('a11y.settings.privacy_link')).toBeTruthy();
    expect(screen.getByLabelText('a11y.settings.preferences')).toBeTruthy();
    expect(screen.getByLabelText('a11y.settings.support_link')).toBeTruthy();
    screen.unmount();

    await openPage(SupportScreen);
    expect(screen.getByLabelText('a11y.support.telegram')).toBeTruthy();
    expect(screen.queryByLabelText('a11y.support.instagram')).toBeNull();
  });
});

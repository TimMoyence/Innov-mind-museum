import { fireEvent, screen } from '@testing-library/react-native';

import { renderPage, router } from '../helpers/secondary-pages.setup';
import { useRuntimeSettingsStore } from '@/features/settings/infrastructure/runtimeSettingsStore';
import PreferencesScreen from '@/app/(stack)/preferences';
import SettingsScreen from '@/app/(stack)/settings';

describe('REG-1 · le lien Confidentialité', () => {
  beforeEach(() => {
    router.push.mockClear();
    useRuntimeSettingsStore.setState({ _hydrated: true });
  });

  it('REG-1 · Réglages y mène une fois', () => {
    renderPage(SettingsScreen);
    fireEvent.press(screen.getByText('settings.privacy_short'));
    expect(router.push.mock.calls).toEqual([['/(stack)/privacy']]);
  });

  it('REG-1 · Préférences ne le répète pas', () => {
    renderPage(PreferencesScreen);
    expect(screen.getByText('preferences.guide_level_label')).toBeTruthy();
    expect(screen.queryAllByText('settings.privacy_short').length).toBe(0);
  });
});

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, Share } from 'react-native';

import '../helpers/test-utils';
import { renderWithQueryClient } from '../helpers/data/renderWithQueryClient';
import { speakAppLanguage } from '../helpers/real-i18n';

const mockAuth = {
  logout: jest.fn().mockResolvedValue(undefined),
  exportData: jest.fn().mockResolvedValue({ me: 'visitor' }),
  deleteAccount: jest.fn().mockResolvedValue(undefined),
  updateTtsVoice: jest.fn().mockResolvedValue(undefined),
  me: jest.fn().mockResolvedValue({ user: { ttsVoice: null } }),
};
jest.mock('@/features/auth/application/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/features/auth/infrastructure/authApi', () => ({
  get authService() {
    return mockAuth;
  },
}));

const mockBiometric = {
  isAvailable: true,
  isEnabled: false,
  biometricLabel: 'Face ID',
  isChecking: false,
  enable: jest.fn().mockResolvedValue(true),
  disable: jest.fn(),
};
jest.mock('@/features/auth/application/useBiometricAuth', () => ({
  useBiometricAuth: () => mockBiometric,
}));

const mockMemory = {
  get: jest.fn().mockResolvedValue({ enabled: false }),
  update: jest.fn().mockResolvedValue({ enabled: true }),
};
jest.mock('@/features/settings/infrastructure/memoryPreferenceApi', () => ({
  get memoryPreferenceApi() {
    return mockMemory;
  },
}));

const mockConsent = {
  list: jest.fn().mockResolvedValue([]),
  grant: jest.fn().mockResolvedValue(undefined),
  revoke: jest.fn(),
};
jest.mock('@/features/chat/infrastructure/consentApi', () => ({
  get consentApi() {
    return mockConsent;
  },
}));

const mockSaveProfile = jest.fn().mockResolvedValue(null);
jest.mock('@/features/settings/infrastructure/userProfileApi', () => ({
  saveProfilePreferences: (...args: unknown[]) => mockSaveProfile(...args),
}));

const mockSetMode = jest.fn();
const themeContext = jest.requireMock<{ useTheme: () => object }>('@/shared/ui/ThemeContext');
const plainTheme = themeContext.useTheme();
themeContext.useTheme = () => ({ ...plainTheme, mode: 'dark', setMode: mockSetMode });

import SettingsScreen from '@/app/(stack)/settings';
import { useDataModePreferenceStore } from '@/features/settings/dataModeStore';
import { useAudioDescriptionStore } from '@/features/settings/infrastructure/audioDescriptionStore';

const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');

const PAGES = [
  ['Changer le mot de passe', '/(stack)/change-password'],
  ["Changer d'email", '/(stack)/change-email'],
  ['Ouvrir les préférences', '/(stack)/preferences'],
  ['Cartes hors-ligne', '/(stack)/offline-maps'],
  ['Confidentialité', '/(stack)/privacy'],
  ["Conditions d'utilisation", '/(stack)/terms'],
  ['Support', '/(stack)/support'],
  ["Aide à l'utilisation", '/(stack)/onboarding'],
  ['Noter Musaium', '/(stack)/reviews'],
] as const;

const NO_BIOMETRICS = 'Authentification biométrique non disponible';

const openSettings = async () => {
  speakAppLanguage('fr');
  renderWithQueryClient(<SettingsScreen />);
  await waitFor(() => {
    expect(screen.getByText('OpenAI — messages texte')).toBeTruthy();
  });
};

const flip = async (name: string) => {
  await act(async () => {
    fireEvent(screen.getByRole('switch', { name }), 'valueChange', true);
    await Promise.resolve();
  });
};

const press = async (text: string) => {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
    await Promise.resolve();
  });
};

describe('APP-REGLAGES-1 · chaque réglage est là une seule fois', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    useAudioDescriptionStore.setState({ _hydrated: true });
    await openSettings();
  });

  it('has every page once, and opens it', () => {
    const shown = PAGES.map(([label]) => [label, screen.queryAllByText(label).length]);
    expect(shown).toEqual(PAGES.map(([label]) => [label, 1]));

    for (const [label] of PAGES) fireEvent.press(screen.getByText(label));
    expect(router.push.mock.calls).toEqual(PAGES.map(([, path]) => [path]));
  });

  it('has every switch once, named for a screen reader, and it changes its setting', async () => {
    await flip('Verrouillage biométrique');
    expect(mockBiometric.enable).toHaveBeenCalledTimes(1);

    await flip('Personnalisation IA');
    expect(mockMemory.update).toHaveBeenCalledWith(true);

    await flip('Audiodescription');
    expect(mockSaveProfile).toHaveBeenCalledWith({ audioDescriptionMode: true });

    await flip('OpenAI — messages texte');
    expect(mockConsent.grant).toHaveBeenCalledWith('third_party_ai_text_openai');
  });

  it('says so when the phone has no biometric lock', async () => {
    mockBiometric.isAvailable = false;
    screen.unmount();
    await openSettings();
    mockBiometric.isAvailable = true;

    expect(screen.getByRole('switch', { name: 'Verrouillage biométrique' })).toBeDisabled();
    expect(screen.getByText(NO_BIOMETRICS)).toBeTruthy();
  });

  it('has the theme, the voice and the data mode once, and changes them', async () => {
    expect(screen.getByLabelText('Sombre')).toBeSelected();
    await press('Clair');
    expect(mockSetMode).toHaveBeenCalledWith('light');

    await press('Echo');
    expect(mockAuth.updateTtsVoice).toHaveBeenCalledWith('echo');

    await press('Économie activée');
    expect(useDataModePreferenceStore.getState().preference).toBe('low');
  });

  it('exports, invites, signs out and deletes the account from one button each', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await press('Exporter mes données');
    expect(mockAuth.exportData).toHaveBeenCalledTimes(1);

    await press('Inviter un ami');
    expect(share).toHaveBeenLastCalledWith(expect.objectContaining({ url: 'https://musaium.com' }));

    await press('Se déconnecter');
    expect(mockAuth.logout).toHaveBeenCalledTimes(1);

    await press('Supprimer le compte');
    expect(mockAuth.deleteAccount).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('keeps out technical text, doubled ways out and pages that lead elsewhere', () => {
    for (const text of [/backend/i, /Retour à l'accueil/, /Info Mode Guidé/, /Instagram/]) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });
});

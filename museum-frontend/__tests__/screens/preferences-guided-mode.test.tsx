import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '../helpers/test-utils';
import { speakAppLanguage } from '../helpers/real-i18n';

const mockSaveProfile = jest.fn().mockResolvedValue(null);
jest.mock('@/features/settings/infrastructure/userProfileApi', () => ({
  saveProfilePreferences: (...args: unknown[]) => mockSaveProfile(...args),
}));
jest.mock('@/shared/i18n/I18nContext', () => ({
  useI18n: () => ({ language: 'fr', setLanguage: jest.fn() }),
}));

import PreferencesScreen from '@/app/(stack)/preferences';
import { useRuntimeSettingsStore } from '@/features/settings/infrastructure/runtimeSettingsStore';

const LEVELS = {
  ar: ['مبتدئ', 'متوسط', 'خبير'],
  de: ['Einsteiger', 'Fortgeschritten', 'Experte'],
  en: ['Beginner', 'Intermediate', 'Expert'],
  es: ['Principiante', 'Intermedio', 'Experto'],
  fr: ['Débutant', 'Intermédiaire', 'Expert'],
  it: ['Principiante', 'Intermedio', 'Esperto'],
  ja: ['初級', '中級', '上級'],
  zh: ['初学者', '中级', '专家'],
} as const;

const openIn = (language: keyof typeof LEVELS) => {
  speakAppLanguage(language);
  useRuntimeSettingsStore.setState({
    defaultMuseumMode: false,
    guideLevel: 'beginner',
    _hydrated: true,
  });
  render(<PreferencesScreen />);
};

describe("APP-REGLAGES-2 · le mode guidé s'explique là où il se règle", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('says in one sentence what the guided mode adds, next to its switch', () => {
    openIn('fr');

    expect(
      screen.getByText(
        "Ajoute des recommandations d'étapes suivantes et des repères de navigation.",
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('switch')[0]?.props.value).toBe(false);
  });

  it('sets each of the three levels', async () => {
    openIn('fr');
    for (const [label, level] of [
      ['Intermédiaire', 'intermediate'],
      ['Expert', 'expert'],
      ['Débutant', 'beginner'],
    ] as const) {
      fireEvent.press(screen.getByText(label));
      await act(async () => {
        fireEvent.press(screen.getByText('Enregistrer les préférences'));
        await Promise.resolve();
      });
      expect(mockSaveProfile).toHaveBeenCalledWith({ guideLevel: level });
    }
  });

  it.each(Object.entries(LEVELS))('explains the three levels together in %s', (language, names) => {
    openIn(language as keyof typeof LEVELS);
    const explained = screen
      .getAllByText(new RegExp(names[1]))
      .map((node) => String(node.props.children))
      .filter((text) => names.every((name) => text.includes(name)));

    expect(explained).toHaveLength(1);
  });

  it('leads neither to Discover nor to a guided mode page', () => {
    openIn('fr');

    expect(screen.queryByText(/Découvrir|En savoir plus/)).toBeNull();
  });
});

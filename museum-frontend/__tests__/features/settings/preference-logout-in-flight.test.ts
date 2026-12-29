import { act, renderHook } from '@testing-library/react-native';

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

const mockWrites: Pending[] = [];
const mockProfiles: Pending[] = [];
const mockMemories: Pending[] = [];
const mockContents: Pending[] = [];

const mockHold = (queue: Pending[]) =>
  new Promise((resolve, reject) => {
    queue.push({ resolve, reject });
  });

jest.mock('@sentry/react-native', () => ({
  captureException: jest.fn(),
  addBreadcrumb: jest.fn(),
}));

jest.mock('@/shared/api/openapiClient', () => ({
  openApiRequest: () => mockHold(mockWrites),
  openApiRequestField: () => mockHold(mockContents),
}));

jest.mock('@/features/settings/infrastructure/memoryPreferenceApi', () => ({
  memoryPreferenceApi: { get: () => mockHold(mockMemories), update: () => mockHold(mockWrites) },
}));

jest.mock('@/features/auth/infrastructure/authApi', () => ({
  authService: { me: () => mockHold(mockProfiles) },
}));

import { nonNull } from '@/__tests__/helpers/nonNull';
import { useContentPreferences } from '@/features/settings/application/useContentPreferences';
import { useMemoryPreference } from '@/features/settings/application/useMemoryPreference';
import { useDataModePreferenceStore } from '@/features/settings/dataModeStore';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import {
  bootstrapProfile,
  resetBootstrapProfileGuard,
} from '@/shared/infrastructure/bootstrapProfile';
import { createAppError } from '@/shared/types/AppError';

const expired = () =>
  createAppError({ kind: 'Unauthorized', message: 'Authentication required', status: 401 });

const at = (queue: Pending[], index: number): Pending => nonNull(queue[index]);

const logout = (): void => {
  forgetAcceptedPreferences();
  resetBootstrapProfileGuard();
};

const choose = useDataModePreferenceStore.getState().setPreference;
const readFromAccount = useDataModePreferenceStore.getState().mergeFromServer;
const shown = () => useDataModePreferenceStore.getState().preference;
const show = (preference: 'auto' | 'low' | 'normal') => {
  useDataModePreferenceStore.setState({ preference });
};

describe('REGLAGE-DECONNEXION-1', () => {
  beforeEach(() => {
    for (const queue of [mockWrites, mockProfiles, mockMemories, mockContents]) queue.length = 0;
    logout();
    show('auto');
    useUserProfileStore.setState({ contentPreferences: [] });
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('REGLAGE-DECONNEXION-1 · un refus arrivé après la déconnexion est rendu sans planter', async () => {
    const refusal = expired();
    const write = choose('low');
    logout();
    at(mockWrites, 0).reject(refusal);

    await expect(write).resolves.toBe(refusal);
    expect(shown()).toBe('low');
  });

  it('REGLAGE-DECONNEXION-1 · une acceptation arrivée après la déconnexion ne touche plus l’écran', async () => {
    const write = choose('low');
    logout();
    show('normal');
    at(mockWrites, 0).resolve({});

    await expect(write).resolves.toBeNull();
    expect(shown()).toBe('normal');
  });

  it('REGLAGE-DECONNEXION-1 · le compte suivant ne revient jamais à la valeur de l’ancien', async () => {
    const former = choose('low');
    logout();
    readFromAccount({ preference: 'auto' });
    at(mockWrites, 0).resolve({});
    await former;

    const next = choose('normal');
    at(mockWrites, 1).reject(expired());
    await next;

    expect(shown()).toBe('auto');
  });

  it('REGLAGE-DECONNEXION-1 · deux comptes, deux écritures : seule la dernière compte', async () => {
    const former = choose('low');
    logout();
    readFromAccount({ preference: 'auto' });
    const next = choose('normal');
    at(mockWrites, 0).reject(expired());
    await former;
    expect(shown()).toBe('normal');

    at(mockWrites, 1).reject(expired());
    await next;
    expect(shown()).toBe('auto');
  });

  it('REGLAGE-DECONNEXION-1 · sans déconnexion, un refus rend la dernière valeur acceptée', async () => {
    readFromAccount({ preference: 'auto' });
    const write = choose('low');
    at(mockWrites, 0).reject(expired());
    await write;

    expect(shown()).toBe('auto');
  });

  it('REGLAGE-DECONNEXION-1 · profil du compte suivant pas encore lu : retour à la valeur affichée', async () => {
    show('low');
    const write = choose('normal');
    at(mockWrites, 0).reject(expired());
    await write;

    expect(shown()).toBe('low');
  });

  it('REGLAGE-DECONNEXION-1 · un profil lu trop tard ne s’applique pas et le suivant lit le sien', async () => {
    const former = bootstrapProfile();
    logout();
    const next = bootstrapProfile();
    at(mockProfiles, 0).resolve({ user: { dataMode: 'low', contentPreferences: ['history'] } });
    await former;

    expect(shown()).toBe('auto');
    expect(useUserProfileStore.getState().contentPreferences).toEqual([]);

    const joined = bootstrapProfile();
    expect(mockProfiles).toHaveLength(2);
    at(mockProfiles, 1).resolve({ user: { dataMode: 'normal' } });
    await expect(next).resolves.toMatchObject({ outcome: 'hydrated' });
    await expect(joined).resolves.toMatchObject({ outcome: 'hydrated' });
    expect(shown()).toBe('normal');
  });

  it('REGLAGE-DECONNEXION-1 · un profil tardif ne dispense pas le compte suivant de lire le sien', async () => {
    const former = bootstrapProfile();
    logout();
    at(mockProfiles, 0).resolve({ user: { dataMode: 'low' } });
    await former;

    void bootstrapProfile();

    expect(mockProfiles).toHaveLength(2);
  });

  it('REGLAGE-DECONNEXION-1 · une préférence mémoire lue trop tard est ignorée', async () => {
    const former = renderHook(() => useMemoryPreference());
    logout();
    const next = renderHook(() => useMemoryPreference());
    await act(async () => {
      at(mockMemories, 0).resolve({ enabled: true });
      await Promise.resolve();
    });
    expect(former.result.current.enabled).toBe(false);

    await act(async () => {
      const write = next.result.current.toggle(true);
      at(mockWrites, 0).reject(expired());
      await write;
    });

    expect(next.result.current.enabled).toBe(false);
  });

  it.each(['acceptée', 'refusée'])(
    'REGLAGE-DECONNEXION-1 · préférences de contenu : une réponse tardive %s ne change plus rien',
    async (answer) => {
      const { result } = renderHook(() => useContentPreferences());
      await act(async () => {
        const write = result.current.toggle('artist');
        logout();
        useUserProfileStore.setState({ contentPreferences: ['history'] });
        if (answer === 'acceptée') at(mockContents, 0).resolve(['artist']);
        else at(mockContents, 0).reject(expired());
        await write;
      });

      expect(useUserProfileStore.getState().contentPreferences).toEqual(['history']);
      expect(result.current.isSaving).toBe(false);
    },
  );
});

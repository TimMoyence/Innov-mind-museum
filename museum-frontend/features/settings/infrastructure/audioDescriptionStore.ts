import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { accountPreference } from '@/features/settings/infrastructure/accountPreference';
import { saveProfilePreferences } from '@/features/settings/infrastructure/userProfileApi';
import { storage } from '@/shared/infrastructure/storage';

interface AudioDescriptionState {
  enabled: boolean;
  isHushed: boolean;
  _hydrated: boolean;
  setEnabled: (value: boolean) => Promise<Error | null>;
  toggle: () => Promise<Error | null>;
  mergeFromServer: (server: { audioDescriptionMode?: boolean }) => void;
}

const audioDescriptionOnAccount = accountPreference<boolean>((value) =>
  saveProfilePreferences({ audioDescriptionMode: value }),
);

const SOTTO_VOCE_KEY = 'settings.sotto_voce_mode';

export const isReadingAloud = ({ enabled, isHushed }: AudioDescriptionState): boolean =>
  enabled && !isHushed;

const readSottoVoce = async (): Promise<boolean> =>
  (await storage.getItem(SOTTO_VOCE_KEY).catch(() => null)) === 'true';

const dropSottoVoce = (): void => {
  useAudioDescriptionStore.setState({ isHushed: false });
  storage.removeItem(SOTTO_VOCE_KEY).catch(() => undefined);
};

const settleSottoVoce = async (): Promise<void> => {
  if (!(await readSottoVoce())) return;
  const { enabled, setEnabled } = useAudioDescriptionStore.getState();
  if (enabled && (await setEnabled(false))) return;
  dropSottoVoce();
};

export const useAudioDescriptionStore = create<AudioDescriptionState>()(
  persist(
    (set, get) => ({
      enabled: false,
      isHushed: false,
      _hydrated: false,
      setEnabled: (value) => {
        if (value) dropSottoVoce();
        return audioDescriptionOnAccount.write(value, get().enabled, (enabled) => {
          set({ enabled });
        });
      },
      toggle: () => get().setEnabled(!isReadingAloud(get())),
      mergeFromServer: (server) => {
        if (typeof server.audioDescriptionMode === 'boolean') {
          set({ enabled: server.audioDescriptionMode });
          audioDescriptionOnAccount.accept(server.audioDescriptionMode);
          void settleSottoVoce();
        }
      },
    }),
    {
      name: 'musaium.audioDescription',
      storage: createJSONStorage(() => storage),
      version: 1,
      partialize: (state) => ({ enabled: state.enabled }),
      onRehydrateStorage: () => () => {
        void readSottoVoce().then((isHushed) => {
          useAudioDescriptionStore.setState({ isHushed, _hydrated: true });
        });
      },
    },
  ),
);

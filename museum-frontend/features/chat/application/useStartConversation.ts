import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { router } from 'expo-router';
import i18n from 'i18next';

import { chatApi } from '@/features/chat/infrastructure/chatApi';
import { useRuntimeSettingsStore } from '@/features/settings/infrastructure/runtimeSettingsStore';
import { getErrorMessage } from '@/shared/lib/errors';
import type { CreateSessionRequestDTO } from '../domain/contracts';

type StartConversationOptions = Pick<
  CreateSessionRequestDTO,
  'museumMode' | 'museumId' | 'museumName' | 'museumAddress' | 'coordinates'
> & {
  intent?: 'default' | 'camera' | 'audio' | 'walk';
  replace?: boolean;
};

interface UseStartConversationReturn {
  isCreating: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  startConversation: (options?: StartConversationOptions) => Promise<void>;
}

export const useStartConversation = (): UseStartConversationReturn => {
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guardRef = useRef(false);
  const isPageOpenRef = useRef(true);

  useEffect(() => {
    isPageOpenRef.current = true;
    return () => {
      isPageOpenRef.current = false;
    };
  }, []);

  const startConversation = useCallback(
    async ({ intent = 'default', replace, ...museum }: StartConversationOptions = {}) => {
      if (guardRef.current) return;
      Keyboard.dismiss();

      guardRef.current = true;
      setIsCreating(true);
      setError(null);

      const opensTool = intent === 'camera' || intent === 'audio';

      try {
        const { session } = await chatApi.createSession({
          museumMode: useRuntimeSettingsStore.getState().defaultMuseumMode,
          ...museum,
          locale: i18n.language,
          intent: opensTool ? undefined : intent,
        });
        if (!isPageOpenRef.current) return;
        const tool = opensTool ? `?intent=${intent}` : '';
        router[replace ? 'replace' : 'push'](`/(stack)/chat/${session.id}${tool}`);
      } catch (createError) {
        setError(getErrorMessage(createError));
      } finally {
        guardRef.current = false;
        setIsCreating(false);
      }
    },
    [],
  );

  return { isCreating, error, setError, startConversation };
};

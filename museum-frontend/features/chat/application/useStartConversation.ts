import { useCallback, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import i18n from 'i18next';

import { keepInHomeDraft, openWithQuestion } from '@/features/chat/application/openingQuestion';
import { chatApi } from '@/features/chat/infrastructure/chatApi';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { watchSession } from '@/features/settings/infrastructure/accountPreference';
import { useRuntimeSettingsStore } from '@/features/settings/infrastructure/runtimeSettingsStore';
import { getErrorMessage } from '@/shared/lib/errors';
import type { CreateSessionRequestDTO } from '../domain/contracts';
import { mapSessionsToDashboardCards } from '../domain/dashboard-session';
import type { ChatTool } from './useChatSessionIntents';

type StartConversationOptions = Pick<
  CreateSessionRequestDTO,
  'intent' | 'museumMode' | 'museumId' | 'museumName' | 'museumAddress' | 'coordinates'
> & {
  tool?: ChatTool;
  question?: string;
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
  const attemptRef = useRef<symbol | null>(null);

  const endAttempt = useCallback(() => {
    attemptRef.current = null;
    setIsCreating(false);
  }, []);

  useFocusEffect(useCallback(() => endAttempt, [endAttempt]));

  const startConversation = useCallback(
    async ({ tool, question, replace, ...session }: StartConversationOptions = {}) => {
      if (attemptRef.current) return;
      Keyboard.dismiss();

      const attempt = Symbol('attempt');
      attemptRef.current = attempt;
      const isSameAccount = watchSession();
      const isAbandoned = () => attemptRef.current !== attempt || !isSameAccount();
      setIsCreating(true);
      setError(null);

      try {
        const created = await chatApi.createSession({
          intent: 'default',
          museumMode: useRuntimeSettingsStore.getState().defaultMuseumMode,
          ...session,
          locale: i18n.language,
        });
        if (isAbandoned()) return;
        const { id } = created.session;
        const { items, setItems } = useConversationsStore.getState();
        const card = { ...created.session, updatedAt: new Date().toISOString(), messageCount: 0 };
        setItems([...mapSessionsToDashboardCards([card], i18n.language), ...items]);
        if (question) openWithQuestion(id, question);
        router[replace ? 'replace' : 'push'](`/(stack)/chat/${id}${tool ? `?intent=${tool}` : ''}`);
      } catch (createError) {
        if (isAbandoned()) return;
        if (question) keepInHomeDraft(question);
        setError(getErrorMessage(createError));
        endAttempt();
      }
    },
    [endAttempt],
  );

  return { isCreating, error, setError, startConversation };
};

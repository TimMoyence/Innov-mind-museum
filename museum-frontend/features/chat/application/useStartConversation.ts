import { useCallback, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import i18n from 'i18next';

import { askToEnter, openGuestDoor } from '@/features/auth/application/guestDoor';
import { isSignedOut, openTrial } from '@/features/auth/application/session';
import { guestTrialStore } from '@/features/auth/infrastructure/guestTrialStore';
import { keepInHomeDraft, openWithQuestion } from '@/features/chat/application/openingQuestion';
import { recordAgreement } from '@/features/chat/application/useAiConsent';
import { chatApi } from '@/features/chat/infrastructure/chatApi';
import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';
import { watchSession } from '@/features/settings/infrastructure/accountPreference';
import { useRuntimeSettingsStore } from '@/features/settings/infrastructure/runtimeSettingsStore';
import { useUserProfileStore } from '@/features/settings/infrastructure/userProfileStore';
import { getErrorMessage, guestRefusalOf } from '@/shared/lib/errors';
import type { CreateSessionRequestDTO } from '../domain/contracts';
import { mapSessionsToDashboardCards } from '../domain/dashboard-session';
import type { ChatTool } from './useChatSessionIntents';

type StartConversationOptions = Pick<
  CreateSessionRequestDTO,
  'intent' | 'museumMode' | 'museumId' | 'museumName' | 'museumAddress' | 'coordinates'
> & {
  tool?: ChatTool;
  question?: string;
};

interface UseStartConversationReturn {
  isCreating: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  startConversation: (options?: StartConversationOptions) => Promise<void>;
}

const chatRoute = (id: string, tool?: ChatTool): `/(stack)/chat/${string}` =>
  `/(stack)/chat/${id}${tool ? `?intent=${tool}` : ''}`;

export const useStartConversation = (): UseStartConversationReturn => {
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef<symbol | null>(null);

  const endAttempt = useCallback(() => {
    attemptRef.current = null;
    setIsCreating(false);
  }, []);

  useFocusEffect(useCallback(() => endAttempt, [endAttempt]));

  const createConversation = useCallback(
    async (
      { tool, question, ...session }: StartConversationOptions,
      enter: () => Promise<void> = () => Promise.resolve(),
    ) => {
      if (attemptRef.current) return;
      Keyboard.dismiss();

      const attempt = Symbol('attempt');
      attemptRef.current = attempt;
      const isSameAccount = watchSession();
      const isAbandoned = () => attemptRef.current !== attempt || !isSameAccount();
      setIsCreating(true);
      setError(null);

      try {
        await enter();
        if (isAbandoned()) return;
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
        router.push(chatRoute(id, tool));
      } catch (createError) {
        if (isAbandoned()) return;
        if (question) keepInHomeDraft(question);
        if (!guestRefusalOf(createError)) setError(getErrorMessage(createError));
        endAttempt();
      }
    },
    [endAttempt],
  );

  const startConversation = useCallback(
    async (options: StartConversationOptions = {}) => {
      if (!isSignedOut()) {
        await createConversation(options);
        return;
      }
      Keyboard.dismiss();
      if (options.question) keepInHomeDraft(options.question);
      useUserProfileStore.getState().setHasSeenOnboarding(true);
      if (!(await guestTrialStore.isTrialAvailable(Date.now()))) {
        openGuestDoor('limit');
        return;
      }
      askToEnter((scopes) => {
        void createConversation(options, async () => {
          await openTrial();
          await recordAgreement(scopes);
        });
      });
    },
    [createConversation],
  );

  return { isCreating, error, setError, startConversation };
};

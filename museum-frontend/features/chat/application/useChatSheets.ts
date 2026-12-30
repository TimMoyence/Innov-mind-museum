import { useCallback, useEffect } from 'react';
import { router } from 'expo-router';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import type { useBottomSheetRouter } from '@/features/chat/ui/bottom-sheet-router';
import type { VisitSummary } from './chatSessionLogic.pure';
import type { useAiConsent } from './useAiConsent';

interface ChatSheetsParams {
  router: ReturnType<typeof useBottomSheetRouter>;
  consent: ReturnType<typeof useAiConsent>;
  dailyLimitReached: boolean;
  clearDailyLimit: () => void;
  summary: VisitSummary | undefined;
}

export const useChatSheets = ({
  router: { open: openSheet, close: closeSheet },
  consent: { showAiConsent, setShowAiConsent, acceptAiConsent, recheckConsent },
  dailyLimitReached,
  clearDailyLimit,
  summary,
}: ChatSheetsParams) => {
  const navigation = useNavigation();

  useFocusEffect(
    useCallback(() => {
      recheckConsent();
    }, [recheckConsent]),
  );

  useEffect(() => {
    if (showAiConsent) {
      openSheet('consent', {
        onAccept: (grantedScopes) => {
          void acceptAiConsent(grantedScopes);
        },
        onPrivacy: () => {
          setShowAiConsent(false);
          closeSheet();
          router.push('/(stack)/privacy');
          const unsub = navigation.addListener('focus', () => {
            unsub();
            recheckConsent();
          });
        },
      });
    }
  }, [
    showAiConsent,
    acceptAiConsent,
    setShowAiConsent,
    recheckConsent,
    navigation,
    openSheet,
    closeSheet,
  ]);

  useEffect(() => {
    if (dailyLimitReached) {
      openSheet('daily-limit', {
        onDismiss: () => {
          clearDailyLimit();
        },
      });
    }
  }, [dailyLimitReached, clearDailyLimit, openSheet]);

  const openSummary = useCallback(() => {
    if (summary) openSheet('summary', { summary });
  }, [openSheet, summary]);

  const openAiDisclosure = useCallback(() => {
    openSheet('ai-disclosure', {
      onLearnMore: () => {
        closeSheet();
        router.push('/(stack)/privacy');
      },
    });
  }, [openSheet, closeSheet]);

  return () => {
    openSheet('chat-menu', {
      onSummary: summary && openSummary,
      onAboutAi: openAiDisclosure,
    });
  };
};

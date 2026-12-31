import { authService } from '@/features/auth/infrastructure/authApi';
import { useChatLocalCacheStore } from '@/features/chat/application/chatLocalCache';
import { forgetOpeningQuestion } from '@/features/chat/application/openingQuestion';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';

export const eraseVisit = async (): Promise<void> => {
  await authService.eraseVisit();
  forgetAcceptedPreferences();
  forgetOpeningQuestion();
  await useChatLocalCacheStore.getState().clearAll();
};

import type { Dispatch, RefObject, SetStateAction } from 'react';

import type { watchTrial } from '@/features/auth/application/session';
import type { chatApi } from '@/features/chat/infrastructure/chatApi';
import type { GuideLevel } from '@/features/settings/runtimeSettings';
import type { ContentPreference } from '@/shared/types/content-preference';
import type { CachedAnswer, LookupInput } from '../chatLocalCache';
import type { ChatUiMessage } from '../chatSessionLogic.pure';
import type { QueuedMessage } from '../offlineQueue';

export interface SendMessageContext {
  sessionId: string;
  museumMode: boolean;
  museumName: string | null;
  guideLevel: GuideLevel;
  locale: string;
  locationString: string | undefined;
  audioDescriptionMode: boolean;
  contentPreferences: readonly ContentPreference[];
  isLowData: boolean;
  isConnected: boolean;
  imageFallbackLabel: string;
  audioFallbackLabel: string;

  chatApi: typeof chatApi;
  cacheLookup: (params: LookupInput) => CachedAnswer | null;
  cacheStore: (entry: CachedAnswer) => void;
  enqueue: (
    message: Omit<QueuedMessage, 'id' | 'createdAt' | 'retryCount'>,
  ) => Promise<QueuedMessage | null>;
  classifyText: (text: string, locale: string) => 'art' | 'unknown';

  setMessages: Dispatch<SetStateAction<ChatUiMessage[]>>;
  setError: (error: string | null) => void;
  setDailyLimitReached: Dispatch<SetStateAction<boolean>>;

  successfulSendsRef: RefObject<number>;
  watchTrial: typeof watchTrial;
}

export type SendResult = boolean;

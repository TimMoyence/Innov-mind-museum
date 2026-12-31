import type React from 'react';
import type { ParseKeys } from 'i18next';

import type { VisitSummary } from '@/features/chat/application/chatSessionLogic.pure';
import type { MusaiumDeeplink } from '@/features/chat/application/sanitizeCartelCode';
import type { ThirdPartyAiScope } from '@/features/chat/domain/consentScopes';
import { AiConsentSheetContent } from '@/features/chat/ui/AiConsentSheetContent';
import { AiDisclosureSheetContent } from '@/features/chat/ui/AiDisclosureSheetContent';
import {
  AttachmentPickerSheetContent,
  type AttachmentActions,
} from '@/features/chat/ui/AttachmentPickerSheetContent';
import { CartelScannerSheetContent } from '@/features/chat/ui/CartelScannerSheetContent';
import { ChatMenuSheetContent, type ChatMenuParams } from '@/features/chat/ui/ChatMenuSheetContent';
import { DailyLimitSheetContent } from '@/features/chat/ui/DailyLimitSheetContent';
import {
  MessageContextMenuSheetContent,
  type MessageMenuParams,
} from '@/features/chat/ui/MessageContextMenuSheetContent';
import { VisitSummarySheetContent } from '@/features/chat/ui/VisitSummarySheetContent';
import { VoiceSessionIntroSheetContent } from '@/features/chat/ui/VoiceSessionIntroSheetContent';
import { InAppBrowserSheetContent } from '@/shared/ui/InAppBrowserSheetContent';

export type TranslationKey = ParseKeys;

export type BottomSheetRouteId =
  | 'browser'
  | 'chat-menu'
  | 'context-menu'
  | 'consent'
  | 'summary'
  | 'daily-limit'
  | 'voice-intro'
  | 'ai-disclosure'
  | 'attachment-picker'
  | 'cartel-scanner';

export interface BottomSheetRouteParams {
  browser: { url: string };
  'chat-menu': ChatMenuParams;
  'context-menu': MessageMenuParams;
  consent: {
    onAccept?: (grantedScopes?: readonly ThirdPartyAiScope[]) => void;
    onPrivacy?: () => void;
  };
  summary: { summary: VisitSummary };
  'daily-limit': { onDismiss?: () => void };
  'voice-intro': { locale: string; onAcknowledge?: () => void };
  'ai-disclosure': { onLearnMore?: () => void };
  'attachment-picker': AttachmentActions;
  'cartel-scanner': {
    onScanned: (payload: string | MusaiumDeeplink) => void;
  };
}

export interface BottomSheetRouteDefinition<K extends BottomSheetRouteId> {
  readonly id: K;
  readonly presentation: 'sheet' | 'fullscreen' | 'card';
  readonly blocking: boolean;
  readonly a11yAnnounceKey: TranslationKey;
  readonly Content: React.FC<BottomSheetRouteParams[K] & { close: () => void }>;
}

type RoutesMap = {
  [K in BottomSheetRouteId]?: BottomSheetRouteDefinition<K>;
};

export const ROUTES: RoutesMap = {
  browser: {
    id: 'browser',
    presentation: 'fullscreen',
    blocking: false,
    a11yAnnounceKey: 'a11y.browser.opened',
    Content: InAppBrowserSheetContent,
  },
  'chat-menu': {
    id: 'chat-menu',
    presentation: 'sheet',
    blocking: false,
    a11yAnnounceKey: 'a11y.chatMenu.opened',
    Content: ChatMenuSheetContent,
  },
  'context-menu': {
    id: 'context-menu',
    presentation: 'sheet',
    blocking: false,
    a11yAnnounceKey: 'a11y.contextMenu.opened',
    Content: MessageContextMenuSheetContent,
  },
  consent: {
    id: 'consent',
    presentation: 'fullscreen',
    blocking: true,
    a11yAnnounceKey: 'a11y.consent.opened',
    Content: AiConsentSheetContent,
  },
  summary: {
    id: 'summary',
    presentation: 'card',
    blocking: false,
    a11yAnnounceKey: 'a11y.summary.opened',
    Content: VisitSummarySheetContent,
  },
  'daily-limit': {
    id: 'daily-limit',
    presentation: 'card',
    blocking: true,
    a11yAnnounceKey: 'a11y.dailyLimit.opened',
    Content: DailyLimitSheetContent,
  },
  'voice-intro': {
    id: 'voice-intro',
    presentation: 'fullscreen',
    blocking: true,
    a11yAnnounceKey: 'a11y.voiceIntro.opened',
    Content: VoiceSessionIntroSheetContent,
  },
  'ai-disclosure': {
    id: 'ai-disclosure',
    presentation: 'card',
    blocking: false,
    a11yAnnounceKey: 'a11y.aiDisclosure.opened',
    Content: AiDisclosureSheetContent,
  },
  'attachment-picker': {
    id: 'attachment-picker',
    presentation: 'sheet',
    blocking: false,
    a11yAnnounceKey: 'a11y.attachmentPicker.opened',
    Content: AttachmentPickerSheetContent,
  },
  'cartel-scanner': {
    id: 'cartel-scanner',
    presentation: 'fullscreen',
    blocking: false,
    a11yAnnounceKey: 'a11y.cartelScanner.opened',
    Content: CartelScannerSheetContent,
  },
};

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ResumableSession } from '@/features/chat/application/useResumableSession';
import { SuggestionCard } from '@/shared/ui/SuggestionCard';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

type AgeUnit = 'minutes' | 'hours' | 'days';

export const visitAge = (updatedAt: string, now: number): { unit: AgeUnit; count: number } => {
  const age = now - new Date(updatedAt).getTime();
  if (age >= DAY_MS) return { unit: 'days', count: Math.floor(age / DAY_MS) };
  if (age >= HOUR_MS) return { unit: 'hours', count: Math.floor(age / HOUR_MS) };
  return { unit: 'minutes', count: Math.max(1, Math.floor(age / MINUTE_MS) || 1) };
};

interface ConversationResumptionBannerProps {
  readonly session: ResumableSession;
  readonly onResume: (sessionId: string) => void;
  readonly onDismiss: () => void;
}

export const ConversationResumptionBanner = ({
  session,
  onResume,
  onDismiss,
}: ConversationResumptionBannerProps) => {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const { id, lastArtworkTitle: title, museumName } = session;
  const { unit, count } = visitAge(session.updatedAt, now);
  const timeAgo = t(`chat.resumption.time_ago.${unit}`, { count });

  return (
    <SuggestionCard
      name="conversation-resumption"
      icon="time-outline"
      title={
        title
          ? t('chat.resumption.title_with_artwork', { title })
          : t('chat.resumption.title_fallback')
      }
      subtitle={
        museumName
          ? t('chat.resumption.subtitle_with_museum', { museumName, timeAgo })
          : t('chat.resumption.subtitle_no_museum', { timeAgo })
      }
      label={
        title && museumName
          ? t('chat.resumption.a11y_label_with_artwork', { title, museumName })
          : t('chat.resumption.a11y_label_fallback')
      }
      hint={t('chat.resumption.a11y_hint')}
      dismissLabel={t('chat.resumption.a11y_dismiss')}
      onPress={() => {
        onResume(id);
      }}
      onDismiss={onDismiss}
    />
  );
};

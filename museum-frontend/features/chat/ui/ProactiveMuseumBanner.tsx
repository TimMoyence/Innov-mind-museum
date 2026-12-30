import { useTranslation } from 'react-i18next';

import type { ProactiveMuseum } from '@/features/chat/application/useProactiveMuseumSuggestion';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { SuggestionCard } from '@/shared/ui/SuggestionCard';

const SURE_CONFIDENCE = 0.8;

interface ProactiveMuseumBannerProps {
  readonly museum: ProactiveMuseum;
  readonly onStart: (museum: ProactiveMuseum) => void;
  readonly onDismiss: () => void;
  readonly onChooseAnother: () => void;
}

export const ProactiveMuseumBanner = ({
  museum,
  onStart,
  onDismiss,
  onChooseAnother,
}: ProactiveMuseumBannerProps) => {
  const { t } = useTranslation();
  const museumName = museum.name;
  const isSure = museum.confidence > SURE_CONFIDENCE;

  return (
    <SuggestionCard
      name="proactive-museum"
      icon={isSure ? 'location' : 'location-outline'}
      title={
        isSure
          ? t('chat.proactive_museum.title', { museumName })
          : t('chat.proactive.confirm_sheet.title', { museumName })
      }
      subtitle={
        isSure ? t('chat.proactive_museum.subtitle') : t('chat.proactive.confirm_sheet.body')
      }
      label={t('chat.proactive_museum.cta_a11y_label', { museumName })}
      hint={t('chat.proactive_museum.cta_a11y_hint')}
      dismissLabel={t('chat.proactive_museum.a11y_dismiss')}
      onPress={() => {
        onStart(museum);
      }}
      onDismiss={onDismiss}
    >
      {isSure ? null : (
        <LiquidButton
          variant="secondary"
          label={t('chat.proactive.confirm_sheet.choose_another')}
          onPress={onChooseAnother}
        />
      )}
    </SuggestionCard>
  );
};

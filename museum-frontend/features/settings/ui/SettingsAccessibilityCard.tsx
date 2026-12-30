import { useTranslation } from 'react-i18next';

import { useAudioDescriptionMode } from '@/features/settings/application/useAudioDescriptionMode';
import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import { GlassCard } from '@/shared/ui/GlassCard';
import { SwitchRow } from '@/shared/ui/SwitchRow';

export const SettingsAccessibilityCard = () => {
  const { t } = useTranslation();
  const { enabled, isLoading, toggle } = useAudioDescriptionMode();
  const { refusal, track } = useLatestSaveOutcome();

  return (
    <GlassCard title={t('settings.accessibility')}>
      <SwitchRow
        label={t('settings.audio_description')}
        hint={t('settings.audio_description_hint')}
        value={enabled}
        onChange={() => void track(toggle())}
        isBusy={isLoading}
      />
      <SaveRefusalNotice refusal={refusal} />
    </GlassCard>
  );
};

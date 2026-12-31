import { useTranslation } from 'react-i18next';

import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import { useMemoryPreference } from '@/features/settings/application/useMemoryPreference';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import { GlassCard } from '@/shared/ui/GlassCard';
import { SwitchRow } from '@/shared/ui/SwitchRow';

export const SettingsPrivacyCard = () => {
  const { t } = useTranslation();
  const { enabled, isLoading, toggle } = useMemoryPreference();
  const { refusal, track } = useLatestSaveOutcome();

  return (
    <GlassCard>
      <SwitchRow
        label={t('settings.ai_memory')}
        hint={t('settings.ai_memory_hint')}
        value={enabled}
        onChange={(value) => void track(toggle(value))}
        isBusy={isLoading}
      />
      <SaveRefusalNotice refusal={refusal} />
    </GlassCard>
  );
};

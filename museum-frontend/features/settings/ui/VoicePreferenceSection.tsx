import { useTranslation } from 'react-i18next';

import { useUpdateTtsVoice } from '@/features/settings/application/useUpdateTtsVoice';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import { TTS_VOICES, type TtsVoice } from '@/features/settings/voice-catalog';
import { ChoicePills } from '@/shared/ui/ChoicePills';
import { GlassCard } from '@/shared/ui/GlassCard';

const DEFAULT = 'default';

export const VoicePreferenceSection = ({ currentVoice }: { currentVoice: TtsVoice | null }) => {
  const { t } = useTranslation();
  const { mutate, error, isPending, variables } = useUpdateTtsVoice();

  return (
    <GlassCard title={t('settings.voice.sectionTitle')}>
      <ChoicePills
        choices={[
          { value: DEFAULT, label: t('settings.voice.useDefault') },
          ...TTS_VOICES.map((voice) => ({
            value: voice,
            label: voice.charAt(0).toUpperCase() + voice.slice(1),
          })),
        ]}
        selected={(isPending ? variables : currentVoice) ?? DEFAULT}
        onSelect={(voice) => {
          mutate(voice === DEFAULT ? null : voice);
        }}
      />
      <SaveRefusalNotice refusal={error} />
    </GlassCard>
  );
};

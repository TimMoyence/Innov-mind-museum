import { useTranslation } from 'react-i18next';

import { SheetChoice, SheetMenu } from '@/features/chat/ui/SheetMenu';
import { useAudioDescriptionMode } from '@/features/settings/application/useAudioDescriptionMode';
import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';

export interface ChatMenuParams {
  onSummary?: () => void;
  onAboutAi: () => void;
}

export const ChatMenuSheetContent = ({
  onSummary,
  onAboutAi,
  close,
}: ChatMenuParams & { close: () => void }) => {
  const { t } = useTranslation();
  const { enabled, isLoading, toggle } = useAudioDescriptionMode();
  const { refusal, track } = useLatestSaveOutcome();

  return (
    <SheetMenu close={close}>
      <SheetChoice
        icon="volume-high-outline"
        label={t('chat.menu.read_aloud')}
        role="switch"
        isChecked={enabled}
        isDisabled={isLoading}
        onPress={() => void track(toggle())}
      />
      <SaveRefusalNotice refusal={refusal} />
      {onSummary ? (
        <SheetChoice
          icon="document-text-outline"
          label={t('visitSummary.visitSummary')}
          onPress={onSummary}
        />
      ) : null}
      <SheetChoice
        icon="information-circle-outline"
        label={t('voice.disclosure.modalTitle')}
        onPress={onAboutAi}
      />
    </SheetMenu>
  );
};

import { useTranslation } from 'react-i18next';

import type { MessageFeedback } from '@/features/chat/application/useMessageFeedback';
import { SheetChoice, SheetMenu } from '@/features/chat/ui/SheetMenu';

export interface MessageMenuParams {
  feedback: MessageFeedback | null;
  onFeedback: (value: MessageFeedback) => void;
  onReport: () => void;
}

interface MessageContextMenuSheetContentProps extends MessageMenuParams {
  close: () => void;
}

export const MessageContextMenuSheetContent = ({
  feedback,
  onFeedback,
  onReport,
  close,
}: MessageContextMenuSheetContentProps) => {
  const { t } = useTranslation();

  const verdict = (value: MessageFeedback, label: string, icon: 'thumbs-up' | 'thumbs-down') => (
    <SheetChoice
      icon={feedback === value ? icon : `${icon}-outline`}
      label={label}
      role="checkbox"
      isChecked={feedback === value}
      onPress={() => {
        onFeedback(value);
        close();
      }}
    />
  );

  return (
    <SheetMenu close={close}>
      {verdict('positive', t('messageMenu.like'), 'thumbs-up')}
      {verdict('negative', t('messageMenu.dislike'), 'thumbs-down')}
      <SheetChoice
        icon="flag-outline"
        label={t('messageMenu.report')}
        onPress={() => {
          onReport();
          close();
        }}
      />
    </SheetMenu>
  );
};

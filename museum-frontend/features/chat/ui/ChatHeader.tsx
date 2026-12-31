import { useTranslation } from 'react-i18next';

import { RoundButton } from '@/shared/ui/RoundButton';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';

interface ChatHeaderProps {
  sessionTitle: string | null;
  isClosing: boolean;
  onClose: () => void;
  onOpenMenu: () => void;
}

export function ChatHeader({ sessionTitle, isClosing, onClose, onOpenMenu }: ChatHeaderProps) {
  const { t } = useTranslation();

  return (
    <ScreenHeader
      testID="chat"
      title={sessionTitle ?? t('chat.fallback_title')}
      subtitle={t('chat.assistant_label')}
      backLabel={t('a11y.chat.close')}
      isBackDisabled={isClosing}
      onBack={onClose}
      action={
        <RoundButton
          testID="chat-menu-button"
          icon="ellipsis-horizontal"
          label={t('chat.menu.open')}
          onPress={onOpenMenu}
        />
      }
    />
  );
}

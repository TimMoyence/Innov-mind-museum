import { useTranslation } from 'react-i18next';

import { OfflineMapsSettings } from '@/features/settings/ui/OfflineMapsSettings';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';

export default function OfflineMapsScreen() {
  const { t } = useTranslation();

  return (
    <LiquidScreen title={t('offlineMaps.title')} scroll>
      <OfflineMapsSettings />
    </LiquidScreen>
  );
}

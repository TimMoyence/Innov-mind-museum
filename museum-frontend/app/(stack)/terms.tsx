import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { TERMS_OF_SERVICE_CONTENT } from '@/features/legal/termsOfServiceContent';
import { LegalSections } from '@/features/legal/ui/LegalSections';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { TextLines } from '@/shared/ui/TextLines';
import { useTheme } from '@/shared/ui/ThemeContext';

export default function TermsScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <LiquidScreen title={TERMS_OF_SERVICE_CONTENT.title} scroll>
      <TextLines
        lines={[
          t('terms.version_note', {
            version: TERMS_OF_SERVICE_CONTENT.version,
            lastUpdated: TERMS_OF_SERVICE_CONTENT.lastUpdated,
          }),
        ]}
        style={{ color: theme.textSecondary }}
      />
      <LegalSections sections={TERMS_OF_SERVICE_CONTENT.sections} />
      <LiquidButton
        label={t('terms.privacy_policy')}
        accessibilityLabel={t('a11y.terms.privacy_policy')}
        onPress={() => {
          router.push('/(stack)/privacy');
        }}
      />
    </LiquidScreen>
  );
}

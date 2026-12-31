import { StyleSheet, Text } from 'react-native';
import { Trans, useTranslation } from 'react-i18next';

import { Checkbox } from '@/shared/ui/Checkbox';
import { useTheme } from '@/shared/ui/ThemeContext';

interface GdprConsentCheckboxProps {
  accepted: boolean;
  onToggle: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
}

export function GdprConsentCheckbox({
  accepted,
  onToggle,
  onOpenTerms,
  onOpenPrivacy,
}: GdprConsentCheckboxProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const link = (onPress: () => void, label: string) => (
    <Text
      style={[styles.link, { color: theme.primary }]}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
    />
  );

  return (
    <Checkbox
      checked={accepted}
      onToggle={onToggle}
      label={t('a11y.auth.gdpr_checkbox')}
      boxTestID="gdpr-consent-checkbox"
    >
      <Trans
        i18nKey="auth.agree_terms_rich"
        components={{
          terms: link(onOpenTerms, t('a11y.auth.terms_link')),
          privacy: link(onOpenPrivacy, t('a11y.auth.privacy_link')),
        }}
      />
    </Checkbox>
  );
}

const styles = StyleSheet.create({ link: { fontWeight: '600' } });

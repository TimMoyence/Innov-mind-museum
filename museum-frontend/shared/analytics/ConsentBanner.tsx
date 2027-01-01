import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useAnalyticsConsent } from '@/shared/analytics/useAnalyticsConsent';
import { forceOpaque } from '@/shared/ui/colorUtils';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { SheetText, SheetTitle } from '@/shared/ui/Sheet';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

export function ConsentBanner(): React.ReactElement | null {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { status, grant, decline } = useAnalyticsConsent();

  if (status !== 'unset') return null;

  return (
    <View
      style={[
        styles.banner,
        {
          bottom: Math.max(insets.bottom + space['2'], space['6']),
          backgroundColor: forceOpaque(theme.cardBackground),
          borderColor: theme.cardBorder,
        },
      ]}
      accessibilityRole="alert"
      accessibilityLabel={t('paywall.analyticsConsent.title')}
      testID="analytics-consent-banner"
    >
      <SheetTitle>{t('paywall.analyticsConsent.title')}</SheetTitle>
      <SheetText>{t('paywall.analyticsConsent.description')}</SheetText>
      <View style={styles.actions}>
        <LiquidButton
          variant="secondary"
          label={t('paywall.analyticsConsent.optOut')}
          onPress={decline}
          testID="analytics-consent-decline"
        />
        <LiquidButton
          label={t('paywall.analyticsConsent.optIn')}
          onPress={grant}
          testID="analytics-consent-accept"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    start: semantic.screen.padding,
    end: semantic.screen.padding,
    gap: space['2'],
    padding: semantic.card.padding,
    borderRadius: semantic.card.radius,
    borderWidth: semantic.input.borderWidth,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space['2'],
  },
});

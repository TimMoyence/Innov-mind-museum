import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, fontSize } from '@/shared/ui/tokens';

interface BiometricLockScreenProps {
  biometricLabel: string;
  onUnlock: () => void;
  failed?: boolean;
}

export const BiometricLockScreen = ({
  biometricLabel,
  onUnlock,
  failed = false,
}: BiometricLockScreenProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.pageGradient[0] }]}>
      <Ionicons name="lock-closed-outline" size={64} color={theme.primary} />
      <Text style={[styles.title, { color: theme.textPrimary }]}>{t('biometric.lock_title')}</Text>
      <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
        {t('biometric.lock_subtitle')}
      </Text>

      <LiquidButton
        label={failed ? t('biometric.retry') : `${t('biometric.unlock')} ${biometricLabel}`}
        accessibilityLabel={t('biometric.unlock')}
        onPress={onUnlock}
      />

      {failed ? (
        <Text style={[styles.failedText, { color: theme.error }]}>{t('biometric.failed')}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space['8'],
    gap: semantic.screen.gap,
  },
  title: {
    fontSize: fontSize['2xl'],
    fontWeight: '700',
    marginTop: semantic.screen.padding,
  },
  subtitle: {
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  failedText: {
    marginTop: space['2'],
    fontSize: semantic.form.labelSize,
  },
});

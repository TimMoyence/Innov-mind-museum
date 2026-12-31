import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Control } from 'react-hook-form';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';

import { authStyles as styles } from './authStyles';
import type { AuthFormValues } from './authFormSchema';
import { CredentialFields } from './CredentialFields';

interface LoginFormProps {
  control: Control<AuthFormValues>;
  isLoading: boolean;
  isSocialLoading: boolean;
  onForgotPassword: () => void;
  onSubmit: () => void;
}

export function LoginForm({
  control,
  isLoading,
  isSocialLoading,
  onForgotPassword,
  onSubmit,
}: LoginFormProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const disabled = isLoading || isSocialLoading;

  return (
    <>
      <CredentialFields control={control} passwordVariant="password" />

      <Pressable
        style={styles.forgotPasswordButton}
        onPress={onForgotPassword}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.auth.forgot_password')}
        accessibilityHint={t('a11y.auth.forgot_password_hint')}
      >
        <Text style={[styles.forgotPasswordText, { color: theme.primary }]}>
          {t('auth.forgot_password')}
        </Text>
      </Pressable>

      <LiquidButton
        label={t('auth.log_in')}
        onPress={onSubmit}
        loading={isLoading}
        disabled={disabled}
        accessibilityLabel={t('a11y.auth.login_button')}
        testID="auth-submit"
      />
    </>
  );
}

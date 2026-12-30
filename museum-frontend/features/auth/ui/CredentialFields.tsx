import { useTranslation } from 'react-i18next';
import type { Control } from 'react-hook-form';

import { AuthField } from './AuthField';
import type { AuthFormValues } from './authFormSchema';

interface CredentialFieldsProps {
  control: Control<AuthFormValues>;
  passwordVariant: 'password' | 'password-new';
}

export function CredentialFields({ control, passwordVariant }: CredentialFieldsProps) {
  const { t } = useTranslation();

  return (
    <>
      <AuthField
        control={control}
        name="email"
        icon="mail-outline"
        placeholder={t('auth.email')}
        variant="email"
        testID="email-input"
        accessibilityLabel={t('a11y.auth.email_input')}
        errorTestID="auth-email-error"
      />

      <AuthField
        control={control}
        name="password"
        icon="lock-closed-outline"
        placeholder={t('auth.password')}
        variant={passwordVariant}
        testID="password-input"
        accessibilityLabel={t('a11y.auth.password_input')}
        errorTestID="auth-password-error"
      />
    </>
  );
}

import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { authService } from '@/features/auth/infrastructure/authApi';
import { AUTH_ROUTE } from '@/features/auth/routes';
import { AuthOutcome } from '@/features/auth/ui/AuthOutcome';
import { NewPasswordForm } from '@/features/auth/ui/NewPasswordForm';
import { reportError } from '@/shared/observability/errorReporting';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [isSuccess, setIsSuccess] = useState(false);

  if (!token || isSuccess) {
    return (
      <AuthOutcome
        title={t('reset_password.title')}
        iconName={isSuccess ? 'checkmark-circle' : 'link'}
        isSuccess={isSuccess}
        message={isSuccess ? t('reset_password.success') : t('reset_password.invalidToken')}
        messageTestID={isSuccess ? 'reset-password-success' : undefined}
        action={{
          testID: 'reset-password-cta',
          label: t('reset_password.cta_login'),
          onPress: () => {
            router.replace(AUTH_ROUTE);
          },
        }}
      />
    );
  }

  return (
    <LiquidScreen title={t('reset_password.title')} scroll>
      <NewPasswordForm
        copy="reset_password"
        onSave={async (password) => {
          await authService.resetPassword(token, password);
          setIsSuccess(true);
        }}
        describeError={(error) => {
          reportError(error, { feature: 'reset-password' });
          return t('reset_password.error');
        }}
      />
    </LiquidScreen>
  );
}

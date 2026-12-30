import { useState } from 'react';
import { charCount, clampChars, TEXT_LIMITS } from '@musaium/shared/validation';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { authService } from '@/features/auth/infrastructure/authApi';
import { AUTH_ROUTE } from '@/features/auth/routes';
import { AuthOutcome } from '@/features/auth/ui/AuthOutcome';
import { reportError } from '@/shared/observability/errorReporting';
import { FormInput } from '@/shared/ui/FormInput';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token?: string }>();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const onSubmit = async () => {
    setError(null);

    if (charCount(newPassword) < TEXT_LIMITS.password.min) {
      setError(t('reset_password.error_short', { min: TEXT_LIMITS.password.min }));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t('reset_password.error_mismatch'));
      return;
    }

    setIsSubmitting(true);
    try {
      await authService.resetPassword(token, newPassword);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsSuccess(true);
    } catch (err) {
      reportError(err, { feature: 'reset-password' });
      setError(t('reset_password.error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LiquidScreen title={t('reset_password.title')} scroll>
      <GlassCard>
        <FormInput
          testID="reset-password-new"
          label={t('reset_password.new')}
          icon="key-outline"
          variant="password-new"
          value={newPassword}
          onChangeText={(text) => {
            setNewPassword(clampChars(text, TEXT_LIMITS.password.max));
          }}
        />
        <FormInput
          testID="reset-password-confirm"
          label={t('reset_password.confirm')}
          icon="key-outline"
          variant="password-new"
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(clampChars(text, TEXT_LIMITS.password.max));
          }}
          error={error ?? undefined}
        />
        <LiquidButton
          testID="reset-password-submit"
          label={t('reset_password.submit')}
          loading={isSubmitting}
          onPress={onSubmit}
        />
      </GlassCard>
    </LiquidScreen>
  );
}

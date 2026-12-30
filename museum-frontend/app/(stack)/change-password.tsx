import { useState } from 'react';
import { charCount, clampChars, TEXT_LIMITS } from '@musaium/shared/validation';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { authService } from '@/features/auth/infrastructure/authApi';
import { getErrorMessage } from '@/shared/lib/errors';
import { FormInput } from '@/shared/ui/FormInput';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';

export default function ChangePasswordScreen() {
  const { t } = useTranslation();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);

    if (charCount(newPassword) < TEXT_LIMITS.password.min) {
      setError(t('change_password.error_short', { min: TEXT_LIMITS.password.min }));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t('change_password.error_mismatch'));
      return;
    }

    setIsSubmitting(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(t('change_password.success'), '', [
        {
          text: t('common.dismiss'),
          onPress: () => {
            router.back();
          },
        },
      ]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LiquidScreen title={t('change_password.title')} scroll>
      <GlassCard>
        <FormInput
          label={t('change_password.current')}
          icon="lock-closed-outline"
          variant="password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
        />
        <FormInput
          label={t('change_password.new')}
          icon="key-outline"
          variant="password-new"
          value={newPassword}
          onChangeText={(text) => {
            setNewPassword(clampChars(text, TEXT_LIMITS.password.max));
          }}
        />
        <FormInput
          label={t('change_password.confirm')}
          icon="key-outline"
          variant="password-new"
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(clampChars(text, TEXT_LIMITS.password.max));
          }}
          error={error ?? undefined}
        />
        <LiquidButton
          label={t('change_password.submit')}
          loading={isSubmitting}
          disabled={!currentPassword || !newPassword || !confirmPassword}
          onPress={onSubmit}
        />
      </GlassCard>
    </LiquidScreen>
  );
}

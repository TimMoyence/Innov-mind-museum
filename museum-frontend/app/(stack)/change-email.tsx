import { useState } from 'react';
import { Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { authService } from '@/features/auth/infrastructure/authApi';
import { getPasswordCheckMessage } from '@/shared/lib/errors';
import { FormInput } from '@/shared/ui/FormInput';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';

export default function ChangeEmailScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const onSubmit = async () => {
    setError(null);

    setIsSubmitting(true);
    try {
      await authService.changeEmail(newEmail, password);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSuccess(true);
    } catch (err) {
      setError(getPasswordCheckMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LiquidScreen title={t('change_email.title')} scroll>
      <GlassCard>
        {success ? (
          <Text style={{ color: theme.textPrimary }} accessibilityLiveRegion="polite">
            {t('change_email.success')}
          </Text>
        ) : (
          <>
            <FormInput
              label={t('change_email.new_email')}
              icon="mail-outline"
              variant="email"
              value={newEmail}
              onChangeText={setNewEmail}
            />
            <FormInput
              label={t('change_email.password')}
              icon="lock-closed-outline"
              variant="password"
              value={password}
              onChangeText={setPassword}
              error={error ?? undefined}
            />
            <LiquidButton
              label={t('change_email.submit')}
              loading={isSubmitting}
              disabled={!newEmail || !password}
              onPress={onSubmit}
            />
          </>
        )}
      </GlassCard>
    </LiquidScreen>
  );
}

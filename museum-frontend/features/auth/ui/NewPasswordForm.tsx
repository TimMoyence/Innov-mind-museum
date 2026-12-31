import { useState, type ReactNode } from 'react';
import { charCount, clampChars, TEXT_LIMITS } from '@musaium/shared/validation';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { FormInput } from '@/shared/ui/FormInput';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';

interface NewPasswordFormProps {
  readonly copy: 'change_password' | 'reset_password';
  readonly onSave: (password: string) => Promise<void>;
  readonly describeError: (error: unknown) => string;
  readonly isDisabled?: boolean;
  readonly children?: ReactNode;
}

const { min, max } = TEXT_LIMITS.password;

export const NewPasswordForm = ({
  copy,
  onSave,
  describeError,
  isDisabled = false,
  children,
}: NewPasswordFormProps) => {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const testID = copy.replace('_', '-');

  const save = async () => {
    if (charCount(password) < min) {
      setError(t(`${copy}.error_short`, { min }));
      return;
    }
    if (password !== confirmation) {
      setError(t(`${copy}.error_mismatch`));
      return;
    }
    setError(undefined);
    setIsSaving(true);
    try {
      await onSave(password);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <GlassCard>
      {children}
      <FormInput
        testID={`${testID}-new`}
        label={t(`${copy}.new`)}
        icon="key-outline"
        variant="password-new"
        value={password}
        onChangeText={(text) => {
          setPassword(clampChars(text, max));
        }}
      />
      <FormInput
        testID={`${testID}-confirm`}
        label={t(`${copy}.confirm`)}
        icon="key-outline"
        variant="password-new"
        value={confirmation}
        onChangeText={(text) => {
          setConfirmation(clampChars(text, max));
        }}
        error={error}
      />
      <LiquidButton
        testID={`${testID}-submit`}
        label={t(`${copy}.submit`)}
        loading={isSaving}
        disabled={isDisabled || !password || !confirmation}
        onPress={save}
      />
    </GlassCard>
  );
};

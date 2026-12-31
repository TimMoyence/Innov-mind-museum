import { useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { authService } from '@/features/auth/infrastructure/authApi';
import { NewPasswordForm } from '@/features/auth/ui/NewPasswordForm';
import { getPasswordCheckMessage } from '@/shared/lib/errors';
import { FormInput } from '@/shared/ui/FormInput';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';

export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState('');

  const changePassword = async (password: string) => {
    await authService.changePassword(currentPassword, password);
    Alert.alert(t('change_password.success'), '', [
      {
        text: t('common.dismiss'),
        onPress: () => {
          router.back();
        },
      },
    ]);
  };

  return (
    <LiquidScreen title={t('change_password.title')} scroll>
      <NewPasswordForm
        copy="change_password"
        onSave={changePassword}
        describeError={getPasswordCheckMessage}
        isDisabled={!currentPassword}
      >
        <FormInput
          label={t('change_password.current')}
          icon="lock-closed-outline"
          variant="password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
        />
      </NewPasswordForm>
    </LiquidScreen>
  );
}

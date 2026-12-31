import { useState } from 'react';
import { Alert, Share } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { useAuth, authService } from '@/features/auth';
import { HOME_ROUTE } from '@/features/auth/routes';
import { eraseVisit } from '@/features/conversation/application/eraseVisit';
import { getErrorMessage } from '@/shared/lib/errors';

export function useSettingsActions() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const onToggleBiometric = async (
    value: boolean,
    enable: () => Promise<unknown>,
    disable: () => Promise<unknown>,
  ) => {
    if (value) {
      await enable();
    } else {
      await disable();
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const onExportData = async () => {
    setIsExporting(true);
    try {
      const data = await authService.exportData();
      await Share.share({ message: JSON.stringify(data, null, 2) });
    } catch (error) {
      Alert.alert(t('common.error'), getErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  const onLogout = async () => {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  };

  const onEraseVisit = () => {
    Alert.alert(t('guest.erase_visit'), t('guest.erase_visit_body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          setIsErasing(true);
          eraseVisit()
            .then(() => {
              router.dismissTo(HOME_ROUTE);
            })
            .catch((error: unknown) => {
              Alert.alert(t('common.error'), getErrorMessage(error));
            })
            .finally(() => {
              setIsErasing(false);
            });
        },
      },
    ]);
  };

  const onDeleteAccount = () => {
    Alert.alert(t('settings.delete_confirm_title'), t('settings.delete_confirm_body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setIsDeletingAccount(true);
            try {
              await authService.deleteAccount();
              await logout();
            } catch (error) {
              Alert.alert(t('common.error'), getErrorMessage(error));
            } finally {
              setIsDeletingAccount(false);
            }
          })();
        },
      },
    ]);
  };

  return {
    isSigningOut,
    isDeletingAccount,
    isErasing,
    isExporting,
    onToggleBiometric,
    onExportData,
    onLogout,
    onEraseVisit,
    onDeleteAccount,
  };
}

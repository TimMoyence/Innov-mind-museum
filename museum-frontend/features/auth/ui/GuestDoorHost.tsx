import { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/application/AuthContext';
import { closeGuestDoor, useGuestDoor } from '@/features/auth/application/guestDoor';
import { claimTrial, useSession } from '@/features/auth/application/session';
import { AUTH_ROUTE } from '@/features/auth/routes';
import { AiConsentSheetContent } from '@/features/chat/ui/AiConsentSheetContent';
import { useConnectivity } from '@/shared/infrastructure/connectivity/useConnectivity';
import { forceOpaque } from '@/shared/ui/colorUtils';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { Sheet, SheetHeader, SheetText } from '@/shared/ui/Sheet';
import { useTheme } from '@/shared/ui/ThemeContext';

const close = () => {
  closeGuestDoor();
};

const signIn = () => {
  closeGuestDoor();
  router.push(AUTH_ROUTE);
};

export const goToRegistration = (): void => {
  closeGuestDoor({ isRegistering: true });
  router.push(AUTH_ROUTE);
};

const useTrialClaim = () => {
  const { isBiometricLocked } = useAuth();
  const { isOnline } = useConnectivity();
  const isClaimPending = useSession((session) => session.isClaimPending);

  useEffect(() => {
    if (isClaimPending && isOnline && !isBiometricLocked) void claimTrial();
  }, [isClaimPending, isOnline, isBiometricLocked]);
};

export const GuestDoorHost = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { reason, enter } = useGuestDoor();
  useTrialClaim();

  if (reason === null) return null;

  if (reason === 'consent') {
    return (
      <Modal visible animationType="slide" onRequestClose={close}>
        <View style={[styles.page, { backgroundColor: forceOpaque(theme.cardBackground) }]}>
          <AiConsentSheetContent
            visitor={{ onClose: close, onSignIn: signIn }}
            close={close}
            onAccept={(scopes = []) => enter?.(scopes)}
            onPrivacy={() => {
              closeGuestDoor();
              router.push('/(stack)/privacy');
            }}
          />
        </View>
      </Modal>
    );
  }

  return (
    <Sheet visible onClose={close} testID="guest-door">
      <SheetHeader
        title={t(`guest.${reason}_title`)}
        closeLabel={t('paywall.dismiss')}
        onClose={close}
        closeTestID="guest-door-close"
      />
      {reason === 'limit' ? <SheetText>{t('guest.limit_body')}</SheetText> : null}
      <LiquidButton label={t('guest.create_account')} onPress={goToRegistration} size="lg" />
    </Sheet>
  );
};

const styles = StyleSheet.create({ page: { flex: 1 } });

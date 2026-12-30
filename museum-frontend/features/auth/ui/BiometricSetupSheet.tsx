import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { Sheet, SheetText, SheetTitle } from '@/shared/ui/Sheet';
import { useTheme } from '@/shared/ui/ThemeContext';
import { radius } from '@/shared/ui/tokens';

interface BiometricSetupSheetProps {
  visible: boolean;
  biometricLabel: string;
  onActivate: () => Promise<void>;
  onSkip: () => void;
}

export function BiometricSetupSheet({
  visible,
  biometricLabel,
  onActivate,
  onSkip,
}: BiometricSetupSheetProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isActivating, setIsActivating] = useState(false);
  const isFace = biometricLabel.toLowerCase().includes('face');

  const activate = async () => {
    setIsActivating(true);
    try {
      await onActivate();
    } finally {
      setIsActivating(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onSkip}>
      <View style={[styles.icon, { backgroundColor: theme.primaryTint }]}>
        <Ionicons name={isFace ? 'scan-outline' : 'finger-print'} size={32} color={theme.primary} />
      </View>
      <SheetTitle>
        {t('auth.biometric_setup.title', {
          defaultValue: `Activer ${biometricLabel} ?`,
          method: biometricLabel,
        })}
      </SheetTitle>
      <SheetText>
        {t('auth.biometric_setup.description', {
          defaultValue: 'Connectez-vous plus rapidement la prochaine fois.',
        })}
      </SheetText>
      <LiquidButton
        label={t('auth.biometric_setup.activate', { defaultValue: 'Activer' })}
        onPress={activate}
        loading={isActivating}
        testID="biometric-setup-activate"
      />
      <LiquidButton
        label={t('auth.biometric_setup.later', { defaultValue: 'Plus tard' })}
        onPress={onSkip}
        variant="secondary"
        testID="biometric-setup-skip"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  icon: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: radius['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});

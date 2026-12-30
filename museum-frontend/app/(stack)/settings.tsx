import { Share } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useBiometricAuth } from '@/features/auth/application/useBiometricAuth';
import { useMe } from '@/features/auth/application/useMe';
import { useRuntimeSettings } from '@/features/settings/application/useRuntimeSettings';
import { useSettingsActions } from '@/features/settings/application/useSettingsActions';
import { CurrentPreferencesCard } from '@/features/settings/ui/CurrentPreferencesCard';
import { SettingsThemeCard } from '@/features/settings/ui/SettingsThemeCard';
import { SettingsSecurityCard } from '@/features/settings/ui/SettingsSecurityCard';
import { SettingsAiConsentCard } from '@/features/settings/ui/SettingsAiConsentCard';
import { SettingsPrivacyCard } from '@/features/settings/ui/SettingsPrivacyCard';
import { SettingsAccessibilityCard } from '@/features/settings/ui/SettingsAccessibilityCard';
import { DataModeSettingsSection } from '@/features/settings/ui/DataModeSettingsSection';
import { SettingsComplianceLinks } from '@/features/settings/ui/SettingsComplianceLinks';
import { SettingsDangerZone } from '@/features/settings/ui/SettingsDangerZone';
import { VoicePreferenceSection } from '@/features/settings/ui/VoicePreferenceSection';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { TextLines } from '@/shared/ui/TextLines';
import { useTheme } from '@/shared/ui/ThemeContext';

const APP_SHARE_URL = 'https://musaium.com';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { locale, museumMode, guideLevel, isLoading: isLoadingPrefs } = useRuntimeSettings();
  const { data: profile } = useMe();
  const { theme, mode, setMode } = useTheme();
  const biometric = useBiometricAuth();
  const {
    isSigningOut,
    isDeletingAccount,
    isExporting,
    onToggleBiometric,
    onExportData,
    onLogout,
    onDeleteAccount,
  } = useSettingsActions();

  const open = (path: Href) => {
    router.push(path);
  };

  return (
    <LiquidScreen title={t('settings.title')} scroll>
      <SettingsThemeCard mode={mode} onSetMode={setMode} />

      <SettingsSecurityCard
        biometricAvailable={biometric.isAvailable}
        biometricEnabled={biometric.isEnabled}
        biometricLabel={biometric.biometricLabel}
        isBiometricChecking={biometric.isChecking}
        onToggleBiometric={(v) => void onToggleBiometric(v, biometric.enable, biometric.disable)}
      />

      <CurrentPreferencesCard
        locale={locale}
        museumMode={museumMode}
        guideLevel={guideLevel}
        isLoading={isLoadingPrefs}
        onOpenPreferences={() => {
          open('/(stack)/preferences');
        }}
      />

      <GlassCard title={t('settings.guided_experience_title')}>
        <TextLines
          lines={[t('settings.guided_experience_subtitle')]}
          style={{ color: theme.textSecondary }}
        />
        <LiquidButton
          variant="secondary"
          label={t('settings.guided_mode_info')}
          accessibilityLabel={t('a11y.settings.guided_mode')}
          onPress={() => {
            open('/(stack)/guided-museum-mode');
          }}
        />
        <LiquidButton
          variant="secondary"
          label={t('offlineMaps.open_cta')}
          accessibilityLabel={t('offlineMaps.title')}
          onPress={() => {
            open('/(stack)/offline-maps');
          }}
        />
      </GlassCard>

      <SettingsPrivacyCard />
      <SettingsAiConsentCard />
      <SettingsAccessibilityCard />
      <VoicePreferenceSection currentVoice={profile?.user.ttsVoice ?? null} />
      <DataModeSettingsSection />

      <SettingsComplianceLinks
        onNavigate={open}
        onExportData={() => void onExportData()}
        isExporting={isExporting}
      />

      <LiquidButton
        testID="settings-invite-friend"
        variant="secondary"
        iconName="person-add-outline"
        label={t('settings.inviteFriend')}
        onPress={() => {
          void Share.share({ message: t('settings.inviteMessage'), url: APP_SHARE_URL });
        }}
      />
      <LiquidButton
        label={t('settings.rate_musaium')}
        accessibilityLabel={t('a11y.settings.rate_musaium')}
        onPress={() => {
          open('/(stack)/reviews');
        }}
      />

      <SettingsDangerZone onDeleteAccount={onDeleteAccount} isDeletingAccount={isDeletingAccount} />

      <LiquidButton
        variant="secondary"
        label={t('settings.sign_out')}
        accessibilityLabel={t('a11y.settings.sign_out')}
        accessibilityHint={t('a11y.settings.sign_out_hint')}
        loading={isSigningOut}
        onPress={onLogout}
      />
    </LiquidScreen>
  );
}

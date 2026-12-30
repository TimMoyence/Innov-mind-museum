import { Share, Text } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useBiometricAuth } from '@/features/auth/application/useBiometricAuth';
import { useMe } from '@/features/auth/application/useMe';
import { useRuntimeSettings } from '@/features/settings/application/useRuntimeSettings';
import { useSettingsActions } from '@/features/settings/application/useSettingsActions';
import { CurrentPreferencesCard } from '@/features/settings/ui/CurrentPreferencesCard';
import { DataModeSettingsSection } from '@/features/settings/ui/DataModeSettingsSection';
import { SettingsAccessibilityCard } from '@/features/settings/ui/SettingsAccessibilityCard';
import { SettingsAiConsentCard } from '@/features/settings/ui/SettingsAiConsentCard';
import { SettingsPrivacyCard } from '@/features/settings/ui/SettingsPrivacyCard';
import { VoicePreferenceSection } from '@/features/settings/ui/VoicePreferenceSection';
import { ChoicePills } from '@/shared/ui/ChoicePills';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { SwitchRow } from '@/shared/ui/SwitchRow';
import { useTheme } from '@/shared/ui/ThemeContext';

const APP_SHARE_URL = 'https://musaium.com';

type Page = Extract<Parameters<typeof router.push>[0], string>;

const PageLink = ({
  label,
  page,
  role = 'link',
}: {
  label: string;
  page: Page;
  role?: 'link' | 'button';
}) => (
  <LiquidButton
    variant="secondary"
    accessibilityRole={role}
    label={label}
    onPress={() => {
      router.push(page);
    }}
  />
);

export default function SettingsScreen() {
  const { t } = useTranslation();
  const preferences = useRuntimeSettings();
  const { data: profile } = useMe();
  const { theme, mode, setMode } = useTheme();
  const biometric = useBiometricAuth();
  const actions = useSettingsActions();

  return (
    <LiquidScreen title={t('settings.title')} scroll>
      <CurrentPreferencesCard
        {...preferences}
        onOpenPreferences={() => {
          router.push('/(stack)/preferences');
        }}
      />

      <GlassCard title={t('settings.appearance')}>
        <ChoicePills
          choices={[
            { value: 'system', label: t('settings.theme_system') },
            { value: 'light', label: t('settings.theme_light') },
            { value: 'dark', label: t('settings.theme_dark') },
          ]}
          selected={mode}
          onSelect={setMode}
        />
      </GlassCard>

      <VoicePreferenceSection currentVoice={profile?.user.ttsVoice ?? null} />
      <SettingsAccessibilityCard />
      <DataModeSettingsSection />
      <PageLink label={t('offlineMaps.title')} page="/(stack)/offline-maps" />

      <SettingsPrivacyCard />
      <SettingsAiConsentCard />

      <GlassCard title={t('settings.security')}>
        <SwitchRow
          label={t('settings.biometric_lock')}
          hint={biometric.isAvailable ? biometric.biometricLabel : t('biometric.not_available')}
          value={biometric.isEnabled}
          onChange={(value) =>
            void actions.onToggleBiometric(value, biometric.enable, biometric.disable)
          }
          isDisabled={!biometric.isAvailable || biometric.isChecking}
        />
        <PageLink
          role="button"
          label={t('settings.change_password')}
          page="/(stack)/change-password"
        />
        <PageLink role="button" label={t('settings.change_email')} page="/(stack)/change-email" />
      </GlassCard>

      <GlassCard title={t('settings.compliance_title')}>
        <PageLink label={t('settings.onboarding_help')} page="/(stack)/onboarding" />
        <PageLink label={t('settings.support')} page="/(stack)/support" />
        <PageLink label={t('settings.rate_musaium')} page="/(stack)/reviews" />
        <PageLink label={t('settings.terms_of_service')} page="/(stack)/terms" />
        <PageLink label={t('settings.privacy_short')} page="/(stack)/privacy" />
        <LiquidButton
          variant="secondary"
          label={t('settings.export_data')}
          loading={actions.isExporting}
          onPress={actions.onExportData}
        />
      </GlassCard>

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
        variant="secondary"
        label={t('settings.sign_out')}
        accessibilityHint={t('a11y.settings.sign_out_hint')}
        loading={actions.isSigningOut}
        onPress={actions.onLogout}
      />

      <GlassCard title={t('settings.danger_zone')}>
        <Text style={{ color: theme.textSecondary }}>{t('settings.danger_zone_desc')}</Text>
        <LiquidButton
          testID="settings-delete-account"
          variant="destructive"
          label={t('settings.delete_account')}
          accessibilityHint={t('a11y.settings.delete_account_hint')}
          loading={actions.isDeletingAccount}
          onPress={actions.onDeleteAccount}
        />
      </GlassCard>
    </LiquidScreen>
  );
}

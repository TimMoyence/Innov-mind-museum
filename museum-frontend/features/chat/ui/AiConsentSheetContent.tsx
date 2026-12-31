import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import {
  GEO_SCOPES,
  REQUIRED_CONSENT_SCOPE,
  THIRD_PARTY_AI_SCOPES,
  type ThirdPartyAiScope,
} from '@/features/chat/domain/consentScopes';
import { Checkbox } from '@/shared/ui/Checkbox';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { RoundButton } from '@/shared/ui/RoundButton';
import { SwitchRow } from '@/shared/ui/SwitchRow';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';

import { SheetPage } from './SheetPage';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface AiConsentSheetContentProps {
  close: () => void;
  onAccept?: (grantedScopes?: readonly ThirdPartyAiScope[]) => void;
  onPrivacy?: () => void;
  visitor?: { onClose: () => void; onSignIn: () => void };
}

const PROMISES = [
  ['only_content', 'checkmark-circle-outline'],
  ['no_personal_data', 'shield-checkmark-outline'],
  ['processing', 'lock-closed-outline'],
  ['revoke_anytime', 'settings-outline'],
] as const;

const SHARED_DATA = [
  ['text', 'chatbubble-outline'],
  ['image', 'image-outline'],
  ['audio', 'mic-outline'],
  ['profile', 'person-outline'],
] as const;

const PROVIDERS = (['openai', 'google'] as const).map((provider) => ({
  provider,
  rows: SHARED_DATA.map(([name, icon]) => ({
    scope: `third_party_ai_${name}_${provider}` as const,
    name,
    icon,
  })),
}));

const POSITIONS = [
  { scope: 'location_to_llm', name: 'location', icon: 'location-outline' },
  { scope: 'location_coarse_to_llm', name: 'location_coarse', icon: 'business-outline' },
] as const;

type Row = (typeof PROVIDERS)[number]['rows'][number] | (typeof POSITIONS)[number];

const Line = ({ icon, text, color }: { icon: IconName; text: string; color?: string }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.line}>
      <Ionicons name={icon} size={20} color={color ?? theme.primary} />
      <Text style={[styles.lineText, { color: theme.textSecondary }]}>{text}</Text>
    </View>
  );
};

const Body = ({ children }: { children: string }) => {
  const { theme } = useTheme();
  return <Text style={[styles.body, { color: theme.textSecondary }]}>{children}</Text>;
};

export const AiConsentSheetContent = ({
  close,
  onAccept,
  onPrivacy,
  visitor,
}: AiConsentSheetContentProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isManaging, setIsManaging] = useState(false);
  const [granted, setGranted] = useState<readonly ThirdPartyAiScope[]>([]);
  const [isOldEnough, setIsOldEnough] = useState(false);
  const isAgeMissing = visitor !== undefined && !isOldEnough;
  const canSave = granted.includes(REQUIRED_CONSENT_SCOPE);

  const accept = (scopes: readonly ThirdPartyAiScope[]) => {
    onAccept?.(THIRD_PARTY_AI_SCOPES.filter((scope) => scopes.includes(scope)));
    close();
  };

  const toggle = (scope: ThirdPartyAiScope, isGranted: boolean) => {
    const replaced = GEO_SCOPES.includes(scope) ? GEO_SCOPES : [scope];
    setGranted((current) => [
      ...current.filter((other) => !replaced.includes(other)),
      ...(isGranted ? [scope] : []),
    ]);
  };

  const privacyLink = (
    <Pressable onPress={onPrivacy} accessibilityRole="link" style={styles.privacy}>
      <Text style={[styles.privacyText, { color: theme.primary }]}>
        {t('consent.read_privacy')}
      </Text>
    </Pressable>
  );

  const switches = (rows: readonly Row[]) =>
    rows.map(({ scope, name, icon }) => (
      <SwitchRow
        key={scope}
        testID={`consent-switch-${scope}`}
        icon={icon}
        label={t(`consent.scope_${name}`)}
        badge={scope === REQUIRED_CONSENT_SCOPE ? t('consent.required_badge') : undefined}
        hint={t(`consent.scope_${name}_hint`)}
        value={granted.includes(scope)}
        onChange={(isGranted) => {
          toggle(scope, isGranted);
        }}
      />
    ));

  const ageBox = visitor ? (
    <Checkbox
      testID="guest-age"
      checked={isOldEnough}
      onToggle={() => {
        setIsOldEnough((current) => !current);
      }}
      label={t('guest.age')}
    />
  ) : null;

  if (!isManaging) {
    return (
      <SheetPage
        icon="sparkles"
        title={t('consent.title')}
        top={
          visitor ? (
            <View style={styles.close}>
              <RoundButton
                testID="guest-door-close"
                icon="close"
                label={t('paywall.dismiss')}
                onPress={visitor.onClose}
              />
            </View>
          ) : null
        }
        footer={
          <>
            {ageBox}
            <LiquidButton
              disabled={isAgeMissing}
              label={t('consent.accept_all')}
              onPress={() => {
                accept(THIRD_PARTY_AI_SCOPES.filter((scope) => scope !== 'location_coarse_to_llm'));
              }}
              size="lg"
            />
            <LiquidButton
              label={t('consent.manage_choices')}
              onPress={() => {
                setIsManaging(true);
              }}
              variant="secondary"
              size="lg"
            />
            {visitor ? (
              <LiquidButton
                testID="guest-sign-in"
                label={t('guest.have_account')}
                onPress={visitor.onSignIn}
                variant="secondary"
                size="lg"
              />
            ) : null}
          </>
        }
      >
        <Body>{t('consent.body')}</Body>
        <GlassCard>
          {PROMISES.map(([promise, icon]) => (
            <Line key={promise} icon={icon} text={t(`consent.summary_${promise}`)} />
          ))}
        </GlassCard>
        {privacyLink}
      </SheetPage>
    );
  }

  return (
    <SheetPage
      title={t('consent.manage_title')}
      top={
        <Pressable
          onPress={() => {
            setIsManaging(false);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('consent.back_to_summary')}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={20} color={theme.primary} />
          <Text style={[styles.backText, { color: theme.primary }]}>
            {t('consent.back_to_summary')}
          </Text>
        </Pressable>
      }
      footer={
        <>
          {ageBox}
          {canSave ? null : (
            <Line
              icon="alert-circle-outline"
              color={theme.textSecondary}
              text={t('consent.save_required_hint')}
            />
          )}
          <LiquidButton
            label={t('consent.save_and_continue')}
            onPress={() => {
              accept(granted);
            }}
            size="lg"
            disabled={!canSave || isAgeMissing}
          />
        </>
      }
    >
      <Body>{t('consent.manage_subtitle')}</Body>
      {PROVIDERS.map(({ provider, rows }) => (
        <GlassCard key={provider} title={t(`consent.provider_${provider}`)}>
          {switches(rows)}
        </GlassCard>
      ))}
      <GlassCard>{switches(POSITIONS)}</GlassCard>
      {privacyLink}
    </SheetPage>
  );
};

const styles = StyleSheet.create({
  body: {
    fontSize: fontSize['base-'],
    lineHeight: semantic.chat.iconSize,
    textAlign: 'center',
  },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space['2.5'] },
  lineText: { flex: 1, fontSize: fontSize.sm, lineHeight: semantic.modal.padding },
  close: { alignItems: 'flex-end' },
  privacy: { alignSelf: 'center' },
  privacyText: { fontSize: fontSize.sm, fontWeight: '600', textDecorationLine: 'underline' },
  back: { flexDirection: 'row', alignItems: 'center', gap: space['1'] },
  backText: { fontSize: fontSize.sm, fontWeight: '600' },
});

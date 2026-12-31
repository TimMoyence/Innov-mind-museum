import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { clearConsentAcceptedFlag } from '@/features/chat/application/useAiConsent';
import { consentApi, type ConsentListItem } from '@/features/chat/infrastructure/consentApi';
import { useLatestSaveOutcome } from '@/features/settings/application/useLatestSaveOutcome';
import { settleWrite } from '@/features/settings/infrastructure/accountPreference';
import { SaveRefusalNotice } from '@/features/settings/ui/SaveRefusalNotice';
import {
  GEO_SCOPES,
  REQUIRED_CONSENT_SCOPE,
  THIRD_PARTY_AI_SCOPES,
  type ThirdPartyAiScope,
} from '@/features/chat/domain/consentScopes';
import { getErrorMessage } from '@/shared/lib/errors';
import { formatAppDate } from '@/shared/lib/formatDate';
import { ErrorState } from '@/shared/ui/ErrorState';
import { GlassCard } from '@/shared/ui/GlassCard';
import { SwitchRow } from '@/shared/ui/SwitchRow';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

interface ScopeConsent {
  scope: ThirdPartyAiScope;
  granted: boolean;
  grantedAt: string | null;
}

const isThirdPartyAiScope = (scope: string): scope is ThirdPartyAiScope =>
  (THIRD_PARTY_AI_SCOPES as readonly string[]).includes(scope);

const scopeConsent = (scope: ThirdPartyAiScope, latest?: ConsentListItem): ScopeConsent => {
  const granted = latest?.revokedAt === null;
  return { scope, granted, grantedAt: granted ? latest.grantedAt : null };
};

export const SettingsAiConsentCard = () => {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();

  const [rows, setRows] = useState<readonly ScopeConsent[]>(() =>
    THIRD_PARTY_AI_SCOPES.map((scope) => scopeConsent(scope)),
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingScope, setPendingScope] = useState<ThirdPartyAiScope | null>(null);
  const { refusal, track } = useLatestSaveOutcome();

  const refresh = useCallback(
    () =>
      consentApi
        .list()
        .then((remote) => {
          const latestByScope = new Map<ThirdPartyAiScope, ConsentListItem>();
          for (const row of remote) {
            if (isThirdPartyAiScope(row.scope) && !latestByScope.has(row.scope)) {
              latestByScope.set(row.scope, row);
            }
          }
          setRows(
            THIRD_PARTY_AI_SCOPES.map((scope) => scopeConsent(scope, latestByScope.get(scope))),
          );
          setIsLoaded(true);
        })
        .catch((error: unknown) => {
          setLoadError(getErrorMessage(error));
        }),
    [],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const grantedOn = (row: ScopeConsent): string =>
    row.granted && row.grantedAt
      ? t('settings.ai_consent_granted_on', {
          date: formatAppDate(row.grantedAt, i18n.language, { dateStyle: 'medium' }),
        })
      : ' ';

  const onToggle = useCallback(
    async (scope: ThirdPartyAiScope, next: boolean) => {
      setPendingScope(scope);
      const previous = rows;
      const geoToRevoke =
        next && GEO_SCOPES.includes(scope)
          ? previous
              .filter((r) => r.scope !== scope && GEO_SCOPES.includes(r.scope) && r.granted)
              .map((r) => r.scope)
          : [];
      setRows((curr) =>
        curr.map((r) => {
          if (r.scope === scope) {
            return { ...r, granted: next, grantedAt: next ? new Date().toISOString() : null };
          }
          if (geoToRevoke.includes(r.scope)) {
            return { ...r, granted: false, grantedAt: null };
          }
          return r;
        }),
      );
      const writeOnServer = async (): Promise<void> => {
        if (next) {
          await consentApi.grant(scope);
          for (const other of geoToRevoke) {
            await consentApi.revoke(other);
          }
        } else {
          await consentApi.revoke(scope);
          if (scope === REQUIRED_CONSENT_SCOPE) {
            await clearConsentAcceptedFlag();
          }
        }
      };
      const refusal = await track(
        settleWrite(writeOnServer(), next ? 'consent.grant.settings' : 'consent.revoke.settings', {
          scope,
        }),
        scope,
      );
      if (refusal) setRows(previous);
      await refresh();
      setPendingScope((current) => (current === scope ? null : current));
    },
    [rows, refresh, track],
  );

  return (
    <GlassCard title={t('settings.ai_consent_title')}>
      <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
        {t('ai_disclosure.chat_footer')}
      </Text>
      <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
        {t('settings.ai_consent_hint')}
      </Text>

      {rows.map((row) => (
        <SwitchRow
          key={row.scope}
          label={t(`settings.ai_consent_scope.${row.scope}`)}
          hint={grantedOn(row)}
          value={row.granted}
          onChange={(granted) => void onToggle(row.scope, granted)}
          isBusy={pendingScope === row.scope}
          isDisabled={!isLoaded}
        />
      ))}
      {loadError && !isLoaded ? (
        <ErrorState
          title={loadError}
          onRetry={() => {
            setLoadError(null);
            return refresh();
          }}
          testID="ai-consent-error"
        />
      ) : null}
      <SaveRefusalNotice refusal={refusal} />
    </GlassCard>
  );
};

const styles = StyleSheet.create({ cardHint: { fontSize: semantic.form.labelSize } });

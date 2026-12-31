import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Sentry from '@sentry/react-native';
import { useTranslation } from 'react-i18next';

import { trackFunnelEvent } from '@/shared/analytics/plausible';
import type { QuotaInfo } from '@/shared/types/quota-info';
import { formatAppDate } from '@/shared/lib/formatDate';
import { Checkbox } from '@/shared/ui/Checkbox';
import { FormInput } from '@/shared/ui/FormInput';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { Sheet, SheetHeader, SheetText } from '@/shared/ui/Sheet';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';
import { leadsApi } from '@/features/paywall/infrastructure/leadsApi';

interface QuotaUpsellModalProps {
  visible: boolean;
  reason: QuotaInfo | null;
  onClose: () => void;
}

type SubmitState = 'idle' | 'sending' | 'success' | 'error';

export function QuotaUpsellModal({ visible, reason, onClose }: QuotaUpsellModalProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [state, setState] = useState<SubmitState>('idle');

  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) {
      setEmail('');
      setConsent(false);
      setWebsite('');
      setState('idle');
    }
  }

  const resetAtIso = reason?.resetAt ?? '';
  const formattedReset = useMemo(
    () => formatAppDate(resetAtIso, i18n.language, { dateStyle: 'long' }),
    [resetAtIso, i18n.language],
  );

  const onSubmit = async (): Promise<void> => {
    setState('sending');
    Sentry.addBreadcrumb({
      category: 'paywall',
      type: 'user',
      message: 'paywall_cta_clicked',
    });
    void trackFunnelEvent('paywall_cta_clicked', {
      tier: reason?.tier ?? 'unknown',
    });
    try {
      await leadsApi.submitPaywallInterest({
        email,
        consent: true,
        website,
      });
      setState('success');
      Sentry.addBreadcrumb({
        category: 'paywall',
        type: 'info',
        message: 'paywall_email_captured',
      });
      void trackFunnelEvent('paywall_email_captured', {
        tier: reason?.tier ?? 'unknown',
      });
    } catch {
      setState('error');
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} isHeldOpen>
      <View style={styles.form} accessibilityRole="alert" testID="quota-upsell-modal">
        <SheetHeader
          title={t('paywall.modalTitle')}
          closeLabel={t('paywall.dismiss')}
          onClose={onClose}
          closeTestID="quota-upsell-dismiss"
        />
        <SheetText>{t('paywall.modalBody', { count: reason?.limit ?? 0 })}</SheetText>
        {formattedReset ? (
          <SheetText>{t('paywall.resetsOn', { date: formattedReset })}</SheetText>
        ) : null}

        <FormInput
          icon="mail-outline"
          variant="email"
          label={t('paywall.fieldEmail')}
          value={email}
          onChangeText={setEmail}
          testID="quota-upsell-email"
        />
        <TextInput
          value={website}
          onChangeText={setWebsite}
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={styles.honeypot}
        />
        <Checkbox
          checked={consent}
          onToggle={() => {
            setConsent((prev) => !prev);
          }}
          label={t('paywall.consent')}
          testID="quota-upsell-consent"
        />
        <LiquidButton
          label={state === 'sending' ? t('paywall.sending') : t('paywall.submit')}
          onPress={onSubmit}
          disabled={!consent}
          testID="quota-upsell-submit"
        />

        {state === 'success' ? (
          <Text style={{ color: theme.success }}>{t('paywall.success')}</Text>
        ) : null}
        {state === 'error' ? (
          <Text style={{ color: theme.error }}>{t('paywall.error')}</Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: semantic.form.gap },
  honeypot: { display: 'none' },
});

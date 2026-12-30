import { useEffect, useState } from 'react';
import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';

import { AuthOutcome } from '@/features/auth/ui/AuthOutcome';
import { isAppError } from '@/shared/lib/errors';

type Status = 'loading' | 'success' | 'invalidToken' | 'error';

export interface TokenExchangeCopy {
  title: ParseKeys;
  loading: ParseKeys;
  success: ParseKeys;
  invalidToken: ParseKeys;
  error: ParseKeys;
  ctaLogin: ParseKeys;
}

interface TokenExchangeFlowProps {
  token: string | undefined;
  submit: (token: string) => Promise<unknown>;
  copy: TokenExchangeCopy;
  testIDPrefix: string;
  onContinue: () => void;
}

export function TokenExchangeFlow({
  token,
  submit,
  copy,
  testIDPrefix,
  onContinue,
}: TokenExchangeFlowProps) {
  const { t } = useTranslation();

  const [status, setStatus] = useState<Status>(token ? 'loading' : 'invalidToken');

  useEffect(() => {
    if (!token) return;
    const state = { cancelled: false };

    void (async () => {
      try {
        await submit(token);
        if (state.cancelled) return;
        setStatus('success');
      } catch (err) {
        if (state.cancelled) return;
        setStatus(isAppError(err) && err.status === 400 ? 'invalidToken' : 'error');
      }
    })();

    return () => {
      state.cancelled = true;
    };
  }, [token, submit]);

  const iconName =
    status === 'success'
      ? 'checkmark-circle'
      : status === 'invalidToken'
        ? 'link'
        : status === 'error'
          ? 'warning'
          : 'hourglass';

  const messageKey =
    status === 'success'
      ? copy.success
      : status === 'invalidToken'
        ? copy.invalidToken
        : status === 'error'
          ? copy.error
          : copy.loading;

  return (
    <AuthOutcome
      title={t(copy.title)}
      iconName={iconName}
      isSuccess={status === 'success'}
      message={t(messageKey)}
      messageTestID={status === 'loading' ? undefined : `${testIDPrefix}-${status}`}
      action={
        status === 'loading'
          ? undefined
          : { testID: `${testIDPrefix}-cta`, label: t(copy.ctaLogin), onPress: onContinue }
      }
    />
  );
}

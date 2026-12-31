import * as Sentry from '@sentry/react-native';

import { isAppError } from '@/shared/lib/errors';
import type { AppError } from '@/shared/types/AppError';

const REPORTABLE_KINDS: ReadonlySet<string> = new Set([
  'Network',
  'Timeout',
  'Unknown',
  'Contract',
  'Streaming',
  'OfflinePack',
  'Location',
  'SocialAuth',
]);

const detailsOf = ({ kind, status, requestId }: AppError) => ({
  errorKind: kind,
  errorStatus: String(status ?? ''),
  requestId: requestId ?? '',
});

export const reportError = (error: unknown, context?: Record<string, string>): void => {
  try {
    if (!Sentry.getClient()) return;

    const appError = isAppError(error) ? error : null;

    if (appError?._reported) return;

    if (appError && !REPORTABLE_KINDS.has(appError.kind)) return;

    if (appError) appError._reported = true;

    Sentry.captureException(error, {
      extra: {
        ...context,
        ...(appError && detailsOf(appError)),
      },
    });
  } catch {}
};

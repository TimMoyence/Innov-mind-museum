import { act, renderHook } from '@testing-library/react-native';
import type { Envelope, Event } from '@sentry/core';

const mockSent: Envelope[] = [];
const mockUpdateContentPreferences = jest.fn();

jest.mock('@sentry/react-native', () => {
  const core = jest.requireActual('@sentry/core');
  return {
    captureException: core.captureException,
    captureEvent: core.captureEvent,
    addBreadcrumb: core.addBreadcrumb,
    getClient: core.getClient,
    flush: core.flush,
    reactNavigationIntegration: () => ({ name: 'navigation' }),
    reactNativeTracingIntegration: () => ({ name: 'tracing' }),
    init: (options: object) => {
      core.initAndBind(core.ServerRuntimeClient, {
        ...options,
        integrations: [],
        stackParser: () => [],
        transport: () => ({
          send: (envelope: Envelope) => {
            mockSent.push(envelope);
            return Promise.resolve({});
          },
          flush: () => Promise.resolve(true),
        }),
      });
    },
  };
});

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { API_BASE_URL: 'https://musaium.com' } } },
}));

jest.mock('@/features/settings/infrastructure/userProfileApi', () => ({
  userProfileApi: {
    updateContentPreferences: (...args: unknown[]) => mockUpdateContentPreferences(...args),
  },
}));

import * as Sentry from '@sentry/react-native';

import { useContentPreferences } from '@/features/settings/application/useContentPreferences';
import { settleWrite } from '@/features/settings/infrastructure/accountPreference';
import { reportError } from '@/shared/observability/errorReporting';
import { initSentry } from '@/shared/observability/sentry-init';
import { createAppError, type AppErrorKind } from '@/shared/types/AppError';

const refusal = (kind: AppErrorKind, status?: number) =>
  createAppError({
    kind,
    message: kind === 'Unauthorized' ? 'Authentication required' : kind,
    status,
  });

const eventsSent = async (): Promise<Event[]> => {
  await Sentry.flush();
  return mockSent.flatMap(([, items]) =>
    (items as [{ type: string }, Event][])
      .filter(([header]) => header.type === 'event')
      .map(([, event]) => event),
  );
};

describe('SENTRY-SESSION-1', () => {
  beforeAll(() => {
    initSentry('https://cle@o1.ingest.de.sentry.io/1');
  });

  beforeEach(() => {
    mockSent.length = 0;
  });

  it('SENTRY-SESSION-1 · un refus 401 n’alerte pas', async () => {
    const expired = refusal('Unauthorized', 401);

    const returned = await settleWrite(Promise.reject(expired), 'profilePreferences.save');

    expect(returned).toBe(expired);
    expect(await eventsSent()).toEqual([]);
  });

  it('SENTRY-SESSION-1 · un 401 signalé par un autre écran n’alerte pas non plus', async () => {
    mockUpdateContentPreferences.mockRejectedValueOnce(refusal('Unauthorized', 401));
    const { result } = renderHook(() => useContentPreferences());

    await act(async () => {
      await result.current.toggle('artist');
    });
    Sentry.captureException(refusal('Unauthorized', 401), { tags: { flow: 'chat.sendMessage' } });

    expect(result.current.error).toBe('Session expired. Please log in again.');
    expect(await eventsSent()).toEqual([]);
  });

  it('SENTRY-SESSION-1 · un 401 en rejet non traité n’alerte pas', async () => {
    Sentry.captureEvent(
      { exception: { values: [{ type: 'Error', value: 'Authentication required' }] } },
      { originalException: refusal('Unauthorized', 401) },
    );

    expect(await eventsSent()).toEqual([]);
  });

  it('SENTRY-SESSION-1 · une panne réseau part une seule fois', async () => {
    const offline = refusal('Network');

    reportError(offline);
    await settleWrite(Promise.reject(offline), 'profilePreferences.save');

    expect(await eventsSent()).toHaveLength(1);
  });

  it.each([
    ['une erreur 500', refusal('Unknown', 500)],
    ['un refus 403', refusal('Forbidden', 403)],
    ['une erreur JavaScript', new TypeError('boom')],
  ])('SENTRY-SESSION-1 · %s part toujours', async (_label, error) => {
    await settleWrite(Promise.reject(error), 'profilePreferences.save');

    expect(await eventsSent()).toHaveLength(1);
  });

  it('SENTRY-SESSION-1 · un événement gardé part sans ses secrets', async () => {
    Sentry.captureEvent({
      message: 'blocage',
      request: { headers: { Authorization: 'Bearer secret' } },
    });

    const [event] = await eventsSent();
    expect(event?.message).toBe('blocage');
    expect(JSON.stringify(event)).not.toContain('secret');
  });
});

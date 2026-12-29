const mockInit = jest.fn();
let mockServer = '';

jest.mock('@sentry/react-native', () => ({
  init: (options: unknown) => mockInit(options),
  reactNavigationIntegration: () => ({ name: 'navigation' }),
  reactNativeTracingIntegration: () => ({ name: 'tracing' }),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { API_BASE_URL: mockServer } };
    },
  },
}));

import { initSentry } from '@/shared/observability/sentry-init';

const KEY = 'https://cle@o1.ingest.de.sentry.io/1';

const startedWith = (key: string | null | undefined, server: string, dev = false) => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = dev;
  mockServer = server;
  initSentry(key);
  return mockInit.mock.calls[0]?.[0] as { dsn: string; enabled: boolean; environment: string };
};

describe('SENTRY-SOURCE-1', () => {
  const originalDev = __DEV__;

  beforeEach(() => {
    mockInit.mockClear();
  });

  afterAll(() => {
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = originalDev;
  });

  it('SENTRY-SOURCE-1 · l’app publiée, reliée à musaium.com, alerte en production', () => {
    expect(startedWith(KEY, 'https://musaium.com')).toMatchObject({
      dsn: KEY,
      enabled: true,
      environment: 'production',
    });
  });

  it('SENTRY-SOURCE-1 · une app de développement reliée à musaium.com alerte en development', () => {
    expect(startedWith(KEY, 'https://musaium.com', true)).toMatchObject({
      dsn: KEY,
      enabled: true,
      environment: 'development',
    });
  });

  it.each([
    'http://localhost:3000',
    'http://10.0.2.2:3000',
    'http://musaium.com',
    'https://musaium.com.exemple.org',
  ])('SENTRY-SOURCE-1 · reliée à %s, l’app ne démarre pas Sentry, natif compris', (server) => {
    expect(startedWith(KEY, server)).toMatchObject({ dsn: '', enabled: false });
  });

  it.each([undefined, null, ''])('SENTRY-SOURCE-1 · sans clé (%p), rien ne part', (key) => {
    expect(startedWith(key, 'https://musaium.com')).toMatchObject({ dsn: '', enabled: false });
  });
});

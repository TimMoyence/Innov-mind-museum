import * as Sentry from '@sentry/node';

import { logger } from '@shared/logger/logger';
import { initSentry } from '@shared/observability/sentry';

const mockSent: Sentry.Event[] = [];

jest.mock('@sentry/node', () => {
  const sdk = jest.requireActual<typeof import('@sentry/node')>('@sentry/node');
  return {
    ...sdk,
    init: (options: Sentry.NodeOptions) =>
      sdk.init({
        ...options,
        transport: () => ({
          send: ([, items]) => {
            mockSent.push(...(items.flat() as Sentry.Event[]));
            return Promise.resolve({});
          },
          flush: () => Promise.resolve(true),
        }),
      }),
  };
});
jest.mock('@src/config/env', () => ({
  env: {
    sentry: {
      dsn: 'https://cle@o1.ingest.de.sentry.io/2',
      environment: 'test',
      release: 'commit',
      tracesSampleRate: 0,
      profileSessionSampleRate: 0,
    },
  },
}));

describe('SEN-7 · les journaux du serveur restent sur le serveur', () => {
  afterAll(async () => {
    await Sentry.close();
  });

  it('SEN-7 · une erreur garde son fil, sans les lignes de journal', async () => {
    initSentry();
    Sentry.addBreadcrumb({ category: 'http', data: { url: '/api/museums?q=Anselme' } });
    logger.info('museum_search', { q: '12 rue Anselme', lat: 48.8606 });
    Sentry.captureException(new Error('essai'));
    await Sentry.flush();

    const trail = mockSent.find(({ exception }) => exception)?.breadcrumbs;
    expect(trail).toEqual([
      expect.objectContaining({ data: { url: '/api/museums?q=[redacted]' } }),
    ]);
  });
});

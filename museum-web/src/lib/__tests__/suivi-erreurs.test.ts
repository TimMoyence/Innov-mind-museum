import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Integration {
  name: string;
  processEvent?: (event: object, hint: object, client: object) => object | Promise<object>;
}

const init = vi.fn<(options: { integrations?: Integration[] }) => void>();
vi.mock('@sentry/nextjs', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  init: (options: { integrations?: Integration[] }) => {
    init(options);
  },
}));

const CONFIGS = {
  serveur: () => import('../../../sentry.server.config'),
  edge: () => import('../../../sentry.edge.config'),
};

describe('SITE-SUIVI-1 · le suivi d’erreurs du site ne reçoit ni corps ni cookie', () => {
  beforeEach(() => {
    vi.resetModules();
    init.mockClear();
  });

  it.each(Object.entries(CONFIGS))('SITE-SUIVI-1 · %s', async (_name, load) => {
    await load();
    const [options] = init.mock.calls[0] ?? [];
    const requestData = options?.integrations?.find(({ name }) => name === 'RequestData');

    const event = await requestData?.processEvent?.(
      {
        sdkProcessingMetadata: {
          normalizedRequest: {
            url: 'https://musaium.com/fr',
            method: 'POST',
            headers: { cookie: 'access_token=jeton', 'user-agent': 'test' },
            cookies: { access_token: 'jeton' },
            data: 'Pourquoi mon grand-père Anselme',
          },
        },
      },
      {},
      {
        getDataCollectionOptions: () => ({
          cookies: true,
          httpHeaders: { request: true },
          urlQueryParams: true,
          userInfo: false,
        }),
      },
    );

    expect(event).toMatchObject({ request: { url: 'https://musaium.com/fr' } });
    expect(JSON.stringify((event as { request: object }).request)).not.toMatch(/jeton|Anselme/);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

interface InitOptions {
  integrations?: (defaults: { name: string }[]) => { name: string }[];
}

const init = vi.fn<(options: InitOptions) => void>();
const build = vi.fn<(options: object) => void>();

vi.mock('@sentry/nextjs', () => ({
  init: (options: InitOptions) => {
    init(options);
  },
  requestDataIntegration: () => ({ name: 'RequestData' }),
  captureRouterTransitionStart: () => undefined,
  withSentryConfig: (config: unknown, options: object) => {
    build(options);
    return config;
  },
}));
vi.mock('next-plausible', () => ({ withPlausibleProxy: () => (config: unknown) => config }));

const CONFIGS = {
  navigateur: () => import('../../../instrumentation-client'),
  serveur: () => import('../../../sentry.server.config'),
  edge: () => import('../../../sentry.edge.config'),
};

describe('SEN-4 · le site n’envoie à Sentry que ses erreurs, sans passer par musaium.com', () => {
  beforeEach(() => {
    vi.resetModules();
    init.mockClear();
  });

  it('SEN-4 · aucun relais ne transmet le cookie du visiteur', async () => {
    await import('../../../next.config');

    expect(build).toHaveBeenCalledWith(
      expect.objectContaining({ org: 'asili-design', project: 'musaium-web' }),
    );
    expect(build.mock.calls[0]?.[0]).not.toHaveProperty('tunnelRoute');
  });

  it.each(Object.entries(CONFIGS))('SEN-4 · %s : aucune trace de visite', async (_name, load) => {
    await load();

    expect(init).toHaveBeenCalledWith(expect.objectContaining({ sendDefaultPii: false }));
    expect(init.mock.calls[0]?.[0]).not.toHaveProperty('tracesSampleRate');
  });

  it('SEN-4 · navigateur : une page ouverte sans erreur n’envoie rien', async () => {
    await CONFIGS.navigateur();
    const kept = init.mock.calls[0]?.[0].integrations?.([
      { name: 'Breadcrumbs' },
      { name: 'BrowserSession' },
    ]);

    expect(kept).toEqual([{ name: 'Breadcrumbs' }]);
  });
});

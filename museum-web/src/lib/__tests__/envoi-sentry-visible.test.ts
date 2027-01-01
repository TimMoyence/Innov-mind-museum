import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const build = vi.fn<(options: { silent?: boolean; sourcemaps?: object }) => void>();

vi.mock('@sentry/nextjs', () => ({
  withSentryConfig: (config: unknown, options: object) => {
    build(options);
    return config;
  },
}));
vi.mock('next-plausible', () => ({ withPlausibleProxy: () => (config: unknown) => config }));

describe('SEN-6 · un envoi raté du code source à Sentry se voit', () => {
  beforeEach(() => {
    vi.resetModules();
    build.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['avec un jeton, le journal parle', 'jeton', { silent: false, sourcemaps: { disable: false } }],
    ['sans jeton, rien ne part', '', { silent: true, sourcemaps: { disable: true } }],
  ])('SEN-6 · %s', async (_name, token, options) => {
    vi.stubEnv('SENTRY_AUTH_TOKEN', token);
    await import('../../../next.config');

    expect(build).toHaveBeenCalledWith(expect.objectContaining(options));
  });
});

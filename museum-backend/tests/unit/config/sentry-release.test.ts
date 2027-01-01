jest.mock('dotenv', () => ({ config: jest.fn() }));

describe('SEN-1 · une erreur du serveur porte le commit déployé', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  const releaseWith = async (overrides: Record<string, string | undefined>) => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      PGDATABASE: 'museum_test',
      SENTRY_DSN: 'https://abc@sentry.io/123',
      COMMIT_SHA: undefined,
      GITHUB_SHA: undefined,
      IMAGE_TAG: undefined,
      APP_VERSION: undefined,
      npm_package_version: undefined,
      ...overrides,
    };
    const { env } = await import('@src/config/env');
    return env.sentry?.release;
  };

  it.each([
    [
      'l’image déployée donne son commit',
      { IMAGE_TAG: '38e619db8', APP_VERSION: '1.0.0' },
      '38e619db8',
    ],
    [
      'l’image l’emporte sur un ancien commit',
      { IMAGE_TAG: 'nouveau', COMMIT_SHA: 'ancien' },
      'nouveau',
    ],
    ['une image vide laisse le commit', { IMAGE_TAG: ' ', COMMIT_SHA: 'abc' }, 'abc'],
    ['sans commit, la version reste envoyée', { APP_VERSION: '2.3.4' }, '2.3.4'],
    ['sans commit ni version', {}, '1.0.0'],
  ])('SEN-1 · %s', async (_name, overrides, release) => {
    expect(await releaseWith(overrides)).toBe(release);
  });
});

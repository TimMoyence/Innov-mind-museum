import { describe, it, expect } from '@jest/globals';
import { vps } from './helpers/vps-deploy.mjs';

const DSN = 'https://cle@o1.ingest.de.sentry.io/2';

const deploy = (env) => {
  const server = vps({ migrations: 1, pending: 0 });
  server.capture();
  return { result: server.deploy(env), settings: server.settings() };
};

describe('SEN-2 · le déploiement branche le serveur sur son projet Sentry', () => {
  it('SEN-2 · pose l’adresse reçue de GitHub sans l’afficher', () => {
    const { result, settings } = deploy({ SENTRY_DSN: DSN });

    expect(result.status).toBe(0);
    expect(settings).toContain(`SENTRY_DSN=${DSN}`);
    expect(`${result.stdout}${result.stderr}`).not.toContain(DSN);
  });

  it('SEN-2 · sans adresse, garde celle du serveur', () => {
    const { result, settings } = deploy({ SENTRY_DSN: '' });

    expect(result.status).toBe(0);
    expect(settings).toContain('IMAGE_TAG=next');
    expect(settings.filter((line) => line.startsWith('SENTRY_DSN'))).toEqual([]);
  });
});

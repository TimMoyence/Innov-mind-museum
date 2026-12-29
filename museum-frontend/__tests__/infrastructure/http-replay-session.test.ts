import '@/__tests__/helpers/test-utils';

jest.mock('@/shared/observability/errorReporting', () => ({ reportError: jest.fn() }));

jest.mock('@/shared/infrastructure/apiConfig', () => ({
  resolveInitialApiBaseUrl: () => 'https://api.test.com',
}));

import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';

import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';
import {
  httpClient,
  setAuthRefreshHandler,
  setTokenProvider,
  type AuthRefreshResult,
} from '@/shared/infrastructure/httpClient';

const sentTokens: string[] = [];

const answer = (config: InternalAxiosRequestConfig, status: number) => ({
  data: {},
  status,
  statusText: '',
  headers: new AxiosHeaders(),
  config,
});

const refuse = (config: InternalAxiosRequestConfig, status: number | null) =>
  Promise.reject(
    new AxiosError(
      'refus',
      undefined,
      config,
      undefined,
      status === null ? undefined : answer(config, status),
    ),
  );

const writeSetting = (duringFirstTry: () => void, firstStatus: number | null = 401) =>
  httpClient.request({
    url: '/api/auth/me',
    method: 'PATCH',
    adapter: (config) => {
      const token = String(config.headers.get('Authorization'));
      sentTokens.push(token);
      if (sentTokens.length === 1) {
        duringFirstTry();
        return refuse(config, firstStatus);
      }
      return token === 'Bearer jeton-A'
        ? refuse(config, 401)
        : Promise.resolve(answer(config, 200));
    },
  });

const renewedAs = (accessToken: string, meanwhile: () => void = () => undefined) => {
  setAuthRefreshHandler((): Promise<AuthRefreshResult> => {
    meanwhile();
    return Promise.resolve({ kind: 'success', accessToken });
  });
};

describe('REQUETE-DECONNEXION-1', () => {
  beforeEach(() => {
    sentTokens.length = 0;
    setTokenProvider(() => 'jeton-A');
  });

  afterEach(() => {
    setTokenProvider(null);
    setAuthRefreshHandler(null);
  });

  it('REQUETE-DECONNEXION-1 · une requête de l’ancien compte n’est jamais rejouée chez le suivant', async () => {
    renewedAs('jeton-B');

    await expect(writeSetting(forgetAcceptedPreferences)).rejects.toMatchObject({
      kind: 'Unauthorized',
    });

    expect(sentTokens).toEqual(['Bearer jeton-A']);
  });

  it('REQUETE-DECONNEXION-1 · une déconnexion pendant le renouvellement arrête aussi la requête', async () => {
    renewedAs('jeton-B', forgetAcceptedPreferences);

    await expect(writeSetting(() => undefined)).rejects.toMatchObject({ kind: 'Unauthorized' });

    expect(sentTokens).toEqual(['Bearer jeton-A']);
  });

  it('REQUETE-DECONNEXION-1 · la session retenue est celle du premier essai, pas de la reprise réseau', async () => {
    renewedAs('jeton-B');

    await expect(writeSetting(forgetAcceptedPreferences, null)).rejects.toMatchObject({
      kind: 'Unauthorized',
    });

    expect(sentTokens).toEqual(['Bearer jeton-A', 'Bearer jeton-A']);
  });

  it('REQUETE-DECONNEXION-1 · dans la même session, le renouvellement rejoue la requête', async () => {
    renewedAs('jeton-A2');

    await expect(writeSetting(() => undefined)).resolves.toMatchObject({ status: 200 });

    expect(sentTokens).toEqual(['Bearer jeton-A', 'Bearer jeton-A2']);
  });
});

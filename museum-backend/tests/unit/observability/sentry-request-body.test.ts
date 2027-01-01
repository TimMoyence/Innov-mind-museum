import * as Sentry from '@sentry/node';
import express from 'express';
import request from 'supertest';

import { serviceUnavailable } from '@shared/errors/app.error';
import { errorHandler } from '@shared/middleware/error.middleware';
import {
  captureAnonymousMessage,
  setupSentryExpressErrorHandler,
} from '@shared/observability/sentry';
import { collectSentry, type SentryCollector } from 'tests/helpers/observability/sentry-collector';

const VISITOR_NAME = 'Anselme';
const VISITOR_QUESTION = `Pourquoi mon grand-père ${VISITOR_NAME} aimait-il ce tableau`;
const MALFORMED_BODY = `{"question":${VISITOR_NAME}}`;
const OVERSIZED_BODY = JSON.stringify({ question: VISITOR_NAME.repeat(200) });
const SESSION_TOKEN = 'jeton-de-session';

describe('SITE-DIRECT-5 · le suivi d’erreurs ne reçoit ni corps de requête ni cookie', () => {
  let sentry: SentryCollector;

  beforeAll(async () => {
    sentry = await collectSentry();
  });

  afterAll(async () => {
    await sentry.close();
    jest.restoreAllMocks();
  });

  it('SITE-DIRECT-5 · une panne pendant une question part chez Sentry avec son code, sans le texte du visiteur ni sa session', async () => {
    const app = express();
    app.use(express.json());
    app.post('/api/site/questions', () => {
      throw serviceUnavailable('LLM provider unavailable', { code: 'LLM_UNAVAILABLE' });
    });
    setupSentryExpressErrorHandler(app);
    app.use(errorHandler);

    const response = await request(app)
      .post('/api/site/questions')
      .set('Cookie', `access_token=${SESSION_TOKEN}`)
      .send({ question: VISITOR_QUESTION });
    await Sentry.flush(2_000);
    const sent = sentry.envelopes.join('\n');

    expect(response.status).toBe(503);
    expect(sent).toContain('LLM provider unavailable');
    expect(sent).toContain('/api/site/questions');
    expect([VISITOR_QUESTION, SESSION_TOKEN].filter((secret) => sent.includes(secret))).toEqual([]);
  });

  it.each([
    ['mal formé', MALFORMED_BODY, 400, 'BAD_REQUEST'],
    ['trop gros', OVERSIZED_BODY, 413, 'PAYLOAD_TOO_LARGE'],
  ])(
    'SITE-DIRECT-5 · un corps %s est refusé sans extrait chez Sentry, dans les journaux ni dans la réponse',
    async (_label, body, status, code) => {
      const logs = [
        jest.spyOn(console, 'error').mockImplementation(() => undefined),
        jest.spyOn(console, 'warn').mockImplementation(() => undefined),
      ];
      const app = express();
      app.use(express.json({ limit: '1kb' }));
      setupSentryExpressErrorHandler(app);
      app.use(errorHandler);

      const response = await request(app)
        .post('/api/site/questions')
        .set('Content-Type', 'application/json')
        .send(body);
      await Sentry.flush(2_000);
      const kept = [
        ...sentry.envelopes,
        JSON.stringify(logs.map(({ mock }) => mock.calls)),
        JSON.stringify(response.body),
      ].join('\n');
      logs.forEach((log) => {
        log.mockRestore();
      });

      expect(response.status).toBe(status);
      expect(response.body.error.code).toBe(code);
      expect(kept).not.toContain(VISITOR_NAME);
    },
  );

  it('un signalement anonyme part sans la requête, la personne ni son parcours', async () => {
    const app = express();
    app.get('/api/auth/guest', (_req, res) => {
      Sentry.getIsolationScope().setUser({ id: VISITOR_NAME });
      Sentry.addBreadcrumb({ message: VISITOR_QUESTION });
      captureAnonymousMessage('signalement_anonyme');
      res.end();
    });

    await request(app).get('/api/auth/guest').set('X-Forwarded-For', SESSION_TOKEN);
    await Sentry.flush(2_000);
    const sent = sentry.envelopes.filter((envelope) => envelope.includes('signalement_anonyme'));

    expect(sent).toHaveLength(1);
    expect(
      [VISITOR_NAME, SESSION_TOKEN, '/api/auth/guest'].filter((secret) => sent[0].includes(secret)),
    ).toEqual([]);
  });

  it('chaque signalement anonyme ouvre son propre problème, en erreur', async () => {
    captureAnonymousMessage('signalement_distinct');
    captureAnonymousMessage('signalement_distinct');
    await Sentry.flush(2_000);
    const events = sentry.envelopes
      .filter((envelope) => envelope.includes('signalement_distinct'))
      .map((envelope) => JSON.parse(envelope.split('\n')[2]) as Sentry.Event);

    expect(events.map(({ level }) => level)).toEqual(['error', 'error']);
    expect(new Set(events.map(({ fingerprint }) => JSON.stringify(fingerprint))).size).toBe(2);
  });
});

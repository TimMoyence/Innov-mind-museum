import express from 'express';
import request from 'supertest';

import { guestRepository } from '@modules/auth/useCase';
import { errorHandler } from '@shared/middleware/error.middleware';
import { guestQuestionLimit } from '@shared/middleware/guest-question-limit.middleware';
import { _resetRedisStore } from '@shared/middleware/rate-limit.middleware';
import { installSiteCounter } from 'tests/helpers/chat/site-question.fixtures';

const GUEST = { id: 7, role: 'visitor', guest: true };

describe('guestQuestionLimit', () => {
  const take = jest.spyOn(guestRepository, 'takeQuestion');
  const giveBack = jest.spyOn(guestRepository, 'returnQuestion');

  beforeEach(() => {
    installSiteCounter();
    take.mockReset().mockResolvedValue(true);
    giveBack.mockReset().mockResolvedValue();
  });

  afterAll(() => {
    jest.restoreAllMocks();
    _resetRedisStore();
  });

  const ask = async (status: number, body: object, user: object | undefined = GUEST) => {
    const app = express();
    app.post(
      '/',
      (req, _res, next) => {
        Object.assign(req, { user });
        next();
      },
      guestQuestionLimit,
      (_req, res) => {
        res.status(status).json(body);
      },
    );
    app.use(errorHandler);
    return await request(app).post('/');
  };

  it.each([
    ['une réponse du guide', 201, { metadata: {} }, 0],
    ['un refus hors sujet', 201, { metadata: { refusalReason: 'off_topic' } }, 0],
    ['une réponse de repli', 201, { degraded: true, metadata: {} }, 1],
    ['un accord manquant', 201, { metadata: { refusalReason: 'consent_required' } }, 1],
    ['un envoi mal formé', 400, { error: {} }, 1],
    ['une panne', 503, { error: {} }, 1],
  ])('%s → %i, corps inchangé', async (_name, status, body, returned) => {
    const answer = await ask(status, body);

    expect(answer.status).toBe(status);
    expect(answer.body).toEqual(body);
    expect(giveBack).toHaveBeenCalledTimes(returned);
  });

  it('un compte ou une requête sans visiteur ne prend aucune question', async () => {
    expect((await ask(201, {}, { id: 8, role: 'visitor' })).status).toBe(201);
    expect((await ask(201, {}, {})).status).toBe(201);
    expect(take).not.toHaveBeenCalled();
  });

  it('plus de question → 403, sans rien rendre', async () => {
    take.mockResolvedValue(false);

    const refused = await ask(201, {});

    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ error: { code: 'GUEST_LIMIT_REACHED' } });
    expect(giveBack).not.toHaveBeenCalled();
  });

  it('la question ne peut être rendue → le visiteur reçoit quand même sa réponse', async () => {
    giveBack.mockRejectedValue(new Error('base coupée'));

    expect((await ask(503, { error: { code: 'PANNE' } })).body).toEqual({
      error: { code: 'PANNE' },
    });
  });
});

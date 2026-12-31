jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { QueryFailedError } from 'typeorm';

import { logger } from '@shared/logger/logger';
import { errorHandler } from '@shared/middleware/error.middleware';
import { makePartialRequest, makePartialResponse } from 'tests/helpers/http/express-mock.helpers';

const answerTo = (error: unknown) => {
  const res = makePartialResponse();
  const req = makePartialRequest({
    method: 'POST',
    originalUrl: '/api/chat/sessions/1/messages',
    requestId: 'req-1',
  });
  errorHandler(error, req, res, jest.fn());
  return res;
};

describe('ARRET-2 · une donnée refusée par Postgres', () => {
  beforeEach(() => jest.mocked(logger.warn).mockClear());

  it.each(['22P02', '22P05', '22021', '22001', '22003', '22007', '22008'])(
    '%s répond 400 et laisse une trace sans la donnée',
    (code) => {
      const cause = Object.assign(new Error('value too long'), { code });
      const res = answerTo(new QueryFailedError('INSERT', ['donnée privée'], cause));
      expect(res.status).toHaveBeenCalledWith(400);
      expect(logger.warn).toHaveBeenCalledWith('query_input_rejected', {
        requestId: 'req-1',
        method: 'POST',
        path: '/api/chat/sessions/1/messages',
        code,
      });
    },
  );

  it('une adresse mal encodée répond 400 sans trace', () => {
    expect(answerTo(new URIError('URI malformed')).status).toHaveBeenCalledWith(400);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

import { MulterError } from 'multer';

import type { IncomingHttpHeaders } from 'node:http';

import { AppError } from '@shared/errors/app.error';
import { bodyReader } from '@shared/middleware/body-reader.middleware';

import type { RequestHandler, Response } from 'express';
import { makePartialRequest } from 'tests/helpers/http/express-mock.helpers';

const answer =
  (error?: unknown): RequestHandler =>
  (_req, _res, next) => {
    next(error);
  };

const read = (
  reader: RequestHandler,
  body?: unknown,
  headers: IncomingHttpHeaders = {},
): { error: unknown; body: unknown } => {
  const req = makePartialRequest({ body, headers });
  const next = jest.fn();
  bodyReader(reader)(req, {} as Response, next);
  expect(next).toHaveBeenCalledTimes(1);
  return { error: next.mock.calls[0]?.[0], body: req.body };
};

describe('bodyReader', () => {
  it.each<[string, RequestHandler]>([
    [
      'lancée',
      () => {
        throw new TypeError('argument string is required');
      },
    ],
    ['transmise', answer(new Error('Unexpected end of form'))],
  ])('ILLISIBLE-1 · une erreur de lecture %s devient un refus 400', (_name, reader) => {
    expect(read(reader).error).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
  });

  it.each([
    ['fichier trop lourd', new MulterError('LIMIT_FILE_SIZE')],
    ['corps trop lourd', Object.assign(new Error('too large'), { statusCode: 413 })],
    ['type refusé', new AppError({ message: 'non', statusCode: 415, code: 'UNSUPPORTED' })],
  ])('ILLISIBLE-2 · le refus précis « %s » reste tel quel', (_name, refusal) => {
    expect(read(answer(refusal)).error).toBe(refusal);
  });

  it.each<[string, IncomingHttpHeaders]>([
    ['sans type', { 'content-length': '3' }],
    ['texte', { 'content-length': '3', 'content-type': 'text/plain' }],
    ['texte par morceaux', { 'transfer-encoding': 'chunked', 'content-type': 'text/plain' }],
  ])('ILLISIBLE-1 · un contenu que personne ne lit est refusé : %s', (_name, headers) => {
    expect(read(answer(), undefined, headers).error).toMatchObject({ statusCode: 400 });
  });

  it('ILLISIBLE-2 · un envoi de fichier passe au lecteur suivant', () => {
    const headers = { 'content-length': '3', 'content-type': 'Multipart/Form-Data; boundary=x' };
    expect(read(answer(), undefined, headers)).toEqual({ error: undefined, body: {} });
  });

  it('ILLISIBLE-3 · un corps absent se lit comme vide, un corps lu reste', () => {
    expect(read(answer())).toEqual({ error: undefined, body: {} });
    expect(read(answer(), { a: 1 }).body).toEqual({ a: 1 });
  });
});

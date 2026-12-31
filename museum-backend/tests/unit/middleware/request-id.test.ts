import type { Response, NextFunction } from 'express';
import { requestIdMiddleware } from '@shared/middleware/request-id.middleware';
import { makePartialRequest } from '../../helpers/http/express-mock.helpers';

const mockReq = (headers: Record<string, string | undefined> = {}) =>
  makePartialRequest({ headers });

type MockRes = Response & { headers: Record<string, string> };
const mockRes = (): MockRes => {
  const headers: Record<string, string> = {};
  const res = {
    headers,
    setHeader: jest.fn((name: string, value: string) => {
      headers[name] = value;
    }),
  };
  return res as unknown as MockRes;
};

describe('requestIdMiddleware', () => {
  it('uses the inbound x-request-id header when it is a UUID', () => {
    const req = mockReq({ 'x-request-id': '3f2c9a54-7a1b-4c0e-9d55-0a4f6b1c2d3e' });
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    requestIdMiddleware(req, res, next);

    expect(req.requestId).toBe('3f2c9a54-7a1b-4c0e-9d55-0a4f6b1c2d3e');
    expect(res.setHeader).toHaveBeenCalledWith(
      'x-request-id',
      '3f2c9a54-7a1b-4c0e-9d55-0a4f6b1c2d3e',
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('generates a UUID when x-request-id header is absent', () => {
    const req = mockReq({});
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    requestIdMiddleware(req, res, next);

    const requestId = req.requestId;
    expect(requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(res.setHeader).toHaveBeenCalledWith('x-request-id', requestId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('generates a UUID when x-request-id header is empty/whitespace', () => {
    const req = mockReq({ 'x-request-id': '   ' });
    const res = mockRes();
    const next = jest.fn() as NextFunction;

    requestIdMiddleware(req, res, next);

    const requestId = req.requestId;
    expect(requestId).toMatch(/^[0-9a-f]{8}-/);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('replaces an inbound x-request-id that is not a UUID', () => {
    const req = mockReq({ 'x-request-id': 'incoming-id-123' });

    requestIdMiddleware(req, mockRes(), jest.fn() as NextFunction);

    expect(req.requestId).toMatch(/^[0-9a-f]{8}-/);
  });
});

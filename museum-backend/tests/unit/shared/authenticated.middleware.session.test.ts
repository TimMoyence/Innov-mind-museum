import { isAuthenticated, setSessionReader } from '@shared/middleware/authenticated.middleware';

import { makeToken } from '../../helpers/auth/token.helpers';
import { trustTokenClaims } from '../../helpers/auth/session-reader';
import {
  makeNext,
  makePartialRequest,
  makePartialResponse,
} from '../../helpers/http/express-mock.helpers';

describe('authenticated.middleware — session relue à chaque requête', () => {
  afterEach(() => {
    setSessionReader(trustTokenClaims);
  });

  const authenticate = async () => {
    const authorization = `Bearer ${makeToken({ role: 'admin', familyId: 'family-1' })}`;
    const req = makePartialRequest({ headers: { authorization } });
    const next = makeNext();
    await isAuthenticated(req, makePartialResponse(), next);
    return { req, next };
  };

  it('le rôle et le musée viennent du compte, pas du jeton', async () => {
    setSessionReader(() => Promise.resolve({ id: 1, role: 'visitor', museumId: 4 }));
    const { req, next } = await authenticate();
    expect(req.user).toEqual({ id: 1, role: 'visitor', museumId: 4, familyId: 'family-1' });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('une session coupée est refusée en 401', async () => {
    setSessionReader(() => Promise.resolve(null));
    await expect(authenticate()).rejects.toMatchObject({ statusCode: 401 });
  });
});

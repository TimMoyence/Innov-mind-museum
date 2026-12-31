import { authSessionService } from '@modules/auth/useCase';
import { AppError, unauthorized } from '@shared/errors/app.error';
import { setUser } from '@shared/observability/sentry';

import type { UserJwtPayload } from '@shared/types/auth/user-jwt-payload';
import type { Request, Response, NextFunction } from 'express';

export type SessionReader = (session: UserJwtPayload) => Promise<UserJwtPayload | null>;

let readSession: SessionReader = (session) => Promise.resolve(session);

export const setSessionReader = (reader: SessionReader): void => {
  readSession = reader;
};

export function resolveCredential(req: Request): string | null {
  const bearer = req.headers.authorization?.split(' ')[1];
  if (bearer) {
    return bearer;
  }
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const cookieToken = cookies?.access_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export async function isAuthenticatedOrGuest(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = resolveCredential(req);
  if (!token) {
    throw unauthorized('Token required');
  }

  let claims;
  try {
    claims = authSessionService.verifyAccessTokenWithClaims(token);
  } catch {
    throw unauthorized('Invalid token');
  }
  const account = await readSession(claims);
  if (!account) {
    throw unauthorized('Invalid token');
  }
  req.user = {
    id: account.id,
    role: account.role,
    museumId: account.museumId,
    familyId: claims.familyId,
    ...(account.guest && { guest: true }),
  };
  req.museumId = account.museumId ?? undefined;
  setUser({ id: String(account.id) });
  next();
}

export async function isAuthenticated(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await isAuthenticatedOrGuest(req, res, () => {
    if (req.user?.guest) {
      throw new AppError({
        message: 'An account is required',
        statusCode: 403,
        code: 'ACCOUNT_REQUIRED',
      });
    }
    next();
  });
}

import type { SessionReader } from '@shared/middleware/authenticated.middleware';

export const trustTokenClaims: SessionReader = (session) => Promise.resolve(session);

import { create } from 'zustand';

import { extractUserIdFromToken, isGuestToken } from '@/features/auth/domain/authLogic.pure';
import { authService } from '@/features/auth/infrastructure/authApi';
import {
  authStorage,
  getAccessToken,
  setAccessToken,
} from '@/features/auth/infrastructure/authTokenStore';
import { guestTrialStore } from '@/features/auth/infrastructure/guestTrialStore';
import { watchVisitor } from '@/features/settings/infrastructure/accountPreference';
import { isAppError } from '@/shared/lib/errors';
import { isRetryableError } from '@/shared/lib/retry';
import { reportError } from '@/shared/observability/errorReporting';

export type SessionKind = 'unknown' | 'none' | 'guest' | 'account' | 'expired';

interface Session {
  kind: SessionKind;
  isClaimPending: boolean;
}

export const useSession = create<Session>()(() => ({ kind: 'unknown', isClaimPending: false }));

export const watchTrial = (): (() => 'same visitor' | 'trial ended' | 'visitor left') => {
  const wasGuest = useSession.getState().kind === 'guest';
  const readVisitor = watchVisitor();
  return () => {
    const visit = readVisitor();
    if (visit !== 'session ended') return visit;
    return wasGuest && useSession.getState().kind === 'none' ? 'trial ended' : 'visitor left';
  };
};

const isClosed = ({ kind }: Session): boolean => kind === 'none' || kind === 'expired';

export const useIsSignedOut = (): boolean => useSession(isClosed);

export const isSignedOut = (): boolean => isClosed(useSession.getState());

export const persistSessionTokens = async (
  accessToken: string,
  refreshToken: string,
): Promise<void> => {
  await authStorage.setRefreshToken(refreshToken);
  await authStorage.setPersistedAccessToken(accessToken);
};

const hasClaim = async (accessToken: string): Promise<boolean> => {
  const accountId = extractUserIdFromToken(accessToken);
  try {
    return accountId !== null && (await guestTrialStore.readClaim(accountId)) !== null;
  } catch (error) {
    reportError(error, { context: 'guest_claim_read' });
    return false;
  }
};

export const enterSession = async (accessToken: string): Promise<void> => {
  const isGuest = isGuestToken(accessToken);
  const isClaimPending = !isGuest && (await hasClaim(accessToken));
  setAccessToken(accessToken);
  useSession.setState({ kind: isGuest ? 'guest' : 'account', isClaimPending });
};

export const openTrial = async (): Promise<void> => {
  const { accessToken, refreshToken, refreshExpiresIn } = await authService.openTrial();
  await persistSessionTokens(accessToken, refreshToken);
  await guestTrialStore.rememberTrial(Date.now() + refreshExpiresIn * 1_000);
  await enterSession(accessToken);
};

export const keepTrialFor = async (accountToken: string): Promise<boolean> => {
  if (useSession.getState().kind !== 'guest') return false;
  try {
    const refreshToken = await authStorage.getRefreshToken();
    const accountId = extractUserIdFromToken(accountToken);
    if (refreshToken && accountId) await guestTrialStore.keepClaim({ refreshToken, accountId });
  } catch (error) {
    reportError(error, { context: 'guest_claim_keep' });
  }
  return true;
};

const isWorthRetrying = (error: unknown): boolean =>
  isRetryableError(error) || (isAppError(error) && error.kind === 'Unauthorized');

const currentAccountId = (): string | null => extractUserIdFromToken(getAccessToken());

const claim = async (): Promise<void> => {
  const accountId = currentAccountId();
  try {
    const kept = accountId ? await guestTrialStore.readClaim(accountId) : null;
    if (kept) await authService.claimTrial(kept.refreshToken);
  } catch (error) {
    if (isWorthRetrying(error)) return;
  }
  if (currentAccountId() !== accountId) return;
  await guestTrialStore.dropClaim().catch(() => undefined);
  useSession.setState({ isClaimPending: false });
};

let inFlight: Promise<void> | null = null;

export const claimTrial = (): Promise<void> => {
  inFlight ??= claim().finally(() => {
    inFlight = null;
  });
  return inFlight;
};

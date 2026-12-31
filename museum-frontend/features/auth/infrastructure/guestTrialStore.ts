import { secureTokenStore } from '@/features/auth/infrastructure/secureTokenStore';
import { storage } from '@/shared/infrastructure/storage';

interface PendingClaim {
  refreshToken: string;
  accountId: string;
}

const TRIAL_END_KEY = 'musaium.guest.trialEndsAt';

const claimStore = secureTokenStore('auth.guestClaim');

export const guestTrialStore = {
  async isTrialAvailable(now: number): Promise<boolean> {
    const endsAt = await storage.getItem(TRIAL_END_KEY);
    return endsAt === null || now >= Number(endsAt);
  },

  rememberTrial: (endsAt: number): Promise<void> => storage.setItem(TRIAL_END_KEY, String(endsAt)),

  async readClaim(accountId: string): Promise<PendingClaim | null> {
    const kept = await claimStore.get();
    if (!kept) return null;
    const claim = JSON.parse(kept) as PendingClaim;
    return claim.accountId === accountId ? claim : null;
  },

  keepClaim: (claim: PendingClaim): Promise<void> => claimStore.set(JSON.stringify(claim)),

  dropClaim: (): Promise<void> => claimStore.clear(),
};

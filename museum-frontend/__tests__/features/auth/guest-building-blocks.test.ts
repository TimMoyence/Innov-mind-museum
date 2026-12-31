import AsyncStorage from '@react-native-async-storage/async-storage';

import { makeAppError } from '../../helpers/factories';
import { makeSessionOf } from '../../helpers/guest-server';
import {
  askToEnter,
  closeGuestDoor,
  openGuestDoor,
  useGuestDoor,
} from '@/features/auth/application/guestDoor';
import {
  claimTrial,
  enterSession,
  isSignedOut,
  keepTrialFor,
  openTrial,
  persistSessionTokens,
  useSession,
  watchTrial,
} from '@/features/auth/application/session';
import { isGuestToken } from '@/features/auth/domain/authLogic.pure';
import { authService } from '@/features/auth/infrastructure/authApi';
import { authStorage, getAccessToken } from '@/features/auth/infrastructure/authTokenStore';
import { guestTrialStore } from '@/features/auth/infrastructure/guestTrialStore';
import { secureTokenStore } from '@/features/auth/infrastructure/secureTokenStore';
import {
  changeHomeDraft,
  dropFromHomeDraft,
  useOpeningQuestionStore,
} from '@/features/chat/application/openingQuestion';
import { recordAgreement } from '@/features/chat/application/useAiConsent';
import { consentStorageService } from '@/features/chat/infrastructure/consentStorageService';
import {
  forgetAcceptedPreferences,
  watchVisitor,
} from '@/features/settings/infrastructure/accountPreference';
import { guestRefusalOf } from '@/shared/lib/errors';

const mockSecure = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) => Promise.resolve(mockSecure.get(key) ?? null),
  setItemAsync: (key: string, value: string) => {
    mockSecure.set(key, value);
    return Promise.resolve();
  },
  deleteItemAsync: (key: string) => {
    mockSecure.delete(key);
    return Promise.resolve();
  },
}));

const NOW = 1_800_000_000_000;
const guest = makeSessionOf(7, true);
const accountOf = (id: number) => makeSessionOf(id).accessToken;

beforeEach(async () => {
  mockSecure.clear();
  await AsyncStorage.clear();
  closeGuestDoor();
  useSession.setState({ kind: 'none', isClaimPending: false });
  jest.restoreAllMocks();
});

describe('the session', () => {
  it('tells a trial from an account', () => {
    expect(isGuestToken(guest.accessToken)).toBe(true);
    expect(isGuestToken(accountOf(8))).toBe(false);
    expect(isGuestToken('not-a-token')).toBe(false);
  });

  it('opens a trial and remembers when it ends', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    jest.spyOn(authService, 'openTrial').mockResolvedValue(guest);
    expect(isSignedOut()).toBe(true);
    await openTrial();

    expect(isSignedOut()).toBe(false);
    expect(useSession.getState().kind).toBe('guest');
    expect(getAccessToken()).toBe(guest.accessToken);
    const endsAt = NOW + guest.refreshExpiresIn * 1_000;
    expect(await guestTrialStore.isTrialAvailable(endsAt - 1)).toBe(false);
    expect(await guestTrialStore.isTrialAvailable(endsAt)).toBe(true);
  });

  it('keeps nothing for an account that follows no trial', async () => {
    await enterSession(accountOf(8));
    expect(await keepTrialFor(accountOf(9))).toBe(false);
    expect(await guestTrialStore.readClaim('9')).toBeNull();
  });

  it('leaves the claim of the account that arrived in the meantime', async () => {
    await persistSessionTokens(guest.accessToken, 'trial-of-8');
    await enterSession(guest.accessToken);
    await keepTrialFor(accountOf(8));
    await enterSession(accountOf(8));
    jest.spyOn(authService, 'claimTrial').mockImplementation(async () => {
      await guestTrialStore.keepClaim({ refreshToken: 'trial-of-9', accountId: '9' });
      await enterSession(accountOf(9));
    });
    await claimTrial();

    expect(await guestTrialStore.readClaim('9')).toMatchObject({ refreshToken: 'trial-of-9' });
    expect(useSession.getState().isClaimPending).toBe(true);
  });
});

describe('who is asking', () => {
  it('stays the same visitor from a trial to its account', () => {
    const readTrial = watchVisitor();
    forgetAcceptedPreferences(true);
    expect(readTrial()).toBe('same visitor');
    const readAccount = watchVisitor();
    forgetAcceptedPreferences();
    expect(readTrial()).toBe('visitor left');
    expect(readAccount()).toBe('session ended');
  });

  it('does not take the end of an account for the end of its trial', () => {
    useSession.setState({ kind: 'guest' });
    const readVisit = watchTrial();
    forgetAcceptedPreferences(true);
    useSession.setState({ kind: 'account' });
    forgetAcceptedPreferences();
    useSession.setState({ kind: 'none' });
    expect(readVisit()).toBe('visitor left');
  });

  it.each([
    ['guest', 'account', true, 'same visitor'],
    ['guest', 'none', false, 'trial ended'],
    ['guest', 'guest', false, 'visitor left'],
    ['account', 'expired', false, 'visitor left'],
    ['account', 'none', false, 'visitor left'],
  ] as const)('reads %s then %s, same visitor %s, as %s', (before, after, isSame, visit) => {
    useSession.setState({ kind: before });
    const readVisit = watchTrial();
    forgetAcceptedPreferences(isSame);
    useSession.setState({ kind: after });
    expect(readVisit()).toBe(visit);
  });
});

describe('what the phone keeps', () => {
  it('gives a claim to its own account only, until it is dropped', async () => {
    await guestTrialStore.keepClaim({ refreshToken: 'trial', accountId: '8' });
    expect(await guestTrialStore.readClaim('9')).toBeNull();
    expect(await guestTrialStore.readClaim('8')).toEqual({ refreshToken: 'trial', accountId: '8' });
    await guestTrialStore.dropClaim();
    expect(await guestTrialStore.readClaim('8')).toBeNull();
  });

  it('keeps each secret apart', async () => {
    await secureTokenStore('one').set('1');
    await authStorage.setRefreshToken('2');
    await secureTokenStore('one').clear();
    expect(await secureTokenStore('one').get()).toBeNull();
    expect(await authStorage.getRefreshToken()).toBe('2');
  });

  it('records the agreement without a choice to send', async () => {
    const accepted = jest.spyOn(consentStorageService, 'setAccepted').mockResolvedValue();
    await recordAgreement();
    expect(accepted).toHaveBeenCalledTimes(1);
  });

  it('drops only the question that left', () => {
    changeHomeDraft('Autre question');
    dropFromHomeDraft('Question');
    expect(useOpeningQuestionStore.getState().draft).toBe('Autre question');
    dropFromHomeDraft('Autre question');
    expect(useOpeningQuestionStore.getState().draft).toBe('');
  });
});

describe('the door', () => {
  it('shows one reason at a time', () => {
    const enter = jest.fn();
    askToEnter(enter);
    expect(useGuestDoor.getState()).toMatchObject({ reason: 'consent', enter });
    openGuestDoor('full');
    expect(useGuestDoor.getState()).toMatchObject({ reason: 'full', enter: null });
    closeGuestDoor({ isRegistering: true });
    expect(useGuestDoor.getState()).toMatchObject({ reason: null, isRegistering: true });
  });

  it.each([
    ['GUEST_LIMIT_REACHED', 'limit'],
    ['GUEST_TRIAL_FULL', 'full'],
    ['FORBIDDEN', null],
  ])('reads the refusal %s', (code, reason) => {
    expect(guestRefusalOf(makeAppError({ kind: 'Forbidden', code }))).toBe(reason);
    expect(guestRefusalOf(new Error(code))).toBeNull();
  });
});

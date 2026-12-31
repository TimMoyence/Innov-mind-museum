import { InMemorySocialOtcStore } from '@modules/auth/adapters/secondary/social/social-otc-store';

interface FakeSession {
  accessToken: string;
  refreshToken: string;
  user: { id: number };
}

const fakeSession = (overrides: Partial<FakeSession> = {}): FakeSession => ({
  accessToken: 'access-tok',
  refreshToken: 'refresh-tok',
  user: { id: 42 },
  ...overrides,
});

describe('InMemorySocialOtcStore — F11-mobile single-use redeem', () => {
  it('issue() returns a base64url string with at least 128 bits of entropy', async () => {
    const store = new InMemorySocialOtcStore<FakeSession>();
    const code = await store.issue(fakeSession());
    expect(code).toMatch(/^[A-Za-z0-9_-]{22,}$/);

    const code2 = await store.issue(fakeSession());
    expect(code2).not.toEqual(code);
  });

  it('consume() returns the stored payload on first call then null on replay', async () => {
    const store = new InMemorySocialOtcStore<FakeSession>();
    const session = fakeSession({ accessToken: 'one-shot-only' });
    const code = await store.issue(session);
    await expect(store.consume(code)).resolves.toEqual(session);
    await expect(store.consume(code)).resolves.toBeNull();
  });

  it('consume() returns null for an unknown code', async () => {
    const store = new InMemorySocialOtcStore<FakeSession>();
    await expect(store.consume('never-issued-code')).resolves.toBeNull();
  });

  it('expired code is rejected even before any consume call', async () => {
    let nowMs = 1_000_000;
    const store = new InMemorySocialOtcStore<FakeSession>({
      ttlSeconds: 1,
      now: () => nowMs,
    });
    const code = await store.issue(fakeSession());
    nowMs += 2_000;
    await expect(store.consume(code)).resolves.toBeNull();
  });

  it('valid code inside TTL is consumed exactly once', async () => {
    let nowMs = 0;
    const store = new InMemorySocialOtcStore<FakeSession>({
      ttlSeconds: 60,
      now: () => nowMs,
    });
    const session = fakeSession();
    const code = await store.issue(session);
    nowMs += 30_000;
    await expect(store.consume(code)).resolves.toEqual(session);
    await expect(store.consume(code)).resolves.toBeNull();
  });
});

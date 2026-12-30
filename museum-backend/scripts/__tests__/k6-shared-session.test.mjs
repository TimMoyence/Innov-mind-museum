import { describe, it, expect } from '@jest/globals';
import { loadScript, sessionsFor } from './helpers/k6-runtime.mjs';

const USERS = { 'chat-flow': 5, 'concurrent-users': 50, 'stress-200vu': 200, 'auth-flow': 10 };
const SHARED = ['chat-flow', 'concurrent-users', 'stress-200vu'];
const ACCOUNT_GESTURES = ['/api/auth/register', '/api/auth/login', '/api/auth/logout'];

const play = async (script, vu, iterations, options = {}) => {
  const run = await loadScript(script, { vu, sessions: sessionsFor(USERS[script]), ...options });
  run.iterate(iterations);
  return run;
};

const tokensOf = (calls) => [...new Set(calls.map(({ token }) => token).filter(Boolean))];
const refreshesOf = (calls) =>
  calls.filter(({ path }) => path === '/api/auth/refresh').map(({ body }) => body.refreshToken);

describe('CHARGE-SESSION-2', () => {
  it('CHARGE-SESSION-2 · un utilisateur virtuel garde sa session, seul auth-flow se connecte', async () => {
    for (const script of SHARED) {
      const { calls } = await play(script, 2, 3);
      expect({ script, played: calls.length > 0 }).toEqual({ script, played: true });
      expect({
        script,
        gestures: calls.filter(({ path }) => ACCOUNT_GESTURES.includes(path)),
      }).toEqual({ script, gestures: [] });
    }

    for (const script of ['chat-flow', 'stress-200vu']) {
      expect(tokensOf((await play(script, 1, 1)).calls)).toEqual(['A1']);
      expect(tokensOf((await play(script, 2, 3)).calls)).toEqual(['A2']);
      const last = USERS[script];
      expect(tokensOf((await play(script, last, 1)).calls)).toEqual([`A${last}`]);
    }

    const shared = await play('concurrent-users', 2, 3);
    const refreshes = refreshesOf(shared.calls);
    expect(refreshes).toEqual(['R2', 'R2>R1', 'R2>R1>R2']);
    expect(
      tokensOf(
        shared.calls.filter(
          ({ path, iteration }) => iteration === 0 && path.startsWith('/api/chat/'),
        ),
      ),
    ).toEqual(['R2>A1']);

    const refused = await play('concurrent-users', 2, 2, {
      refuse: ({ path }) => (path === '/api/auth/refresh' ? 429 : null),
    });
    expect(refreshesOf(refused.calls)).toEqual(['R2', 'R2']);
    expect(tokensOf(refused.calls)).toEqual(['A2']);
    expect(refused.checks.filter(({ passed }) => !passed)).toHaveLength(2);

    const auth = await play('auth-flow', 3, 1);
    const pathsOf = (path) => auth.calls.filter((call) => call.path === path);
    const [registration] = pathsOf('/api/auth/register');
    const [login] = pathsOf('/api/auth/login');
    const [refresh] = pathsOf('/api/auth/refresh');
    const [logout] = pathsOf('/api/auth/logout');
    expect(auth.calls.filter(({ path }) => path.startsWith('/api/auth/'))).toHaveLength(5);
    expect(login.body.email).toBe('compte3@musaium.test');
    expect(registration.body.email).not.toBe(login.body.email);
    expect(refresh.body.refreshToken).toBe('login-R1');
    expect(logout.body.refreshToken).toBe('login-R1>R2');
    expect(auth.checks.length).toBeGreaterThan(0);
    expect(auth.checks.filter(({ passed }) => !passed)).toEqual([]);

    await expect(loadScript('chat-flow', { sessions: sessionsFor(4) })).rejects.toThrow(
      '4 sessions pour 5 utilisateurs virtuels : lancer par pnpm perf:…',
    );
    for (const script of Object.keys(USERS)) {
      await expect(loadScript(script)).rejects.toThrow(
        `0 sessions pour ${USERS[script]} utilisateurs virtuels : lancer par pnpm perf:…`,
      );
    }
  });
});

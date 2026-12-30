import { describe, it, expect } from '@jest/globals';
import { loadScript, sessionsFor } from './helpers/k6-runtime.mjs';

const USERS = { 'chat-flow': 5, 'concurrent-users': 50, 'stress-200vu': 200, 'auth-flow': 10 };
const UNDER_LOAD = ['chat-flow', 'concurrent-users', 'stress-200vu'];

const load = (script, options = {}) =>
  loadScript(script, { sessions: sessionsFor(USERS[script]), ...options });

const passes = ({ thresholds }, rate) =>
  (thresholds.checks ?? []).length > 0 &&
  thresholds.checks.every((threshold) => {
    const [, operator, bound] = /^rate(==|>=)([\d.]+)$/.exec(threshold);
    return operator === '==' ? rate === Number(bound) : rate >= Number(bound);
  });

const rateOf = (checks) => checks.filter(({ passed }) => passed).length / checks.length;

describe('CHARGE-SESSION-3', () => {
  it('CHARGE-SESSION-3 · les scripts lisent les réponses réelles et échouent sur un refus', async () => {
    for (const script of UNDER_LOAD) {
      const run = await load(script);
      run.iterate(1);
      const messages = run.calls.filter(({ path }) => path.endsWith('/messages'));
      expect(messages.length).toBeGreaterThan(0);
      expect([...new Set(messages.map(({ path }) => path))]).toEqual([
        '/api/chat/sessions/s1/messages',
      ]);
      expect(run.calls.filter(({ path }) => path.includes('undefined'))).toEqual([]);
      expect(run.checks.filter(({ passed }) => !passed)).toEqual([]);

      expect({ script, isolated: passes(run.options, 0.999) }).toEqual({ script, isolated: true });
      expect({ script, repeated: passes(run.options, 0.989) }).toEqual({ script, repeated: false });

      const refused = await load(script, {
        refuse: ({ method, path }) =>
          method === 'POST' && path === '/api/chat/sessions' ? 403 : null,
      });
      refused.iterate(3);
      expect(passes(refused.options, rateOf(refused.checks))).toBe(false);
    }

    const auth = await load('auth-flow');
    expect(passes(auth.options, 1)).toBe(true);
    expect(passes(auth.options, 0.999)).toBe(false);

    const stress = await load('stress-200vu');
    expect(stress.options.thresholds).not.toHaveProperty('auth_req_duration');
  });
});

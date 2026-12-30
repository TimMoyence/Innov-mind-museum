import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import vm from 'node:vm';

const K6_DIR = resolve(process.cwd(), 'tests/perf/k6');

export const sessionsFor = (count) =>
  Array.from({ length: count }, (_, index) => ({
    email: `compte${index + 1}@musaium.test`,
    password: 'Password123!',
    accessToken: `A${index + 1}`,
    refreshToken: `R${index + 1}`,
  }));

const reply = (status, body) => ({
  status,
  body: JSON.stringify(body),
  timings: { duration: 1 },
});

const musaium = ({ refuse }) => {
  const accounts = {};
  let issued = 0;
  let conversations = 0;

  return ({ method, path, body, token }) => {
    const refusal = refuse?.({ method, path, body, token });
    if (refusal) return reply(refusal, { error: { code: 'REFUSED' } });
    if (path === '/api/auth/register') return reply(201, { user: { id: 9, email: body.email } });
    if (path === '/api/auth/login') {
      issued += 1;
      accounts[`login-A${issued}`] = body.email;
      return reply(200, {
        accessToken: `login-A${issued}`,
        refreshToken: `login-R${issued}`,
      });
    }
    if (path === '/api/auth/refresh') {
      issued += 1;
      return reply(200, {
        accessToken: `${body.refreshToken}>A${issued}`,
        refreshToken: `${body.refreshToken}>R${issued}`,
      });
    }
    if (path === '/api/auth/logout') return reply(200, { success: true });
    if (path === '/api/auth/me') {
      return reply(200, { user: { email: Object.values(accounts).at(-1) ?? 'compte' } });
    }
    if (method === 'POST' && path === '/api/chat/sessions') {
      conversations += 1;
      return reply(201, { session: { id: `s${conversations}` } });
    }
    if (method === 'POST') return reply(201, { message: { id: 'm1' } });
    if (method === 'DELETE') return reply(200, { deleted: false });
    return reply(200, { sessions: [{ id: 's1' }], session: { id: 's1' }, messages: [] });
  };
};

export const loadScript = async (script, { vu = 1, sessions, refuse } = {}) => {
  const calls = [];
  const checks = [];
  const answer = musaium({ refuse });
  const send = (method, url, body, params) => {
    const call = {
      method,
      path: url.replace(/^https?:\/\/[^/]+/, ''),
      body: body ? JSON.parse(body) : null,
      token: params?.headers?.Authorization?.replace('Bearer ', '') ?? null,
      iteration: context.__ITER,
    };
    calls.push(call);
    return answer(call);
  };

  const context = vm.createContext({
    __VU: vu,
    __ITER: 0,
    __ENV: Object.fromEntries(
      (sessions ?? []).map((session, index) => [`SESSION_${index + 1}`, JSON.stringify(session)]),
    ),
    console,
  });
  class Metric {
    add() {
      return undefined;
    }
  }
  const k6 = {
    'k6/http': {
      default: {
        get: (url, params) => send('GET', url, null, params),
        post: (url, body, params) => send('POST', url, body, params),
        del: (url, body, params) => send('DELETE', url, body, params),
      },
    },
    k6: {
      sleep: () => undefined,
      check: (response, assertions) => {
        const results = Object.entries(assertions).map(([name, holds]) => ({
          name,
          passed: Boolean(holds(response)),
          iteration: context.__ITER,
        }));
        checks.push(...results);
        return results.every(({ passed }) => passed);
      },
    },
    'k6/metrics': { Counter: Metric, Rate: Metric, Trend: Metric },
  };

  const moduleAt = (identifier) =>
    new vm.SourceTextModule(readFileSync(identifier, 'utf8'), { context, identifier });
  const link = (specifier, parent) => {
    const fake = k6[specifier];
    if (!fake) return moduleAt(resolve(dirname(parent.identifier), specifier));
    return new vm.SyntheticModule(
      Object.keys(fake),
      function publish() {
        for (const [name, value] of Object.entries(fake)) this.setExport(name, value);
      },
      { context },
    );
  };

  const loaded = moduleAt(`${K6_DIR}/${script}.k6.js`);
  await loaded.link(link);
  await loaded.evaluate();
  const { options, setup, default: iteration } = loaded.namespace;
  const data = setup?.();
  return {
    options,
    calls,
    checks,
    iterate: (count) => {
      for (let index = 0; index < count; index += 1) {
        context.__ITER = index;
        iteration(data);
      }
    },
  };
};

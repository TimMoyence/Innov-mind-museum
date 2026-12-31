import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { promisify } from 'node:util';

import type { AddressInfo } from 'node:net';

import { setClock } from 'tests/helpers/clock';
import * as auth from 'tests/helpers/e2e/e2e-auth.helpers';
import { startLoadServer, type LoadServer, type LoadSession } from 'tests/perf/load-server';
import { runLoadTest } from 'tests/perf/run-k6';

jest.mock('tests/helpers/e2e/e2e-auth.helpers', () => ({
  __esModule: true,
  ...jest.requireActual<typeof auth>('tests/helpers/e2e/e2e-auth.helpers'),
}));

const shouldRunE2E = process.env.RUN_E2E === 'true';
const describeE2E = shouldRunE2E ? describe : describe.skip;

const FAKE_K6_DIR = join(__dirname, '../helpers/perf/bin');

interface K6Proof {
  args: string[];
  health: number;
  sessions: LoadSession[];
}

const receiveProof = async () => {
  const proofs: K6Proof[] = [];
  const receiver = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      proofs.push(JSON.parse(body) as K6Proof);
      res.end();
    });
  });
  await new Promise<void>((resolve) => {
    receiver.listen(0, '127.0.0.1', resolve);
  });
  const { port } = receiver.address() as AddressInfo;
  return { proofs, url: `http://127.0.0.1:${port}`, close: () => receiver.close() };
};

describeE2E('load test sessions e2e', () => {
  let server: LoadServer;
  let running = false;

  const stopServer = async () => {
    if (running) await server.harness.stop();
    running = false;
  };

  jest.setTimeout(240_000);

  beforeAll(async () => {
    server = await startLoadServer(3);
    running = true;
  });

  afterAll(stopServer);

  const post = (path: string, body: unknown, token?: string) =>
    server.harness.request(path, { method: 'POST', body: JSON.stringify(body) }, token);

  const openConversations = async (token: string, count: number) => {
    const responses = [];
    for (let index = 0; index < count; index += 1) {
      responses.push(await post('/api/chat/sessions', { locale: 'en' }, token));
    }
    return responses;
  };

  const openOnSeparateDays = async (days: number) => {
    const { email, password } = await auth.registerAndLogin(server.harness);
    const today = new Date();
    const responses = [];
    try {
      for (let index = 0; index < days; index += 1) {
        setClock(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 10 + 2 * index));
        const { accessToken } = await auth.loginUser(server.harness.request, email, password);
        responses.push(...(await openConversations(accessToken, 1)));
      }
    } finally {
      jest.useRealTimers();
    }
    return responses;
  };

  const inBatches = async <T>(count: number, action: () => Promise<T>): Promise<T[]> => {
    const results: T[] = [];
    while (results.length < count) {
      const size = Math.min(25, count - results.length);
      results.push(...(await Promise.all(Array.from({ length: size }, action))));
    }
    return results;
  };

  it("CHARGE-SESSION-1 · chaque utilisateur virtuel a la session d'un compte vérifié, sans quota", async () => {
    const { sessions, harness } = server;
    expect(new Set(sessions.map(({ email }) => email)).size).toBe(3);
    for (const { accessToken, email } of sessions) {
      const me = await harness.request('/api/auth/me', {}, accessToken);
      expect(me.status).toBe(200);
      expect((me.body as { user: { email: string } }).user.email).toBe(email);
    }

    const refused = await openOnSeparateDays(4);
    expect(refused.map(({ status }) => status)).toEqual([201, 201, 201, 402]);
    expect(refused[3].body).toEqual(expect.objectContaining({ code: 'QUOTA_EXCEEDED' }));

    const [first, second] = sessions;
    const conversations = await openConversations(first.accessToken, 5);
    expect(conversations.map(({ status }) => status)).toEqual([201, 201, 201, 201, 201]);

    const conversation = (conversations[0].body as { session: { id: string } }).session.id;
    const messages = await inBatches(101, () =>
      post(`/api/chat/sessions/${conversation}/messages`, { text: 'Hello' }, first.accessToken),
    );
    expect(messages.filter(({ status }) => status !== 201)).toEqual([]);

    const logins = await inBatches(21, () =>
      auth.loginUser(harness.request, second.email, second.password),
    );
    expect(logins).toHaveLength(21);

    const logouts = await inBatches(31, () =>
      post('/api/auth/logout', { refreshToken: logins[0].refreshToken }, logins[0].accessToken),
    );
    expect(logouts.filter(({ status }) => status !== 200)).toEqual([]);

    const hits = await inBatches(1001, () => harness.request('/api/health'));
    expect(hits.filter(({ status }) => status !== 200)).toEqual([]);
  });

  it('CHARGE-SESSION-1 · le lanceur donne des sessions neuves à k6 et rend son code de sortie', async () => {
    await expect(startLoadServer(0)).rejects.toThrow('0 session demandée');

    const receiver = await receiveProof();
    const { PATH } = process.env;
    await stopServer();
    try {
      process.env.PATH = `${FAKE_K6_DIR}:${PATH ?? ''}`;
      process.env.K6_PROOF_URL = receiver.url;
      await expect(runLoadTest('chat-flow')).resolves.toBe(7);
    } finally {
      process.env.PATH = PATH;
      delete process.env.K6_PROOF_URL;
      receiver.close();
    }

    const [{ args, health, sessions: given }] = receiver.proofs;
    expect(args).toEqual(['run', expect.stringMatching(/tests\/perf\/k6\/chat-flow\.k6\.js$/)]);
    expect(health).toBe(200);
    const former = server.sessions.map(({ email }) => email);
    expect(given).toHaveLength(5);
    expect(given.filter(({ email }) => former.includes(email))).toEqual([]);
  });

  it('CHARGE-SESSION-1 · 200 sessions s’ouvrent sans connexion coupée', async () => {
    await stopServer();
    server = await startLoadServer(200);
    running = true;
    expect(new Set(server.sessions.map(({ accessToken }) => accessToken)).size).toBe(200);
  });

  it('CHARGE-SESSION-1 · un démarrage en échec ne laisse aucune base allumée', async () => {
    await stopServer();
    jest.spyOn(auth, 'registerAndLogin').mockRejectedValueOnce(new Error('connexion refusée'));
    await expect(startLoadServer(1)).rejects.toThrow('connexion refusée');

    const { stdout } = await promisify(execFile)('docker', [
      'ps',
      '-q',
      '--filter',
      `label=museum-ia-owner=${process.pid}`,
    ]);
    expect(stdout).toBe('');
  });
});

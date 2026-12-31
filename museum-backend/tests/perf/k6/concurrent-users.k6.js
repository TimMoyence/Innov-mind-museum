import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { authHeaders, ownSession, requireSessions, BASE_URL } from './helpers/auth.js';

const authDuration = new Trend('auth_req_duration');
const chatDuration = new Trend('chat_req_duration');
const errorCount = new Counter('custom_errors');

export const options = {
  stages: [
    { duration: '2m', target: 50 },
    { duration: '3m', target: 50 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    checks: ['rate>=0.99'],
    auth_req_duration: ['p(95)<500'],
    chat_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.05'],
  },
};

requireSessions(50);

let tokens = ownSession();

function runAuthOperations({ accessToken, refreshToken }) {
  const meRes = http.get(`${BASE_URL}/api/auth/me`, authHeaders(accessToken));
  authDuration.add(meRes.timings.duration);
  check(meRes, { 'me 200': (r) => r.status === 200 });
  if (meRes.status !== 200) errorCount.add(1);

  sleep(0.3);

  const refreshRes = http.post(`${BASE_URL}/api/auth/refresh`, JSON.stringify({ refreshToken }), {
    headers: { 'Content-Type': 'application/json' },
  });
  authDuration.add(refreshRes.timings.duration);
  check(refreshRes, { 'refresh 200': (r) => r.status === 200 });

  return refreshRes.status === 200 ? JSON.parse(refreshRes.body) : { accessToken, refreshToken };
}

function runChatOperations(token) {
  const hdrs = authHeaders(token);

  const createRes = http.post(
    `${BASE_URL}/api/chat/sessions`,
    JSON.stringify({ title: `Concurrent test VU${__VU}` }),
    hdrs,
  );
  chatDuration.add(createRes.timings.duration);
  check(createRes, { 'create session 201': (r) => r.status === 201 });

  if (createRes.status !== 201) {
    errorCount.add(1);
    return;
  }

  const sessionId = JSON.parse(createRes.body).session.id;

  sleep(0.5);

  const msgRes = http.post(
    `${BASE_URL}/api/chat/sessions/${sessionId}/messages`,
    JSON.stringify({ text: 'Describe this painting style.' }),
    hdrs,
  );
  chatDuration.add(msgRes.timings.duration);
  check(msgRes, { 'post message 2xx': (r) => r.status >= 200 && r.status < 300 });
  if (msgRes.status < 200 || msgRes.status >= 300) errorCount.add(1);

  sleep(0.5);

  const listRes = http.get(`${BASE_URL}/api/chat/sessions`, hdrs);
  chatDuration.add(listRes.timings.duration);
  check(listRes, { 'list sessions 200': (r) => r.status === 200 });

  sleep(0.3);

  const deleteRes = http.del(`${BASE_URL}/api/chat/sessions/${sessionId}`, null, hdrs);
  chatDuration.add(deleteRes.timings.duration);
  check(deleteRes, { 'delete session 2xx': (r) => r.status >= 200 && r.status < 300 });

  sleep(0.3);
}

export default function () {
  tokens = runAuthOperations(tokens);

  sleep(0.5);

  runChatOperations(tokens.accessToken);

  sleep(1);
}

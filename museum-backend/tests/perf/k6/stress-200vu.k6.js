import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend, Rate } from 'k6/metrics';
import { authHeaders, ownSession, requireSessions, BASE_URL } from './helpers/auth.js';

const chatDuration = new Trend('chat_req_duration');
const errorCount = new Counter('custom_errors');
const semaphoreRejects = new Counter('semaphore_503');
const successRate = new Rate('success_rate');

export const options = {
  stages: [
    { duration: '1m', target: 50 },
    { duration: '2m', target: 200 },
    { duration: '5m', target: 200 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    checks: ['rate>=0.99'],
    chat_req_duration: ['p(95)<3000'],
    http_req_failed: ['rate<0.05'],
    semaphore_503: ['count<10'],
  },
};

requireSessions(200);

function runChatFlow(token) {
  const hdrs = authHeaders(token);

  const createRes = http.post(
    `${BASE_URL}/api/chat/sessions`,
    JSON.stringify({ title: `Stress VU${__VU}` }),
    hdrs,
  );
  chatDuration.add(createRes.timings.duration);
  check(createRes, { 'create session 201': (r) => r.status === 201 });

  if (createRes.status !== 201) {
    errorCount.add(1);
    if (createRes.status === 503) semaphoreRejects.add(1);
    return;
  }

  const sessionId = JSON.parse(createRes.body).session.id;

  sleep(0.3 + Math.random() * 0.5);

  const msgRes = http.post(
    `${BASE_URL}/api/chat/sessions/${sessionId}/messages`,
    JSON.stringify({ text: 'What style is this artwork?' }),
    hdrs,
  );
  chatDuration.add(msgRes.timings.duration);
  const msgOk = msgRes.status >= 200 && msgRes.status < 300;
  check(msgRes, { 'post message 2xx': () => msgOk });
  if (!msgOk) {
    errorCount.add(1);
    if (msgRes.status === 503) semaphoreRejects.add(1);
  }
  successRate.add(msgOk);

  sleep(0.3 + Math.random() * 0.3);

  const listRes = http.get(`${BASE_URL}/api/chat/sessions`, hdrs);
  chatDuration.add(listRes.timings.duration);
  check(listRes, { 'list sessions 200': (r) => r.status === 200 });

  sleep(0.2);

  http.del(`${BASE_URL}/api/chat/sessions/${sessionId}`, null, hdrs);
}

export default function () {
  runChatFlow(ownSession().accessToken);

  sleep(0.5 + Math.random());
}

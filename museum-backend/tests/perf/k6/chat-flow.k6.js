import http from 'k6/http';
import { check, sleep } from 'k6';
import { authHeaders, ownSession, requireSessions, BASE_URL } from './helpers/auth.js';

export const options = {
  vus: 5,
  duration: '2m',
  thresholds: {
    checks: ['rate>=0.99'],
    http_req_duration: ['p(95)<2000'],
  },
};

requireSessions(options.vus);

export default function () {
  const hdrs = authHeaders(ownSession().accessToken);

  const createRes = http.post(
    `${BASE_URL}/api/chat/sessions`,
    JSON.stringify({ title: `Load test session VU${__VU} iter${__ITER}` }),
    hdrs,
  );
  check(createRes, {
    'create session 201': (r) => r.status === 201,
  });

  if (createRes.status !== 201) {
    console.warn(`Create session failed: ${createRes.status} ${createRes.body}`);
    return;
  }

  const sessionId = JSON.parse(createRes.body).session.id;

  sleep(0.5);

  const messages = [
    'What is impressionism?',
    'Tell me about the Mona Lisa.',
    'Who painted Starry Night?',
  ];

  for (const text of messages) {
    const msgRes = http.post(
      `${BASE_URL}/api/chat/sessions/${sessionId}/messages`,
      JSON.stringify({ text }),
      hdrs,
    );
    check(msgRes, {
      'post message 2xx': (r) => r.status >= 200 && r.status < 300,
    });

    sleep(1);
  }

  const listRes = http.get(`${BASE_URL}/api/chat/sessions`, hdrs);
  check(listRes, {
    'list sessions 200': (r) => r.status === 200,
    'list contains sessions': (r) => {
      if (r.status !== 200) return false;
      const body = JSON.parse(r.body);
      return body.sessions.length > 0;
    },
  });

  sleep(0.5);

  const detailRes = http.get(`${BASE_URL}/api/chat/sessions/${sessionId}`, hdrs);
  check(detailRes, {
    'get session 200': (r) => r.status === 200,
  });

  sleep(0.3);

  const deleteRes = http.del(`${BASE_URL}/api/chat/sessions/${sessionId}`, null, hdrs);
  check(deleteRes, {
    'delete session 2xx': (r) => r.status >= 200 && r.status < 300,
  });

  sleep(0.5);
}

import http from 'k6/http';
import { check, sleep } from 'k6';
import {
  registerUser,
  loginUser,
  authHeaders,
  ownSession,
  requireSessions,
  BASE_URL,
} from './helpers/auth.js';

export const options = {
  vus: 10,
  duration: '1m',
  thresholds: {
    checks: ['rate==1'],
    http_req_duration: ['p(95)<500'],
  },
};

requireSessions(options.vus);

export default function () {
  const email = `vu${__VU}_iter${__ITER}@loadtest.com`;
  const regRes = registerUser(email, 'LoadTest123!');
  check(regRes, {
    'register 201': (r) => r.status === 201,
  });

  if (regRes.status !== 201) {
    console.warn(`Registration failed for ${email}: ${regRes.status} ${regRes.body}`);
    return;
  }

  sleep(0.5);

  const account = ownSession();
  const loginData = loginUser(account.email, account.password);
  if (!loginData) {
    console.warn(`Login failed for ${account.email}`);
    return;
  }

  const { accessToken, refreshToken } = loginData;

  sleep(0.3);

  const refreshRes = http.post(`${BASE_URL}/api/auth/refresh`, JSON.stringify({ refreshToken }), {
    headers: { 'Content-Type': 'application/json' },
  });
  check(refreshRes, {
    'refresh 200': (r) => r.status === 200,
    'refresh returns new tokens': (r) => {
      if (r.status !== 200) return false;
      const body = JSON.parse(r.body);
      return !!body.accessToken;
    },
  });

  const current =
    refreshRes.status === 200 ? JSON.parse(refreshRes.body) : { accessToken, refreshToken };

  sleep(0.3);

  const meRes = http.get(`${BASE_URL}/api/auth/me`, authHeaders(current.accessToken));
  check(meRes, {
    'me 200': (r) => r.status === 200,
    'me has email': (r) => {
      if (r.status !== 200) return false;
      const body = JSON.parse(r.body);
      return body.user.email === account.email;
    },
  });

  sleep(0.3);

  const logoutRes = http.post(
    `${BASE_URL}/api/auth/logout`,
    JSON.stringify({ refreshToken: current.refreshToken }),
    authHeaders(current.accessToken),
  );
  check(logoutRes, {
    'logout 2xx': (r) => r.status >= 200 && r.status < 300,
  });

  sleep(0.5);
}

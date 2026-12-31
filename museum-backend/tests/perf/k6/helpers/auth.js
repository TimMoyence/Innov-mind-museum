import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const sessions = [];
while (__ENV[`SESSION_${sessions.length + 1}`]) {
  sessions.push(JSON.parse(__ENV[`SESSION_${sessions.length + 1}`]));
}

export function requireSessions(virtualUsers) {
  if (sessions.length < virtualUsers) {
    throw new Error(
      `${sessions.length} sessions pour ${virtualUsers} utilisateurs virtuels : lancer par pnpm perf:…`,
    );
  }
}

export function ownSession() {
  return sessions[__VU - 1];
}

export function registerUser(email, password) {
  const res = http.post(
    `${BASE_URL}/api/auth/register`,
    JSON.stringify({
      email,
      password,
      firstname: 'Load',
      lastname: 'Test',
      dateOfBirth: '1990-06-13',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  return res;
}

export function loginUser(email, password) {
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json' },
  });
  check(res, { 'login 200': (r) => r.status === 200 });
  if (res.status === 200) {
    return JSON.parse(res.body);
  }
  return null;
}

export function authHeaders(token) {
  return { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } };
}

export { BASE_URL };

// Load test: ramps up to 600 users reading their enrolled courses.
// Run: k6 run apps/performance/load.js   (API running, database seeded)
// Override with -e BASE_URL=... -e EMAIL=... -e PASSWORD=...
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:4000/api';
// A student created by `npm run seed`, enrolled in courses.
const EMAIL = __ENV.EMAIL || 'alice.johnson@example.com';
const PASSWORD = __ENV.PASSWORD || 'Student@123';

export const options = {
  stages: [
    { duration: '10s', target: 100 },
    { duration: '20s', target: 300 },
    { duration: '20s', target: 600 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

// Runs once before the test: log in and share the token with every user.
export function setup() {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (!check(res, { 'login ok': (r) => r.status === 201 })) {
    throw new Error(`Login failed (${res.status}). Is the database seeded?`);
  }
  return { token: res.json('token') };
}

// Runs for every virtual user, repeatedly.
export default function (data) {
  const res = http.get(`${BASE}/courses/enrolled`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(0.1);
}

// Smoke load test: 10 users hit the health endpoint for 20 seconds.
// Run: k6 run apps/performance/health.js   (API must be running)
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:4000/api';

export const options = {
  vus: 10,
  duration: '20s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  const res = http.get(`${BASE}/health`);
  if (res.status === 0) console.log(res.error);
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}

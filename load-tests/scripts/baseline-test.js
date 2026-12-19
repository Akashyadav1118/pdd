import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_API_URL = __ENV.TEST_API_URL || 'http://localhost:4000/api';
const TEST_EMAIL = __ENV.TEST_USER_EMAIL || 'demo@voiceflow.ai';
const TEST_PASSWORD = __ENV.TEST_USER_PASSWORD || 'DemoUser@123!';

export const errorRate = new Rate('http_error_rate');
export const loginTrend = new Trend('endpoint_login_ms');
export const dashboardTrend = new Trend('endpoint_dashboard_ms');
export const getNotesTrend = new Trend('endpoint_get_notes_ms');
export const createNoteTrend = new Trend('endpoint_create_note_ms');
export const searchTrend = new Trend('endpoint_search_ms');
export const profileTrend = new Trend('endpoint_profile_ms');
export const remindersTrend = new Trend('endpoint_reminders_ms');
export const aiSummaryTrend = new Trend('endpoint_ai_summary_ms');

export const options = {
  stages: [
    { duration: '15s', target: 100 }, // Ramp up to 100 virtual users
    { duration: '1m', target: 100 },  // Sustained 100 VUs for 1 minute
    { duration: '15s', target: 0 },   // Graceful ramp-down
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
  },
};

export function setup() {
  const res = http.post(
    `${BASE_API_URL}/auth/login`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'setup login status 200': (r) => r.status === 200 });
  const body = res.json();
  return { accessToken: body?.accessToken || '' };
}

export default function (data) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${data.accessToken}`,
  };

  group('Login', () => {
    const res = http.post(
      `${BASE_API_URL}/auth/login`,
      JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
      { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'POST /auth/login' } },
    );
    loginTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'login 200': (r) => r.status === 200 });
  });

  group('Dashboard', () => {
    const res = http.get(`${BASE_API_URL}/users/dashboard`, {
      headers,
      tags: { endpoint: 'GET /users/dashboard' },
    });
    dashboardTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'dashboard 200': (r) => r.status === 200 });
  });

  group('Get Notes', () => {
    const res = http.get(`${BASE_API_URL}/notes?page=1&limit=12`, {
      headers,
      tags: { endpoint: 'GET /notes' },
    });
    getNotesTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'get notes 200': (r) => r.status === 200 });
  });

  let createdNoteId = null;
  group('Create & Cleanup Note', () => {
    const res = http.post(
      `${BASE_API_URL}/notes`,
      JSON.stringify({
        title: `Load Test Note VU-${__VU}-${__ITER}`,
        content: 'Automated k6 baseline test note for latency and throughput verification.',
        category: 'Engineering',
      }),
      { headers, tags: { endpoint: 'POST /notes' } },
    );
    createNoteTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'create note 201': (r) => r.status === 201 });
    if (res.status === 201) {
      createdNoteId = res.json()?.id;
    }
  });

  group('Search Notes', () => {
    const res = http.get(`${BASE_API_URL}/search?q=Voice&mode=hybrid`, {
      headers,
      tags: { endpoint: 'GET /search' },
    });
    searchTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'search 200': (r) => r.status === 200 });
  });

  group('Get Profile', () => {
    const res = http.get(`${BASE_API_URL}/users/profile`, {
      headers,
      tags: { endpoint: 'GET /users/profile' },
    });
    profileTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'profile 200': (r) => r.status === 200 });
  });

  group('Get Reminders', () => {
    const res = http.get(`${BASE_API_URL}/reminders`, {
      headers,
      tags: { endpoint: 'GET /reminders' },
    });
    remindersTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'reminders 200': (r) => r.status === 200 });
  });

  group('AI Summary', () => {
    const res = http.post(
      `${BASE_API_URL}/ai/summarize`,
      JSON.stringify({
        content: 'VoiceFlow AI k6 benchmark note summarizing latency and security verification.',
      }),
      { headers, tags: { endpoint: 'POST /ai/summarize' } },
    );
    aiSummaryTrend.add(res.timings.duration);
    errorRate.add(res.status >= 400);
    check(res, { 'ai summary 201/200': (r) => r.status === 200 || r.status === 201 });
  });

  if (createdNoteId) {
    http.del(`${BASE_API_URL}/notes/${createdNoteId}/permanent`, null, {
      headers,
      tags: { endpoint: 'DELETE /notes/:id/permanent' },
    });
  }

  sleep(0.5);
}

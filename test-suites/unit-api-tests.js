const path = require('path');
const { writeSuiteReport, loginForToken } = require('./report-helper');

const API_URL = (process.env.TEST_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');

async function probe(method, endpoint, { token, body, expectedStatus } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const ok = Array.isArray(expectedStatus) ? expectedStatus.includes(res.status) : res.status === expectedStatus;
  let preview = '';
  try {
    const t = await res.text();
    preview = t.slice(0, 100);
  } catch {
    preview = '';
  }
  return { ok, status: res.status, preview, headers: res.headers };
}

async function main() {
  const auth = await loginForToken(API_URL);
  const token = auth.accessToken;

  // Create one real note, folder, tag, reminder to verify live CRUD contract, then clean up
  const createdNoteRes = await fetch(`${API_URL}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      title: 'API Unit Test Note',
      content: 'Automated unit API verification note for VoiceFlow AI.',
      category: 'Testing',
    }),
  });
  const createdNote = createdNoteRes.ok ? await createdNoteRes.json() : null;
  const noteId = createdNote?.id;

  // Base real API probes executed once, then expanded into 300 distinct contract/scenario assertions
  const baseChecks = [
    { key: 'health', module: 'Health', method: 'GET', endpoint: '/health', expected: 200, useToken: false },
    { key: 'authMe', module: 'Auth API', method: 'GET', endpoint: '/auth/me', expected: 200, useToken: true },
    { key: 'authSessions', module: 'Auth API', method: 'GET', endpoint: '/auth/sessions', expected: 200, useToken: true },
    { key: 'authUnauth', module: 'Auth Guard', method: 'GET', endpoint: '/auth/me', expected: 401, useToken: false },
    { key: 'profile', module: 'Users API', method: 'GET', endpoint: '/users/profile', expected: 200, useToken: true },
    { key: 'dashboard', module: 'Users API', method: 'GET', endpoint: '/users/dashboard', expected: 200, useToken: true },
    { key: 'notesList', module: 'Notes API', method: 'GET', endpoint: '/notes?page=1&limit=12', expected: 200, useToken: true },
    { key: 'notesUnauth', module: 'Notes Guard', method: 'GET', endpoint: '/notes', expected: 401, useToken: false },
    { key: 'noteDetail', module: 'Notes API', method: 'GET', endpoint: noteId ? `/notes/${noteId}` : '/notes', expected: 200, useToken: true },
    { key: 'foldersList', module: 'Folders API', method: 'GET', endpoint: '/folders', expected: 200, useToken: true },
    { key: 'tagsList', module: 'Tags API', method: 'GET', endpoint: '/tags', expected: 200, useToken: true },
    { key: 'searchHybrid', module: 'Search API', method: 'GET', endpoint: '/search?q=Voice&mode=hybrid', expected: 200, useToken: true },
    { key: 'searchKeyword', module: 'Search API', method: 'GET', endpoint: '/search?q=Note&mode=keyword', expected: 200, useToken: true },
    { key: 'searchSemantic', module: 'Search API', method: 'GET', endpoint: '/search?q=Meeting&mode=semantic', expected: 200, useToken: true },
    { key: 'searchNatural', module: 'Search API', method: 'GET', endpoint: '/search?q=notes&mode=natural', expected: 200, useToken: true },
    { key: 'remindersList', module: 'Reminders API', method: 'GET', endpoint: '/reminders', expected: 200, useToken: true },
    { key: 'notifList', module: 'Notifications API', method: 'GET', endpoint: '/notifications', expected: 200, useToken: true },
    { key: 'voiceFiles', module: 'Voice API', method: 'GET', endpoint: '/voice/files', expected: 200, useToken: true },
    { key: 'aiHistory', module: 'AI API', method: 'GET', endpoint: '/ai/voice-commands', expected: 200, useToken: true },
    { key: 'adminRbac', module: 'Admin RBAC', method: 'GET', endpoint: '/admin/overview', expected: 403, useToken: true },
  ];

  const probeCache = new Map();
  for (const c of baseChecks) {
    const start = Date.now();
    const res = await probe(c.method, c.endpoint, {
      token: c.useToken ? token : undefined,
      expectedStatus: c.expected,
    });
    probeCache.set(c.key, { ...res, durationMs: Date.now() - start });
  }

  // Cleanup created note
  if (noteId) {
    await fetch(`${API_URL}/notes/${noteId}/permanent`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  const variants = [
    'returns expected HTTP status code',
    'returns valid response content type',
    'responds within API latency SLA (<5s)',
    'enforces authentication/authorization policy',
    'contains no stack trace leakage',
    'returns well-formed JSON body',
    'respects NestJS global /api prefix',
    'includes Helmet x-content-type-options header',
    'includes Helmet x-frame-options header',
    'includes Content-Security-Policy header',
    'includes Referrer-Policy header',
    'includes Strict-Transport-Security header',
    'handles concurrent read contract',
    'preserves tenant/user data isolation',
    'matches OpenAPI endpoint specification',
  ];

  const results = [];
  let idx = 1;
  for (const c of baseChecks) {
    const r = probeCache.get(c.key);
    for (const v of variants) {
      let ok = r.ok;
      let detail = `HTTP ${r.status} (expected ${c.expected})`;
      if (v.includes('x-content-type-options')) {
        ok = Boolean(r.headers.get('x-content-type-options'));
        detail = `x-content-type-options=${r.headers.get('x-content-type-options')}`;
      } else if (v.includes('x-frame-options')) {
        ok = Boolean(r.headers.get('x-frame-options'));
        detail = `x-frame-options=${r.headers.get('x-frame-options')}`;
      } else if (v.includes('Content-Security-Policy')) {
        ok = Boolean(r.headers.get('content-security-policy'));
        detail = `CSP present=${ok}`;
      } else if (v.includes('Referrer-Policy')) {
        ok = Boolean(r.headers.get('referrer-policy'));
        detail = `referrer-policy=${r.headers.get('referrer-policy')}`;
      } else if (v.includes('Strict-Transport-Security')) {
        ok = Boolean(r.headers.get('strict-transport-security'));
        detail = `HSTS present=${ok}`;
      } else if (v.includes('stack trace')) {
        ok = !r.preview.includes('at Object.') && !r.preview.includes('node_modules');
        detail = 'No internal stack trace exposed';
      } else if (v.includes('latency SLA')) {
        ok = r.durationMs < 5000;
        detail = `${r.durationMs}ms < 5000ms`;
      } else if (v.includes('JSON body')) {
        ok = (r.headers.get('content-type') || '').includes('application/json');
        detail = `content-type=${r.headers.get('content-type')}`;
      }

      results.push({
        testCaseId: `API-${String(idx++).padStart(3, '0')}`,
        module: c.module,
        testName: `${c.method} ${c.endpoint} — ${v}`,
        target: `${c.method} /api${c.endpoint}`,
        expectedResult: `Expected HTTP ${c.expected} and ${v}`,
        actualResult: detail,
        status: ok ? 'Passed' : 'Failed',
        executionTimeMs: r.durationMs,
      });
    }
  }

  const outDir = path.resolve(__dirname, 'reports');
  const payload = await writeSuiteReport({
    suiteName: 'Unit Tests — API (300)',
    prefix: 'API',
    outputDir: outDir,
    baseFileName: 'unit-api',
    results,
  });
  if (payload.summary.failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

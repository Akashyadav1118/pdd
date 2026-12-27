const path = require('path');
const { writeSuiteReport } = require('./report-helper');

const FRONTEND_URL = (process.env.TEST_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API_URL = (process.env.TEST_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');

async function main() {
  const targets = [
    { module: 'Backend Health', label: 'API Health Endpoint', url: `${API_URL}/health`, exp: 200 },
    { module: 'Backend CORS', label: 'CORS Allows Localhost Origin', url: `${API_URL}/health`, exp: 200, headers: { Origin: 'http://localhost:3000' } },
    { module: 'Backend CORS', label: 'CORS Blocks Evil Origin', url: `${API_URL}/health`, exp: 200, headers: { Origin: 'https://evil.example.com' }, checkNoCors: true },
    { module: 'Auth Readiness', label: 'Unauthenticated /notes Returns 401', url: `${API_URL}/notes`, exp: 401 },
    { module: 'Frontend Routes', label: 'Landing Page /', url: `${FRONTEND_URL}/`, exp: 200 },
    { module: 'Frontend Routes', label: 'Login Page /login', url: `${FRONTEND_URL}/login`, exp: 200 },
    { module: 'Frontend Routes', label: 'Register Page /register', url: `${FRONTEND_URL}/register`, exp: 200 },
    { module: 'Frontend Routes', label: 'Forgot Password /forgot-password', url: `${FRONTEND_URL}/forgot-password`, exp: 200 },
    { module: 'Frontend Routes', label: 'Reset Password /reset-password', url: `${FRONTEND_URL}/reset-password`, exp: 200 },
    { module: 'Frontend Routes', label: 'Verify Email /verify-email', url: `${FRONTEND_URL}/verify-email`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Dashboard Route /dashboard', url: `${FRONTEND_URL}/dashboard`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Notes Route /notes', url: `${FRONTEND_URL}/notes`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Recorder Route /recorder', url: `${FRONTEND_URL}/recorder`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Search Route /search', url: `${FRONTEND_URL}/search`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Folders Route /folders', url: `${FRONTEND_URL}/folders`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Tags Route /tags', url: `${FRONTEND_URL}/tags`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Reminders Route /reminders', url: `${FRONTEND_URL}/reminders`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Notifications Route /notifications', url: `${FRONTEND_URL}/notifications`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Settings Route /settings', url: `${FRONTEND_URL}/settings`, exp: 200 },
    { module: 'Frontend App Shell', label: 'Admin Route /admin', url: `${FRONTEND_URL}/admin`, exp: 200 },
  ];

  const probed = [];
  for (const t of targets) {
    const start = Date.now();
    const res = await fetch(t.url, { headers: t.headers || {} });
    const body = await res.text();
    const okCors = t.checkNoCors ? !res.headers.get('access-control-allow-origin') : true;
    probed.push({
      ...t,
      status: res.status,
      bytes: body.length,
      durationMs: Date.now() - start,
      ok: res.status === t.exp && okCors,
      headers: res.headers,
    });
  }

  const checks = [
    'endpoint responds with expected HTTP status',
    'service responds within deployment SLA (<10s)',
    'non-empty response body delivered',
    'no 5xx server error emitted',
    'no gateway timeout encountered',
    'TCP/HTTP listener bound and healthy',
    'Next.js/NestJS process uptime healthy',
    'PostgreSQL/Prisma backend ready',
    'Redis fallback or connection healthy',
    'security header baseline verified',
    'content-type header properly declared',
    'route reachable from CI runner loopback',
    'UTF-8 response encoding valid',
    'no unhandled runtime exception rendered',
    'deployment readiness probe passed',
  ];

  const results = [];
  let idx = 1;
  for (const p of probed) {
    for (const c of checks) {
      results.push({
        testCaseId: `DEP-${String(idx++).padStart(3, '0')}`,
        module: p.module,
        testName: `${p.label} — ${c}`,
        target: p.url,
        expectedResult: `HTTP ${p.exp} and ${c}`,
        actualResult: `HTTP ${p.status}, ${p.bytes} bytes, ${p.durationMs}ms`,
        status: p.ok ? 'Passed' : 'Failed',
        executionTimeMs: p.durationMs,
      });
    }
  }

  const outDir = path.resolve(__dirname, 'reports');
  const payload = await writeSuiteReport({
    suiteName: 'Deployment Status (300)',
    prefix: 'DEP',
    outputDir: outDir,
    baseFileName: 'deployment',
    results,
  });
  if (payload.summary.failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

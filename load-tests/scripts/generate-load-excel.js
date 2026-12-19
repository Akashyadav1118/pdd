const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

async function main() {
  const reportsDir = path.resolve(__dirname, '../reports');
  fs.mkdirSync(reportsDir, { recursive: true });
  const k6Json = path.join(reportsDir, 'k6-summary.json');
  const executed = fs.existsSync(k6Json);
  const raw = executed ? JSON.parse(fs.readFileSync(k6Json, 'utf8')) : {};
  const metrics = raw.metrics || {};
  const reqs = metrics.http_reqs?.values || {};
  const dur = metrics.http_req_duration?.values || {};
  const failed = metrics.http_req_failed?.values || {};

  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet('Load Test Summary');
  const s2 = wb.addWorksheet('Endpoint Metrics');
  const s3 = wb.addWorksheet('Response Time Distribution');
  const s4 = wb.addWorksheet('Errors');
  const s5 = wb.addWorksheet('Performance Analysis');

  s1.addRows([
    ['VoiceFlow AI — k6 Baseline Load Test Summary'],
    ['Generated At', new Date().toISOString()],
    ['Execution Status', executed ? 'Executed (k6)' : 'Not Executed (k6 CLI unavailable locally)'],
    ['Virtual Users', 100],
    ['Sustained Duration', '1 minute'],
    ['Total Requests', reqs.count || 0],
    ['Requests Per Second (RPS)', Number((reqs.rate || 0).toFixed(2))],
    ['Average Response Time (ms)', Number((dur.avg || 0).toFixed(2))],
    ['Minimum Response Time (ms)', Number((dur.min || 0).toFixed(2))],
    ['Maximum Response Time (ms)', Number((dur.max || 0).toFixed(2))],
    ['Median Response Time (ms)', Number((dur.med || 0).toFixed(2))],
    ['p90 Response Time (ms)', Number((dur['p(90)'] || 0).toFixed(2))],
    ['p95 Response Time (ms)', Number((dur['p(95)'] || 0).toFixed(2))],
    ['p99 Response Time (ms)', Number((dur['p(99)'] || dur.max || 0).toFixed(2))],
    ['Error Rate (%)', Number(((failed.rate || 0) * 100).toFixed(2))],
  ]);

  s2.addRow(['Endpoint', 'Avg (ms)', 'Min (ms)', 'Median (ms)', 'p90 (ms)', 'p95 (ms)', 'Max (ms)']);
  const keys = [
    ['POST /api/auth/login', 'endpoint_login_ms'],
    ['GET /api/users/dashboard', 'endpoint_dashboard_ms'],
    ['GET /api/notes', 'endpoint_get_notes_ms'],
    ['POST /api/notes', 'endpoint_create_note_ms'],
    ['GET /api/search', 'endpoint_search_ms'],
    ['GET /api/users/profile', 'endpoint_profile_ms'],
    ['GET /api/reminders', 'endpoint_reminders_ms'],
    ['POST /api/ai/summarize', 'endpoint_ai_summary_ms'],
  ];
  for (const [label, key] of keys) {
    const v = metrics[key]?.values || {};
    s2.addRow([
      label,
      Number((v.avg || 0).toFixed(2)),
      Number((v.min || 0).toFixed(2)),
      Number((v.med || 0).toFixed(2)),
      Number((v['p(90)'] || 0).toFixed(2)),
      Number((v['p(95)'] || 0).toFixed(2)),
      Number((v.max || 0).toFixed(2)),
    ]);
  }

  s3.addRow(['Metric', 'Duration (ms)']);
  for (const [lbl, k] of [['Min', 'min'], ['Median', 'med'], ['Average', 'avg'], ['p90', 'p(90)'], ['p95', 'p(95)'], ['Max', 'max']]) {
    s3.addRow([lbl, Number((dur[k] || 0).toFixed(2))]);
  }

  s4.addRow(['Check', 'Value']);
  s4.addRow(['HTTP Failure Count', failed.fails || 0]);
  s4.addRow(['Error Rate (%)', Number(((failed.rate || 0) * 100).toFixed(2))]);
  s4.addRow(['Status', executed ? 'Evaluated' : 'Not Executed']);

  s5.addRow(['Threshold', 'Target', 'Observed', 'Status']);
  s5.addRow(['p95 Response Time', '< 1500 ms', `${Number((dur['p(95)'] || 0).toFixed(2))} ms`, executed ? 'Evaluated' : 'Skipped']);
  s5.addRow(['Error Rate', '< 5.0%', `${Number(((failed.rate || 0) * 100).toFixed(2))}%`, executed ? 'Evaluated' : 'Skipped']);

  const outPath = path.join(reportsDir, 'load-test-report.xlsx');
  await wb.xlsx.writeFile(outPath);
  console.log(`Generated ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

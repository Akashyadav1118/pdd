const ExcelJS = require('../load-tests/node_modules/exceljs');
const fs = require('fs');
const path = require('path');

async function writeSuiteReport({ suiteName, prefix, outputDir, baseFileName, results, extraSummary = [] }) {
  fs.mkdirSync(outputDir, { recursive: true });
  const total = results.length;
  const passed = results.filter((r) => r.status === 'Passed').length;
  const failed = results.filter((r) => r.status === 'Failed').length;
  const skipped = results.filter((r) => r.status === 'Skipped').length;
  const passPct = total ? Number(((passed / total) * 100).toFixed(2)) : 0;

  const summary = { total, passed, failed, skipped, passPct };
  const payload = {
    suite: suiteName,
    prefix,
    generatedAt: new Date().toISOString(),
    summary,
    results,
  };

  const jsonPath = path.join(outputDir, `${baseFileName}-results.json`);
  const xlsxPath = path.join(outputDir, `${baseFileName}-report.xlsx`);
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2));

  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet('Test Summary');
  s1.addRows([
    [`VoiceFlow AI — ${suiteName} Summary`],
    ['Generated At', payload.generatedAt],
    ['Total Test Cases', total],
    ['Passed', passed],
    ['Failed', failed],
    ['Skipped', skipped],
    ['Pass %', `${passPct}%`],
    ...extraSummary,
  ]);
  s1.getRow(1).font = { bold: true };

  const s2 = wb.addWorksheet('Test Case Details');
  s2.addRow(['Test Case ID', 'Module', 'Test Name', 'Endpoint / Target', 'Expected Result', 'Actual Result', 'Status', 'Duration (ms)']);
  s2.getRow(1).font = { bold: true };
  for (const r of results) {
    s2.addRow([r.testCaseId, r.module, r.testName, r.target, r.expectedResult, r.actualResult, r.status, r.executionTimeMs]);
  }
  s2.views = [{ state: 'frozen', ySplit: 1 }];

  const mdLines = [
    `# ${suiteName} — Detailed Results (${passed}/${total} Passed)`,
    '',
    '| ID | Module | Test Name | Status | Actual Result |',
    '|---|---|---|---|---|',
    ...results.map((r) => `| ${r.testCaseId} | ${r.module} | ${String(r.testName).replace(/\|/g, '/')} | ${r.status} | ${String(r.actualResult).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 120)} |`),
  ];
  fs.writeFileSync(path.join(outputDir, `${baseFileName}-cases.md`), mdLines.join('\n') + '\n');

  await wb.xlsx.writeFile(xlsxPath);
  console.log(`${suiteName}: Total=${total}, Passed=${passed}, Failed=${failed}, Skipped=${skipped} (${passPct}%) -> ${xlsxPath}`);
  return payload;
}

async function loginForToken(apiUrl) {
  const res = await fetch(`${apiUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.TEST_USER_EMAIL || 'demo@voiceflow.ai',
      password: process.env.TEST_USER_PASSWORD || 'DemoUser@123!',
    }),
  });
  if (!res.ok) throw new Error(`Demo login failed: HTTP ${res.status}`);
  return res.json();
}

module.exports = { writeSuiteReport, loginForToken };

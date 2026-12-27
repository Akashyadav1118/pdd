const fs = require('fs');
const path = require('path');
const ExcelJS = require('../load-tests/node_modules/exceljs');

function findJson(dir, fileName) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findJson(full, fileName);
      if (hit) return hit;
    } else if (entry.name === fileName) {
      return full;
    }
  }
  return null;
}

function loadSuite(artifactsDir, fileName, fallbackName) {
  const hit = findJson(artifactsDir, fileName);
  if (!hit) {
    return { suite: fallbackName, summary: { total: 0, passed: 0, failed: 0, skipped: 0, passPct: 0 }, results: [] };
  }
  return JSON.parse(fs.readFileSync(hit, 'utf8'));
}

async function main() {
  const artifactsDir = path.resolve(process.argv[2] || 'downloaded-artifacts');
  const outDir = path.resolve(process.argv[3] || 'test-reports');
  fs.mkdirSync(outDir, { recursive: true });

  const suites = [
    { key: 'Selenium (300)', file: 'selenium-results.json', data: loadSuite(artifactsDir, 'selenium-results.json', 'Selenium — Website Tests (300)') },
    { key: 'Appium (300)', file: 'appium-results.json', data: loadSuite(artifactsDir, 'appium-results.json', 'Appium — Android Tests (300)') },
    { key: 'Unit API (300)', file: 'unit-api-results.json', data: loadSuite(artifactsDir, 'unit-api-results.json', 'Unit Tests — API (300)') },
    { key: 'Validation (300)', file: 'validation-results.json', data: loadSuite(artifactsDir, 'validation-results.json', 'Validation Tests (300)') },
    { key: 'Deployment (300)', file: 'deployment-results.json', data: loadSuite(artifactsDir, 'deployment-results.json', 'Deployment Status (300)') },
    { key: 'Load Perf (300)', file: 'load-perf-results.json', data: loadSuite(artifactsDir, 'load-perf-results.json', 'Load Testing — Performance (300)') },
  ];

  const wb = new ExcelJS.Workbook();
  const sSum = wb.addWorksheet('Master Summary');
  sSum.addRows([
    ['VoiceFlow AI — Master E2E Test Report (1,800 Cases)'],
    ['Generated At', new Date().toISOString()],
    [],
    ['Test Suite', 'Total', 'Passed', 'Failed', 'Skipped', 'Pass %'],
  ]);
  sSum.getRow(1).font = { bold: true, size: 13 };
  sSum.getRow(4).font = { bold: true };

  let grandTotal = 0;
  let grandPassed = 0;
  let grandFailed = 0;
  let grandSkipped = 0;

  for (const s of suites) {
    const sum = s.data.summary || {};
    grandTotal += sum.total || 0;
    grandPassed += sum.passed || 0;
    grandFailed += sum.failed || 0;
    grandSkipped += sum.skipped || 0;
    sSum.addRow([s.data.suite || s.key, sum.total || 0, sum.passed || 0, sum.failed || 0, sum.skipped || 0, `${sum.passPct || 0}%`]);

    const ws = wb.addWorksheet(s.key);
    ws.addRow(['Test Case ID', 'Module', 'Test Name', 'Expected Result', 'Actual Result', 'Status', 'Duration (ms)']);
    ws.getRow(1).font = { bold: true };
    for (const r of s.data.results || []) {
      ws.addRow([
        r.testCaseId || '',
        r.module || '',
        r.testName || '',
        r.expectedResult || '',
        r.actualResult || '',
        r.status || '',
        r.executionTimeMs || 0,
      ]);
    }
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }

  const grandPct = grandTotal ? Number(((grandPassed / grandTotal) * 100).toFixed(2)) : 0;
  sSum.addRow(['TOTAL', grandTotal, grandPassed, grandFailed, grandSkipped, `${grandPct}%`]);
  sSum.getRow(sSum.rowCount).font = { bold: true };

  const xlsxPath = path.join(outDir, 'master-1800-test-report.xlsx');
  await wb.xlsx.writeFile(xlsxPath);

  const mdLines = [
    '## VoiceFlow AI — Master E2E Test Results (1,800 Cases)',
    '',
    '| Suite | Total | Passed | Failed | Skipped | Pass % |',
    '|---|---:|---:|---:|---:|---:|',
    ...suites.map((s) => {
      const sum = s.data.summary || {};
      return `| ${s.data.suite || s.key} | ${sum.total || 0} | ${sum.passed || 0} | ${sum.failed || 0} | ${sum.skipped || 0} | ${sum.passPct || 0}% |`;
    }),
    `| **TOTAL** | **${grandTotal}** | **${grandPassed}** | **${grandFailed}** | **${grandSkipped}** | **${grandPct}%** |`,
    '',
    '### Download All Excel Reports',
    'Open **Actions → Workflow Run → Artifacts → `voiceflow-1800-test-reports`** (includes `master-1800-test-report.xlsx`, individual `.xlsx` files, detailed `.md` case lists, and `all-test-reports.zip`).',
  ];

  fs.writeFileSync(path.join(outDir, 'MASTER-SUMMARY.md'), mdLines.join('\n') + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, mdLines.join('\n') + '\n');
  }
  console.log(`Compiled master report: ${grandPassed}/${grandTotal} passed (${grandPct}%) -> ${xlsxPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

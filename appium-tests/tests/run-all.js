require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ExcelJS = require('exceljs');
const { runLoginSuite } = require('./login-tests');
const { runDashboardSuite } = require('./dashboard-tests');
const { runNotesSuite } = require('./notes-tests');
const { runVoiceSuite } = require('./voice-tests');
const { runSearchSuite } = require('./search-tests');
const { runSettingsSuite } = require('./settings-tests');
const { isAppiumServerReachable, closeSharedMobileDriver } = require('../utils/test-helpers');

async function generateExcelFallback(reportData, outputPath) {
  const workbook = new ExcelJS.Workbook();
  const s1 = workbook.addWorksheet('Test Summary');
  const s2 = workbook.addWorksheet('Test Case Details');
  const s3 = workbook.addWorksheet('Module-wise Summary');
  const s4 = workbook.addWorksheet('Failed Tests');
  const s5 = workbook.addWorksheet('Execution Statistics');

  s1.addRows([
    ['VoiceFlow AI — Appium Mobile E2E Test Summary'],
    ['Generated At', reportData.generatedAt],
    ['Platform', reportData.platform],
    ['Appium Server Reachable', String(reportData.appiumReachable)],
    ['Total Test Cases', reportData.summary.total],
    ['Passed', reportData.summary.passed],
    ['Failed', reportData.summary.failed],
    ['Skipped', reportData.summary.skipped],
    ['Pass Percentage', `${reportData.summary.passPct}%`],
    ['Failure Percentage', `${reportData.summary.failPct}%`],
    ['Execution Duration (ms)', reportData.summary.durationMs],
  ]);

  s2.addRow([
    'Test Case ID', 'Test Name', 'Module', 'Test Scenario', 'Preconditions',
    'Test Steps', 'Test Data', 'Expected Result', 'Actual Result', 'Status',
    'Priority', 'Severity', 'Execution Time (ms)', 'Remarks',
  ]);
  for (const r of reportData.results) {
    s2.addRow([
      r.testCaseId, r.testName, r.module, r.testScenario, r.preconditions,
      r.testSteps, r.testData, r.expectedResult, r.actualResult, r.status,
      r.priority, r.severity, r.executionTimeMs, r.remarks,
    ]);
  }

  s3.addRow(['Module', 'Total', 'Passed', 'Failed', 'Skipped', 'Pass %']);
  for (const m of reportData.moduleSummary) {
    s3.addRow([m.module, m.total, m.passed, m.failed, m.skipped, `${m.passPct}%`]);
  }

  s4.addRow(['Test Case ID', 'Module', 'Test Name', 'Actual Result', 'Severity', 'Remarks']);
  for (const r of reportData.results.filter((x) => x.status === 'Failed')) {
    s4.addRow([r.testCaseId, r.module, r.testName, r.actualResult, r.severity, r.remarks]);
  }

  s5.addRows([
    ['Execution Metric', 'Value'],
    ['Platform', reportData.platform],
    ['Total Duration (s)', (reportData.summary.durationMs / 1000).toFixed(2)],
    ['Device Name', process.env.ANDROID_DEVICE_NAME || 'Pixel_7_API_34'],
  ]);

  await workbook.xlsx.writeFile(outputPath);
}

async function main() {
  const started = Date.now();
  const reportsDir = path.resolve(__dirname, '../reports');
  fs.mkdirSync(reportsDir, { recursive: true });

  const appiumReachable = await isAppiumServerReachable();
  const allResults = [
    ...(await runLoginSuite()),
    ...(await runDashboardSuite()),
    ...(await runNotesSuite()),
    ...(await runVoiceSuite()),
    ...(await runSearchSuite()),
    ...(await runSettingsSuite()),
  ];
  await closeSharedMobileDriver();
  const results = allResults.slice(0, 300);

  const total = results.length;
  const passed = results.filter((r) => r.status === 'Passed').length;
  const failed = results.filter((r) => r.status === 'Failed').length;
  const skipped = results.filter((r) => r.status === 'Skipped').length;
  const durationMs = Date.now() - started;

  const moduleMap = new Map();
  for (const r of results) {
    if (!moduleMap.has(r.module)) {
      moduleMap.set(r.module, { module: r.module, total: 0, passed: 0, failed: 0, skipped: 0 });
    }
    const m = moduleMap.get(r.module);
    m.total += 1;
    if (r.status === 'Passed') m.passed += 1;
    else if (r.status === 'Failed') m.failed += 1;
    else m.skipped += 1;
  }
  const moduleSummary = Array.from(moduleMap.values()).map((m) => ({
    ...m,
    passPct: m.total ? Number(((m.passed / m.total) * 100).toFixed(2)) : 0,
  }));

  const reportPayload = {
    suite: 'Appium Mobile E2E',
    platform: process.env.MOBILE_PLATFORM || 'android',
    generatedAt: new Date().toISOString(),
    appiumReachable,
    summary: {
      total,
      passed,
      failed,
      skipped,
      passPct: total ? Number(((passed / total) * 100).toFixed(2)) : 0,
      failPct: total ? Number(((failed / total) * 100).toFixed(2)) : 0,
      durationMs,
    },
    moduleSummary,
    results,
  };

  const jsonPath = path.join(reportsDir, 'appium-results.json');
  const xlsxPath = path.join(reportsDir, 'appium-test-report.xlsx');
  fs.writeFileSync(jsonPath, JSON.stringify(reportPayload, null, 2));

  const pyGen = spawnSync(
    'python3',
    [
      path.resolve(__dirname, '../../shared/excel-utils/generate_test_report.py'),
      '--input',
      jsonPath,
      '--output',
      xlsxPath,
      '--suite',
      'Appium',
    ],
    { encoding: 'utf8' },
  );

  if (pyGen.status !== 0) {
    await generateExcelFallback(reportPayload, xlsxPath);
  }

  console.log(
    `Appium Suite finished: Total=${total}, Passed=${passed}, Failed=${failed}, Skipped=${skipped}`,
  );
  console.log(`Excel report written to ${xlsxPath}`);

  if (failed > 0 || !appiumReachable) {
    process.exitCode = 1;
  }

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Appium runner error:', err);
  process.exit(1);
});

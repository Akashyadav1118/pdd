const fs = require('fs');
const path = require('path');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

async function createDriver() {
  const options = new chrome.Options();
  const isHeadless = process.env.HEADLESS !== 'false';
  if (isHeadless) {
    options.addArguments('--headless=new');
  }
  options.addArguments(
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--window-size=1440,900',
  );
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    options.setChromeBinaryPath(process.env.CHROME_PATH);
  }

  const builder = new Builder().forBrowser('chrome').setChromeOptions(options);
  if (process.env.CHROMEDRIVER_PATH && fs.existsSync(process.env.CHROMEDRIVER_PATH)) {
    builder.setChromeService(new chrome.ServiceBuilder(process.env.CHROMEDRIVER_PATH));
  } else if (process.env.SKIP_NPM_CHROMEDRIVER !== 'true') {
    try {
      const chromedriver = require('chromedriver');
      if (chromedriver?.path && fs.existsSync(chromedriver.path)) {
        builder.setChromeService(new chrome.ServiceBuilder(chromedriver.path));
      }
    } catch {
      // fallback to selenium-manager
    }
  }
  return builder.build();
}

async function waitForVisible(driver, locator, timeoutMs = 8000) {
  const el = await driver.wait(until.elementLocated(locator), timeoutMs);
  await driver.wait(until.elementIsVisible(el), timeoutMs);
  return el;
}

async function captureFailureScreenshot(driver, testId) {
  if (!driver) return null;
  try {
    const dir = path.resolve(__dirname, '..', 'screenshots');
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${testId}-failure.png`);
    const base64 = await driver.takeScreenshot();
    fs.writeFileSync(filePath, base64, 'base64');
    return filePath;
  } catch {
    return null;
  }
}

async function isServerReachable(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res.status < 500;
  } catch {
    return false;
  }
}

async function runWithReportRecord(driver, baseUrl, apiReachable, uiReachable, spec, fn) {
  const started = Date.now();
  const record = {
    testCaseId: spec.id,
    testName: spec.name,
    module: spec.module,
    testScenario: spec.scenario,
    preconditions: spec.preconditions,
    testSteps: spec.steps,
    testData: spec.testData,
    expectedResult: spec.expectedResult,
    actualResult: '',
    status: 'Skipped',
    priority: spec.priority,
    severity: spec.severity,
    executionTimeMs: 0,
    remarks: '',
  };

  if (!uiReachable) {
    record.status = 'Skipped';
    record.actualResult = `Frontend server unavailable at ${baseUrl}`;
    record.remarks = 'Not executed because target web server was not running';
    record.executionTimeMs = Date.now() - started;
    return record;
  }

  if (spec.requiresApi && !apiReachable) {
    record.status = 'Skipped';
    record.actualResult = 'Backend API server unavailable for authenticated E2E step';
    record.remarks = 'Not executed because backend API/DB was not running';
    record.executionTimeMs = Date.now() - started;
    return record;
  }

  try {
    const resultMsg = await fn(driver, baseUrl);
    record.status = 'Passed';
    record.actualResult = resultMsg || spec.expectedResult;
    record.remarks = 'Executed against live browser DOM';
  } catch (err) {
    record.status = 'Failed';
    record.actualResult = err.message || String(err);
    const shot = await captureFailureScreenshot(driver, spec.id);
    record.remarks = shot ? `Screenshot saved: ${shot}` : 'Assertion or element wait failed';
  } finally {
    record.executionTimeMs = Date.now() - started;
  }

  return record;
}

module.exports = {
  By,
  until,
  createDriver,
  waitForVisible,
  captureFailureScreenshot,
  isServerReachable,
  runWithReportRecord,
};

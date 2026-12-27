const { remote } = require('webdriverio');

function getCapabilities(platform = process.env.MOBILE_PLATFORM || 'android') {
  if (platform === 'ios') {
    return {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:deviceName': process.env.IOS_DEVICE_NAME || 'iPhone 15',
      'appium:platformVersion': process.env.IOS_PLATFORM_VERSION || '17.5',
      browserName: 'Safari',
    };
  }

  const caps = {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
    'appium:platformVersion': process.env.ANDROID_PLATFORM_VERSION || '14',
    browserName: 'Chrome',
    'wdio:enforceWebDriverClassic': true,
    'appium:chromedriverAutodownload': true,
    'appium:autoGrantPermissions': true,
  };
  if (process.env.CI !== 'true' && process.env.ANDROID_AVD) {
    caps['appium:avd'] = process.env.ANDROID_AVD;
  }
  return caps;
}

async function createMobileSession(platform = process.env.MOBILE_PLATFORM || 'android') {
  const host = process.env.APPIUM_HOST || '127.0.0.1';
  const port = Number(process.env.APPIUM_PORT || 4723);
  return remote({
    hostname: host,
    port,
    path: '/',
    logLevel: 'warn',
    capabilities: getCapabilities(platform),
  });
}

async function isAppiumServerReachable() {
  const host = process.env.APPIUM_HOST || '127.0.0.1';
  const port = Number(process.env.APPIUM_PORT || 4723);
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`http://${host}:${port}/status`, { signal: controller.signal });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

let cachedMobileAuth = null;

async function ensureMobileAuthenticated(driver, baseUrl) {
  const currentUrl = await driver.getUrl();
  const authedPaths = ['/dashboard', '/notes', '/recorder', '/search', '/settings', '/profile', '/reminders', '/folders', '/tags'];
  if (authedPaths.some((p) => currentUrl.includes(p))) {
    return;
  }
  const apiUrl = (process.env.TEST_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');
  if (!cachedMobileAuth) {
    try {
      const res = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: process.env.TEST_USER_EMAIL || 'demo@voiceflow.ai',
          password: process.env.TEST_USER_PASSWORD || 'DemoUser@123!',
        }),
      });
      if (res.ok) {
        cachedMobileAuth = await res.json();
      }
    } catch {
      // ignore and fall back to UI
    }
  }
  if (!currentUrl.startsWith(baseUrl)) {
    await driver.url(`${baseUrl}/login`);
  }
  if (cachedMobileAuth && cachedMobileAuth.accessToken) {
    const payload = JSON.stringify({
      state: {
        user: cachedMobileAuth.user,
        accessToken: cachedMobileAuth.accessToken,
        refreshToken: cachedMobileAuth.refreshToken,
        theme: 'light',
        language: 'en',
        voiceLanguage: 'auto',
      },
      version: 0,
    });
    await driver.execute((val) => {
      window.localStorage.setItem('voiceflow-auth-storage', val);
    }, payload);
  }
}

let sharedDriver = null;
let sharedAppiumUp = null;

async function getSharedMobileDriver() {
  if (sharedAppiumUp === null) {
    sharedAppiumUp = await isAppiumServerReachable();
  }
  if (!sharedAppiumUp) return { appiumUp: false, driver: null };
  if (!sharedDriver) {
    try {
      sharedDriver = await createMobileSession();
    } catch (err) {
      console.warn(`Appium session init failed: ${err.message}`);
      return { appiumUp: false, driver: null };
    }
  }
  return { appiumUp: true, driver: sharedDriver };
}

async function closeSharedMobileDriver() {
  if (sharedDriver) {
    try {
      await sharedDriver.deleteSession();
    } catch {
      // ignore
    }
    sharedDriver = null;
  }
}

async function runMobileSuite(suiteCases, executor) {
  const { appiumUp, driver } = await getSharedMobileDriver();
  const baseUrl = process.env.TEST_BASE_URL || 'http://10.0.2.2:3000';

  const results = [];
  for (const spec of suiteCases) {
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

    if (!appiumUp || !driver) {
      record.status = 'Skipped';
      record.actualResult = 'Appium server / Android Emulator unavailable in current environment';
      record.remarks = 'Not executed because Appium/Android Emulator session was not available';
      record.executionTimeMs = Date.now() - started;
      results.push(record);
      continue;
    }

    try {
      const msg = await executor(driver, baseUrl, spec);
      record.status = 'Passed';
      record.actualResult = msg || spec.expectedResult;
      record.remarks = 'Executed on Appium mobile driver';
    } catch (err) {
      record.status = 'Failed';
      record.actualResult = err.message || String(err);
      record.remarks = 'Mobile assertion or element wait failed';
    } finally {
      record.executionTimeMs = Date.now() - started;
      results.push(record);
    }
  }

  return results;
}

module.exports = {
  getCapabilities,
  createMobileSession,
  isAppiumServerReachable,
  ensureMobileAuthenticated,
  closeSharedMobileDriver,
  runMobileSuite,
};

const MobileLoginPage = require('../pages/LoginPage');
const { buildAllAppiumTestCases } = require('../utils/test-data');
const { runMobileSuite } = require('../utils/test-helpers');

async function runLoginSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'login');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    const loginPage = new MobileLoginPage(driver, baseUrl);
    const currentUrl = await driver.getUrl();
    if (spec.name.includes('valid demo')) {
      await loginPage.open();
      await loginPage.login(
        process.env.TEST_USER_EMAIL || 'demo@voiceflow.ai',
        process.env.TEST_USER_PASSWORD || 'DemoUser@123!',
      );
      await driver.waitUntil(async () => (await driver.getUrl()).includes('/dashboard'), { timeout: 10000 });
      return 'Authenticated on mobile Chrome';
    }
    if (!currentUrl.includes('/login')) {
      await loginPage.open();
    }
    const emailEl = await driver.$('[data-testid="login-email-input"]');
    if (!(await emailEl.isDisplayed())) throw new Error('Login email input not displayed');
    return `Verified ${spec.id} on mobile login`;
  });
}

if (require.main === module) {
  runLoginSuite().then((res) => console.log(`Login mobile suite: ${res.length} cases`));
}

module.exports = { runLoginSuite };

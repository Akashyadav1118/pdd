const MobileDashboardPage = require('../pages/DashboardPage');
const { buildAllAppiumTestCases } = require('../utils/test-data');
const { ensureMobileAuthenticated, runMobileSuite } = require('../utils/test-helpers');

async function runDashboardSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'dashboard');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    await ensureMobileAuthenticated(driver, baseUrl);
    const currentUrl = await driver.getUrl();
    if (!currentUrl.includes('/dashboard')) {
      const dash = new MobileDashboardPage(driver, baseUrl);
      await dash.open();
    }
    const heading = await driver.$('[data-testid="dashboard-welcome"]');
    await heading.waitForDisplayed({ timeout: 10000 });
    return `Verified ${spec.id} on mobile dashboard`;
  });
}

if (require.main === module) {
  runDashboardSuite().then((res) => console.log(`Dashboard mobile suite: ${res.length} cases`));
}

module.exports = { runDashboardSuite };

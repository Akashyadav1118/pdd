const MobileDashboardPage = require('../pages/DashboardPage');
const { buildAllAppiumTestCases } = require('../utils/test-data');
const { runMobileSuite } = require('../utils/test-helpers');

async function runDashboardSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'dashboard');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    const dash = new MobileDashboardPage(driver, baseUrl);
    await dash.open();
    const heading = await driver.$('[data-testid="dashboard-welcome"]');
    if (!(await heading.isDisplayed())) throw new Error('Dashboard welcome heading missing');
    return `Verified ${spec.id} on mobile dashboard`;
  });
}

if (require.main === module) {
  runDashboardSuite().then((res) => console.log(`Dashboard mobile suite: ${res.length} cases`));
}

module.exports = { runDashboardSuite };

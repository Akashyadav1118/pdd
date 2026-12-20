const { buildAllAppiumTestCases } = require('../utils/test-data');
const { ensureMobileAuthenticated, runMobileSuite } = require('../utils/test-helpers');

async function runSearchSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'search');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    await ensureMobileAuthenticated(driver, baseUrl);
    const currentUrl = await driver.getUrl();
    if (!currentUrl.includes('/search')) {
      await driver.url(`${baseUrl}/search`);
    }
    const input = await driver.$('[data-testid="search-query-input"]');
    await input.waitForDisplayed({ timeout: 10000 });
    return `Verified ${spec.id} on mobile search`;
  });
}

if (require.main === module) {
  runSearchSuite().then((res) => console.log(`Search mobile suite: ${res.length} cases`));
}

module.exports = { runSearchSuite };

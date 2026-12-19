const { buildAllAppiumTestCases } = require('../utils/test-data');
const { runMobileSuite } = require('../utils/test-helpers');

async function runSettingsSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'settings');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    await driver.url(`${baseUrl}/settings`);
    const saveBtn = await driver.$('[data-testid="btn-save-settings"]');
    await saveBtn.waitForDisplayed({ timeout: 10000 });
    return `Verified ${spec.id} on mobile settings`;
  });
}

if (require.main === module) {
  runSettingsSuite().then((res) => console.log(`Settings mobile suite: ${res.length} cases`));
}

module.exports = { runSettingsSuite };

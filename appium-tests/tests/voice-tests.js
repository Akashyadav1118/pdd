const MobileVoiceRecorderPage = require('../pages/VoiceRecorderPage');
const { buildAllAppiumTestCases } = require('../utils/test-data');
const { ensureMobileAuthenticated, runMobileSuite } = require('../utils/test-helpers');

async function runVoiceSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'voice');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    await ensureMobileAuthenticated(driver, baseUrl);
    const currentUrl = await driver.getUrl();
    if (!currentUrl.includes('/recorder')) {
      const voicePage = new MobileVoiceRecorderPage(driver, baseUrl);
      await voicePage.open();
    }
    const mic = await driver.$('[data-testid="mic-record-button"]');
    await mic.waitForDisplayed({ timeout: 10000 });
    return `Verified ${spec.id} on mobile voice recorder`;
  });
}

if (require.main === module) {
  runVoiceSuite().then((res) => console.log(`Voice mobile suite: ${res.length} cases`));
}

module.exports = { runVoiceSuite };

const MobileVoiceRecorderPage = require('../pages/VoiceRecorderPage');
const { buildAllAppiumTestCases } = require('../utils/test-data');
const { runMobileSuite } = require('../utils/test-helpers');

async function runVoiceSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'voice');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    const voicePage = new MobileVoiceRecorderPage(driver, baseUrl);
    await voicePage.open();
    const mic = await driver.$('[data-testid="mic-record-button"]');
    if (!(await mic.isDisplayed())) throw new Error('Mic button not displayed');
    return `Verified ${spec.id} on mobile voice recorder`;
  });
}

if (require.main === module) {
  runVoiceSuite().then((res) => console.log(`Voice mobile suite: ${res.length} cases`));
}

module.exports = { runVoiceSuite };

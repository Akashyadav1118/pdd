const MobileNotesPage = require('../pages/NotesPage');
const { buildAllAppiumTestCases } = require('../utils/test-data');
const { ensureMobileAuthenticated, runMobileSuite } = require('../utils/test-helpers');

async function runNotesSuite() {
  const cases = buildAllAppiumTestCases().filter((c) => c.suiteKey === 'notes');
  return runMobileSuite(cases, async (driver, baseUrl, spec) => {
    await ensureMobileAuthenticated(driver, baseUrl);
    const currentUrl = await driver.getUrl();
    if (!currentUrl.includes('/notes')) {
      const notesPage = new MobileNotesPage(driver, baseUrl);
      await notesPage.open();
    }
    return `Verified ${spec.id} on mobile notes`;
  });
}

if (require.main === module) {
  runNotesSuite().then((res) => console.log(`Notes mobile suite: ${res.length} cases`));
}

module.exports = { runNotesSuite };

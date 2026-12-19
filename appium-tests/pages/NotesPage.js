class MobileNotesPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
  }

  async open() {
    await this.driver.url(`${this.baseUrl}/notes`);
    const btn = await this.driver.$('[data-testid="btn-open-create-note"]');
    await btn.waitForDisplayed({ timeout: 10000 });
  }
}

module.exports = MobileNotesPage;

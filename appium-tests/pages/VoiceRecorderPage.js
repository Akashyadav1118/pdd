class MobileVoiceRecorderPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
  }

  async open() {
    await this.driver.url(`${this.baseUrl}/recorder`);
    const mic = await this.driver.$('[data-testid="mic-record-button"]');
    await mic.waitForDisplayed({ timeout: 10000 });
  }
}

module.exports = MobileVoiceRecorderPage;

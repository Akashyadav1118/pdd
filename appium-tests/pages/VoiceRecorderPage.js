class MobileVoiceRecorderPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
  }

  async open() {
    await this.driver.url(`${this.baseUrl}/recorder`);
    const mic = await this.driver.$('[data-testid="mic-record-button"]');
    await mic.waitForExist({ timeout: 20000 });
    await mic.scrollIntoView();
  }
}

module.exports = MobileVoiceRecorderPage;

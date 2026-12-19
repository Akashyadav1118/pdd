class MobileLoginPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
  }

  async open() {
    await this.driver.url(`${this.baseUrl}/login`);
    const email = await this.driver.$('[data-testid="login-email-input"]');
    await email.waitForDisplayed({ timeout: 10000 });
  }

  async login(email, password) {
    const emailEl = await this.driver.$('[data-testid="login-email-input"]');
    await emailEl.setValue(email);
    const passEl = await this.driver.$('[data-testid="login-password-input"]');
    await passEl.setValue(password);
    const submitBtn = await this.driver.$('[data-testid="login-submit-button"]');
    await submitBtn.click();
  }
}

module.exports = MobileLoginPage;

class MobileDashboardPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
  }

  async open() {
    await this.driver.url(`${this.baseUrl}/dashboard`);
    const heading = await this.driver.$('[data-testid="dashboard-welcome"]');
    await heading.waitForDisplayed({ timeout: 10000 });
  }

  async openMobileMenu() {
    const toggle = await this.driver.$('[data-testid="mobile-menu-toggle"]');
    await toggle.waitForDisplayed({ timeout: 8000 });
    await toggle.click();
  }
}

module.exports = MobileDashboardPage;

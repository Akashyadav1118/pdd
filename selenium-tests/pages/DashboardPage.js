const { By, until } = require('selenium-webdriver');

class DashboardPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
    this.welcomeHeading = By.css('[data-testid="dashboard-welcome"]');
    this.kpiTotalNotes = By.css('[data-testid="kpi-total-notes"]');
    this.kpiNotesToday = By.css('[data-testid="kpi-notes-today"]');
    this.kpiAiUsage = By.css('[data-testid="kpi-ai-usage"]');
    this.kpiStorage = By.css('[data-testid="kpi-storage-usage"]');
    this.weeklyChart = By.css('[data-testid="weekly-activity-chart"]');
    this.categoryChart = By.css('[data-testid="category-analytics-chart"]');
    this.recentNotesPanel = By.css('[data-testid="recent-notes-panel"]');
    this.remindersPanel = By.css('[data-testid="reminders-overview-panel"]');
    this.themeToggle = By.css('[data-testid="theme-toggle"]');
    this.logoutButton = By.css('[data-testid="logout-button"]');
  }

  async open() {
    await this.driver.get(`${this.baseUrl}/dashboard`);
    await this.driver.wait(until.elementLocated(this.welcomeHeading), 10000);
  }

  async toggleTheme() {
    const btn = await this.driver.wait(until.elementLocated(this.themeToggle), 10000);
    await btn.click();
  }

  async logout() {
    const btn = await this.driver.wait(until.elementLocated(this.logoutButton), 10000);
    await btn.click();
  }
}

module.exports = DashboardPage;

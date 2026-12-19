const { By, until } = require('selenium-webdriver');

class LoginPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
    this.emailInput = By.css('[data-testid="login-email-input"]');
    this.passwordInput = By.css('[data-testid="login-password-input"]');
    this.submitButton = By.css('[data-testid="login-submit-button"]');
    this.emailError = By.css('[data-testid="login-email-error"]');
    this.passwordError = By.css('[data-testid="login-password-error"]');
    this.serverError = By.css('[data-testid="login-server-error"]');
    this.googleOAuthButton = By.css('[data-testid="google-oauth-button"]');
    this.registerLink = By.css('[data-testid="register-link"]');
    this.forgotPasswordLink = By.css('[data-testid="forgot-password-link"]');
  }

  async open() {
    await this.driver.get(`${this.baseUrl}/login`);
    await this.driver.wait(until.elementLocated(this.emailInput), 10000);
  }

  async openRegister() {
    await this.driver.get(`${this.baseUrl}/register`);
    await this.driver.wait(until.elementLocated(By.css('[data-testid="register-name-input"]')), 10000);
  }

  async login(email, password) {
    const emailEl = await this.driver.wait(until.elementLocated(this.emailInput), 10000);
    await emailEl.clear();
    if (email) await emailEl.sendKeys(email);

    const passEl = await this.driver.findElement(this.passwordInput);
    await passEl.clear();
    if (password) await passEl.sendKeys(password);

    await this.driver.findElement(this.submitButton).click();
  }

  async registerUser(name, email, password, confirmPassword = password) {
    await this.openRegister();
    const nameEl = await this.driver.findElement(By.css('[data-testid="register-name-input"]'));
    await nameEl.clear();
    if (name) await nameEl.sendKeys(name);

    const emailEl = await this.driver.findElement(By.css('[data-testid="register-email-input"]'));
    await emailEl.clear();
    if (email) await emailEl.sendKeys(email);

    const passEl = await this.driver.findElement(By.css('[data-testid="register-password-input"]'));
    await passEl.clear();
    if (password) await passEl.sendKeys(password);

    const confirmEl = await this.driver.findElement(By.css('[data-testid="register-confirm-input"]'));
    await confirmEl.clear();
    if (confirmPassword) await confirmEl.sendKeys(confirmPassword);

    await this.driver.findElement(By.css('[data-testid="register-submit-button"]')).click();
  }
}

module.exports = LoginPage;

const { By, until } = require('selenium-webdriver');

class NotesPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
    this.openCreateBtn = By.css('[data-testid="btn-open-create-note"]');
    this.titleInput = By.css('[data-testid="create-note-title"]');
    this.contentInput = By.css('[data-testid="create-note-content"]');
    this.categoryInput = By.css('[data-testid="create-note-category"]');
    this.tagsInput = By.css('[data-testid="create-note-tags"]');
    this.submitCreateBtn = By.css('[data-testid="btn-submit-create-note"]');
    this.notesGrid = By.css('[data-testid="notes-grid"]');
  }

  async open() {
    await this.driver.get(`${this.baseUrl}/notes`);
    await this.driver.wait(until.elementLocated(this.openCreateBtn), 10000);
  }

  async createNote({ title, content, category = 'Work', tags = 'e2e' }) {
    await this.driver.findElement(this.openCreateBtn).click();
    const titleEl = await this.driver.wait(until.elementLocated(this.titleInput), 5000);
    await titleEl.sendKeys(title);
    await this.driver.findElement(this.contentInput).sendKeys(content);
    const catEl = await this.driver.findElement(this.categoryInput);
    await catEl.clear();
    await catEl.sendKeys(category);
    await this.driver.findElement(this.tagsInput).sendKeys(tags);
    await this.driver.findElement(this.submitCreateBtn).click();
  }

  async switchTab(tabName) {
    await this.driver.findElement(By.css(`[data-testid="notes-tab-${tabName}"]`)).click();
  }
}

module.exports = NotesPage;

const { By, until } = require('selenium-webdriver');

class VoiceRecorderPage {
  constructor(driver, baseUrl) {
    this.driver = driver;
    this.baseUrl = baseUrl;
    this.micButton = By.css('[data-testid="mic-record-button"]');
    this.statusBadge = By.css('[data-testid="recording-status-badge"]');
    this.timer = By.css('[data-testid="recording-timer"]');
    this.waveform = By.css('[data-testid="audio-waveform"]');
    this.transcriptPreview = By.css('[data-testid="transcription-preview"]');
    this.saveButton = By.css('[data-testid="btn-save-voice-note"]');
    this.voiceCommandInput = By.css('[data-testid="voice-command-input"]');
    this.runCommandBtn = By.css('[data-testid="btn-run-voice-command"]');
  }

  async open() {
    await this.driver.get(`${this.baseUrl}/recorder`);
    await this.driver.wait(until.elementLocated(this.micButton), 10000);
  }
}

module.exports = VoiceRecorderPage;

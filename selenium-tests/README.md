# Selenium E2E Test Suite — VoiceFlow AI

Comprehensive Page Object Model (POM) E2E suite using Selenium WebDriver, Chrome (supports headless CI), explicit waits, and automated Excel reporting (`reports/selenium-test-report.xlsx`).

## Coverage
- **310 distinct test cases** (`SEL-001` through `SEL-310`) across 30 modules:
  Registration, Login, Logout, Auth Validation, Dashboard, Note Creation/Editing/Deletion/Restoration, Voice Recording, Audio Upload, Transcription, AI Summarization, Search, Folders, Tags, Reminders, Notifications, Profile, Settings, Dark/Light Mode, Responsive UI, Accessibility, Error Handling, API Integration, Security UI Behavior, Admin UI, Pagination, and Export.

## Run Locally
```bash
npm install
HEADLESS=true npm test
```

## Excel Report
Automatically generates `reports/selenium-test-report.xlsx` with 5 sheets:
1. `Test Summary`
2. `Test Case Details`
3. `Module-wise Summary`
4. `Failed Tests`
5. `Execution Statistics`

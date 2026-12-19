# Appium Mobile E2E Test Suite — VoiceFlow AI

Page Object Model mobile E2E testing suite (**310 distinct test cases**, `APP-001` through `APP-310`) built with WebdriverIO and Appium.

## Supported Platforms
- **Android Emulator** (`UiAutomator2` + Chrome) — configured via `ANDROID_DEVICE_NAME`, `ANDROID_AVD`, `ANDROID_PLATFORM_VERSION`.
- **iOS Simulator (macOS optional)** (`XCUITest` + Safari) — run via `npm run test:ios` on macOS hosts with Xcode installed.

## Run Locally
```bash
npm install
# Start Appium server (port 4723) and Android Emulator, then:
npm test
```

## Excel Report
Automatically generates `reports/appium-test-report.xlsx` with:
1. `Test Summary`
2. `Test Case Details`
3. `Module-wise Summary`
4. `Failed Tests`
5. `Execution Statistics`

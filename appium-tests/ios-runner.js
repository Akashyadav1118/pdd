/**
 * Optional macOS iOS Simulator Runner for VoiceFlow AI Appium Suite.
 * Requires macOS with Xcode Simulator and Appium XCUITest driver installed.
 */
if (process.platform !== 'darwin') {
  console.log(
    'iOS Simulator runner skipped: macOS (darwin) with Xcode and XCUITest is required. Current OS:',
    process.platform,
  );
  process.exit(0);
}

process.env.MOBILE_PLATFORM = 'ios';
require('./tests/run-all');

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ai.voiceflow.notes',
  appName: 'VoiceFlow AI',
  webDir: '../frontend/.next/standalone',
  server: {
    url: process.env.MOBILE_WEB_URL || 'http://10.0.2.2:3000',
    cleartext: true,
  },
};

export default config;

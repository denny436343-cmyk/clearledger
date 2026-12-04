import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.clearledger.mobile',
  appName: 'ClearLedger',
  webDir: 'dist',
  android: {
    backgroundColor: '#0b1015',
    allowMixedContent: false,
  },
};

export default config;

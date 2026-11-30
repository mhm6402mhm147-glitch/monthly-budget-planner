import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.monthlybudget.planner',
  appName: 'Monthly Budget Planner',
  webDir: 'www',
  ios: {
    scheme: 'App',
    contentInset: 'never',
  },
};

export default config;

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.monthlybudget.planner',
  appName: 'Monthly Budget Planner',
  webDir: 'www',
  backgroundColor: '#0F4C5C',
  server: {
    androidScheme: 'https',
  },
};

export default config;

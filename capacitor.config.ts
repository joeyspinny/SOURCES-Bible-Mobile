import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.codexandscroll.mobile',
  appName: 'Where did it come from Bible',
  webDir: 'dist',
  backgroundColor: '#020308',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#020308',
      overlaysWebView: true,
    },
  },
};

export default config;

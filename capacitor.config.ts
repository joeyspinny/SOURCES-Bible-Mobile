import { existsSync } from 'node:fs';
import type { CapacitorConfig } from '@capacitor/cli';

const resolveWebDir = (): string => {
  if (process.env.CAP_WEB_DIR) {
    return process.env.CAP_WEB_DIR;
  }
  if (existsSync('dist')) {
    return 'dist';
  }
  if (existsSync('dist-native')) {
    return 'dist-native';
  }
  return 'dist';
};

const config: CapacitorConfig = {
  appId: 'org.codexandscroll.mobile',
  appName: 'SOURCES Bible',
  webDir: resolveWebDir(),
  backgroundColor: '#0b0e14',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    allowNavigation: [
      'sources-bible-ops.sources-bible.workers.dev',
      'sources-bible-mobile.pages.dev',
      'accounts.google.com',
      'github.com',
    ],
  },
  plugins: {
    StatusBar: {
      // Capacitor StatusBar 'DARK' = light text/icons over a dark obsidian status bar.
      style: 'DARK',
      backgroundColor: '#0b0e14',
      overlaysWebView: true,
    },
    CapacitorHttp: {
      // Keep disabled so standard WebView fetch() and Cache API work seamlessly for offline packs.
      enabled: false,
    },
  },
};

export default config;

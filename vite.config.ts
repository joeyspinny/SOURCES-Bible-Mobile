import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const BUILD_ID = process.env.GITHUB_SHA
  ? `${process.env.GITHUB_SHA.slice(0, 10)}-${Date.now()}`
  : String(Date.now());

function writeVersionManifest(): Plugin {
  return {
    name: 'write-version-manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(
          {
            buildId: BUILD_ID,
            builtAt: new Date().toISOString(),
          },
          null,
          2,
        ),
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), writeVersionManifest()],
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules\\three')) {
            return 'vendor-three';
          }
          if (id.includes('src/data/bibleDataset.json') || id.includes('src\\data\\bibleDataset.json')) {
            return 'bible-dataset';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5174,
    host: true,
    allowedHosts: true,
    fs: {
      allow: ['..'],
    },
    proxy: {
      '/api/pixels': {
        target: 'http://localhost:5175',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4174,
    host: true,
    allowedHosts: true,
    proxy: {
      '/api/pixels': {
        target: 'http://localhost:5175',
        changeOrigin: true,
      },
    },
  },
});

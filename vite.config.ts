import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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

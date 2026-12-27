import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { card } from './vite.card';
import { threshold } from './vite.threshold';

// https://vitejs.dev/config/
export default defineConfig({
  // GitHub Pages serves a project site from /<repo>/, so the build needs to know
  // its own prefix. Everything that loads data goes through import.meta.env.BASE_URL.
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react(), card(), threshold()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@utils': path.resolve(__dirname, './src/utils'),
      '@types': path.resolve(__dirname, './src/types'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@services': path.resolve(__dirname, './src/services'),
      '@assets': path.resolve(__dirname, './src/assets'),
    },
  },
  server: {
    port: 3000,
    open: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      // The living archive with the analytical dashboard behind it, and the pieces of
      // docs/INSTALLATION.md. Each kiosk loads only its own bundle — the touchscreen never
      // ships the sensor code, and the outdoor piece never ships Leaflet.
      input: {
        main: path.resolve(__dirname, 'index.html'),
        indoor: path.resolve(__dirname, 'indoor.html'),
        outdoor: path.resolve(__dirname, 'outdoor.html'),
        pocket: path.resolve(__dirname, 'pocket.html'),
      },
      output: {
        manualChunks: {
          three: ['three'],
          'react-vendor': ['react', 'react-dom'],
          'map-vendor': ['leaflet', 'react-leaflet'],
          'ui-vendor': ['lucide-react'],
        },
      },
    },
  },
  optimizeDeps: {
    include: ['leaflet', 'react-leaflet'],
  },
});

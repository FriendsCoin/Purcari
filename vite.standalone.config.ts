import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { card } from './vite.card';

/**
 * Build config for the self-contained single-file version of the installation.
 *
 * Everything lands in one chunk with no code splitting, so the post-build step
 * has exactly one script and one stylesheet to inline.
 */
export default defineConfig({
  // What the page needs from there is folded in by scripts/build-standalone.mjs.
  publicDir: false,
  plugins: [react(), card({ alone: true })],
  // The page has everything in it from the start, so it carries only the full sizes.
  define: { 'import.meta.env.VITE_ONE_FILE': '"yes"' },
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
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    sourcemap: false,
    // Everything goes inside; the largest is the baked garden, about 3 MB.
    assetsInlineLimit: 16 * 1024 * 1024,
    rollupOptions: {
      input: path.resolve(__dirname, 'standalone.html'),
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'app.js',
        assetFileNames: 'app.[ext]',
      },
    },
  },
});

import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { threshold } from './vite.threshold';

/** The two files of data, and the page under the name a host opens by itself. */
const furnish = (): Plugin => ({
  name: 'purcari-furnish',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const fileName of ['installation.json', 'landscape.json'])
      this.emitFile({
        type: 'asset',
        fileName,
        source: readFileSync(path.resolve(__dirname, 'public', fileName)),
      });
    bundle['standalone.html'].fileName = 'index.html';
  },
});

/**
 * Build config for the installation alone as a folder of files, for a host that serves
 * them: the page opens on a few hundred kilobytes and asks for the rest as it is needed.
 */
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), threshold(), furnish()],
  build: {
    outDir: 'dist-page',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'standalone.html'),
      output: { manualChunks: { three: ['three'], 'react-vendor': ['react', 'react-dom'] } },
    },
  },
});

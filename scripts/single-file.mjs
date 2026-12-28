/**
 * The whole installation as one HTML file, for places that serve a page and
 * nothing beside it: code, styles, imagery and animals inlined, no requests.
 *
 *   npm run single-file   -> dist/le-choeur.html
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const TYPES = { jpg: 'image/jpeg', bin: 'application/octet-stream' };

/** Every '/installation/x' in the sources becomes the file itself. */
const inline = {
  name: 'inline-installation-assets',
  setup(b) {
    b.onLoad(
      { filter: /src\/installation\/data\/(basemap\.json|bestiary\.ts)$/ },
      async ({ path }) => {
        let text = await readFile(path, 'utf8');
        for (const [, file] of text.matchAll(/["']\/installation\/([\w.-]+)["']/g)) {
          const data = await readFile(new URL(`../public/installation/${file}`, import.meta.url));
          const uri = `data:${TYPES[file.split('.').pop()]};base64,${data.toString('base64')}`;
          text = text.replace(`/installation/${file}`, () => uri);
        }
        return { contents: text, loader: path.endsWith('.json') ? 'json' : 'ts' };
      }
    );
  },
};

const { outputFiles } = await build({
  entryPoints: ['src/installation/main.tsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  jsx: 'automatic',
  charset: 'utf8',
  define: { 'process.env.NODE_ENV': '"production"' },
  outdir: 'dist',
  write: false,
  plugins: [inline],
});
const js = outputFiles.find(f => f.path.endsWith('.js')).text.replaceAll('</script', '<\\/script');
const css = outputFiles.find(f => f.path.endsWith('.css')).text;

const shell = await readFile('installation.html', 'utf8');
const html = shell
  .replace(
    '</title>',
    () =>
      '</title>\n    <meta name="claude:search" content="An interactive 3D art installation about the wildlife of a wine estate, in French, English and Russian. A map of the vineyard opens ten chapters; tapping a circle calls up the animals recorded there as painted sculptures, and tapping a protected species wakes it from bronze. Dark, gold and wine-coloured; made for a wall touchscreen and for phones. Also: data art, biodiversity, bird chorus, camera traps, red book." />'
  )
  .replace('</head>', () => `<style>${css}</style>\n  </head>`)
  .replace(/<script type="module"[^>]*><\/script>/, () => `<script>${js}</script>`);

await mkdir('dist', { recursive: true });
await writeFile('dist/le-choeur.html', html);
console.log(`dist/le-choeur.html  ${(html.length / 1e6).toFixed(1)} MB`);

import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { ours } from './vite.card';

const words = path.resolve(__dirname, 'src/installation/ui/threshold.html');

/** What the first screen is set in; the rest of the type can come when it is called for. */
const TYPE =
  /(old-standard-tt-cyrillic-400-normal|old-standard-tt-latin-400-italic|golos-text-cyrillic-wght-normal).*\.woff2$/;
const DATA = ['installation.json', 'landscape.json'];

/** Before there is any script to say so: no scene for whoever came for the tables, no doors
 *  where nobody is to press them, and a word if the script itself was lost on the way. */
const SCRIPT = `(()=>{const r=document.getElementById('root');
if(location.hash==='#dashboard')r.textContent='';
if(/[?&]kiosk\\b/.test(location.search))r.querySelector('.caption__enter')?.remove();
addEventListener('error',e=>{const l=r.querySelector('.is-coming .caption__line');
if(l&&e.target?.tagName==='SCRIPT')l.textContent='Страница не загрузилась до конца. Обновите её.'},true)})()`;

/**
 * The first screen of the installation, written into the page itself: its words and its
 * dusk stand there while the scene is still on its way, in the very places where the scene
 * will find them. Type and data are asked for along with the script, not after it.
 */
export function threshold(): Plugin {
  return {
    name: 'purcari-threshold',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle, path: page }) {
        if (!ours(page)) return html;
        const tags: HtmlTagDescriptor[] = [];
        let made = html.replace(
          '<div id="root"></div>',
          () =>
            `<div id="root">${readFileSync(words, 'utf8').trim()}</div>\n    <script>${SCRIPT}</script>`
        );
        if (!bundle) return made;

        // The stylesheet goes inside: one journey less before anything can be painted.
        made = made.replace(
          /<link rel="stylesheet"[^>]*href="([^"]*\/)?(assets\/[^"]+\.css)"[^>]*>/,
          (link, base: string | undefined, file: string) => {
            const css = bundle[file];
            if (css?.type !== 'asset') return link;
            delete bundle[file];
            const at = `${base ?? ''}assets/`;
            return `<style>${String(css.source).replace(/url\(\.\//g, `url(${at}`)}</style>`;
          }
        );
        const base = /src="([^"]*)assets\/[^"]+\.js"/.exec(made)?.[1] ?? '/';
        const ahead = (file: string, as: string, more = {}) =>
          tags.push({
            tag: 'link',
            attrs: { rel: 'preload', as, href: base + file, crossorigin: true, ...more },
            injectTo: 'head',
          });
        for (const file of Object.keys(bundle))
          if (TYPE.test(file)) ahead(file, 'font', { type: 'font/woff2' });
        for (const file of DATA) ahead(file, 'fetch');
        return { html: made, tags };
      },
    },
  };
}

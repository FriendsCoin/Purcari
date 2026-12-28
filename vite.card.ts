import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/** What the piece says of itself wherever its link is pasted. */
const TITLE = 'Purcari — Живой архив';
const LINE =
  'Лето 2025 года на виноградниках Château Purcari: каждая птица в небе и каждая пара глаз в траве — одна настоящая запись. Восемь сцен, голоса птиц, снимки фотоловушек.';
const PICTURE = {
  file: 'preview.jpg',
  type: 'image/jpeg',
  width: 1200,
  height: 630,
  alt: 'Усадьба Château Purcari в сумерках: над прудом кружит стая птиц, в траве светятся глаза зверей',
};
const ICON = 'icon.svg';
export const CARD_FILES = [ICON, 'icon-32.png', 'apple-touch-icon.png', PICTURE.file];

/** Messengers take a picture only by its whole address. GitHub says itself whose site it
 *  builds; anywhere else it is told: SITE_URL=https://example.org npm run build */
const origin = () => {
  const { SITE_URL, GITHUB_ACTIONS, GITHUB_REPOSITORY_OWNER } = process.env;
  if (SITE_URL) return SITE_URL.replace(/\/+$/, '');
  return GITHUB_ACTIONS && GITHUB_REPOSITORY_OWNER
    ? `https://${GITHUB_REPOSITORY_OWNER.toLowerCase()}.github.io`
    : '';
};

/** The pages of the living archive; the repository builds others beside them. */
export const ours = (page: string) => /(^|\/)(index|standalone)\.html$/.test(page);

const plain = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const own = (file: string) => path.resolve(__dirname, 'public', file);

/**
 * Title, description, picture and icons, written before the styles: some of those who read a
 * page for its card stop long before its end. `alone` is for the page that has nothing
 * beside it: it carries the icon inside and has no picture to point at.
 */
export function card({ alone = false } = {}): Plugin {
  let base = '/';
  return {
    name: 'purcari-card',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path: page }) {
        if (!ours(page)) return html;
        // A relative base leaves the address of the folder itself to SITE_URL.
        const site = origin() + (base.startsWith('/') ? base : origin() && '/');
        const meta = (kind: 'name' | 'property', key: string, content: string | number) =>
          `<meta ${kind}="${key}" content="${plain(String(content))}" />`;
        const icons = alone
          ? [
              `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${readFileSync(own(ICON)).toString('base64')}" />`,
            ]
          : [
              `<link rel="icon" sizes="32x32" type="image/png" href="${base}icon-32.png" />`,
              `<link rel="icon" sizes="any" type="image/svg+xml" href="${base}${ICON}" />`,
              `<link rel="apple-touch-icon" href="${base}apple-touch-icon.png" />`,
            ];
        const shown = [
          ...(origin() ? [meta('property', 'og:url', site)] : []),
          meta('property', 'og:image', `${site || './'}${PICTURE.file}`),
          meta('property', 'og:image:type', PICTURE.type),
          meta('property', 'og:image:width', PICTURE.width),
          meta('property', 'og:image:height', PICTURE.height),
          meta('property', 'og:image:alt', PICTURE.alt),
          meta('name', 'twitter:card', 'summary_large_image'),
        ];
        const lines = [
          `<title>${plain(TITLE)}</title>`,
          meta('name', 'description', LINE),
          ...icons,
          meta('property', 'og:type', 'website'),
          meta('property', 'og:locale', 'ru_RU'),
          meta('property', 'og:site_name', 'Château Purcari'),
          meta('property', 'og:title', TITLE),
          meta('property', 'og:description', LINE),
          ...(alone ? [] : shown),
        ];
        for (const file of CARD_FILES)
          if (!existsSync(own(file))) throw new Error(`public/${file} is missing`);
        return html.replace(/<title>[^<]*<\/title>/, () => lines.join('\n    '));
      },
    },
  };
}

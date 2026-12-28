import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

interface Card {
  configResolved: (config: { base: string }) => void;
  transformIndexHtml: { handler: (html: string, page: { path: string }) => string };
}
// Belongs to the build, which has a tsconfig of its own.
const { card } = jest.requireActual<{ card: (o: { alone: boolean }) => Card }>(
  '../../../vite.card'
);

const root = resolve(__dirname, '../../..');
const env = process.env;

/** The head of a page as it is built for a given place. */
const page = (file: string, base: string, vars: Record<string, string> = {}, alone = false) => {
  process.env = { ...vars };
  const plugin = card({ alone });
  plugin.configResolved({ base });
  return plugin.transformIndexHtml.handler(readFileSync(resolve(root, file), 'utf8'), {
    path: `/${file}`,
  });
};
const said = (html: string, key: string) =>
  new RegExp(`(?:name|property)="${key}" content="([^"]*)"`).exec(html)?.[1];

describe('what a link to the piece shows', () => {
  afterEach(() => {
    process.env = env;
  });

  it.each(['index.html', 'standalone.html'])('has a name and a line of its own in %s', file => {
    const html = page(file, '/');
    expect(html).toContain('<html lang="ru">');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(said(html, 'og:title')).toBe('Purcari — Живой архив');
    expect(said(html, 'og:description')).toBe(said(html, 'description'));
    expect(said(html, 'description')?.length).toBeLessThan(200);
  });

  it.each(['indoor.html', 'outdoor.html', 'pocket.html'])('leaves %s its own', file => {
    expect(page(file, '/')).toBe(readFileSync(resolve(root, file), 'utf8'));
  });

  it('gives the picture by its whole address where the address is known', () => {
    const image = (base: string, vars = {}) => said(page('index.html', base, vars), 'og:image');
    const actions = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY_OWNER: 'Someone' };
    expect(image('/Piece/', actions)).toBe('https://someone.github.io/Piece/preview.jpg');
    expect(image('/', { SITE_URL: 'https://example.org/' })).toBe(
      'https://example.org/preview.jpg'
    );
    expect(image('./', { SITE_URL: 'https://example.org/piece' })).toBe(
      'https://example.org/piece/preview.jpg'
    );
    expect(image('./')).toBe('./preview.jpg');
  });

  it('asks for nothing from a page that stands alone', () => {
    const html = page('standalone.html', '/', {}, true);
    expect(html).toContain('href="data:image/svg+xml;base64,');
    expect(html).not.toMatch(/(?:href|content)="[^"]*\.(?:png|svg|jpg)"/);
  });

  it('has a picture of the size it promises, light enough for a messenger', () => {
    const file = resolve(root, 'public/preview.jpg');
    const jpeg = readFileSync(file);
    // Walk the segments to the frame header.
    let at = 2;
    while (jpeg[at + 1] < 0xc0 || jpeg[at + 1] > 0xc2) at += 2 + jpeg.readUInt16BE(at + 2);
    const html = page('index.html', '/');
    expect(String(jpeg.readUInt16BE(at + 7))).toBe(said(html, 'og:image:width'));
    expect(String(jpeg.readUInt16BE(at + 5))).toBe(said(html, 'og:image:height'));
    expect(statSync(file).size).toBeLessThan(300_000);
  });
});

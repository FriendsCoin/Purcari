import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Archive } from '../data';
import { shotOf, SHOTS, stampOf } from '../shots';

const here = (path: string) => resolve(__dirname, '..', path);
const { species, meta } = JSON.parse(
  readFileSync(resolve(__dirname, '../../../public/installation.json'), 'utf8')
) as Archive;

describe('the photographs of the camera traps', () => {
  it('are all there, the large and the small, and light enough', () => {
    for (const { id } of SHOTS) {
      for (const [file, most] of [
        [`assets/shots/${id}.webp`, 300],
        [`assets/shots/${id}-small.webp`, 30],
      ] as const) {
        expect(existsSync(here(file))).toBe(true);
        expect(statSync(here(file)).size / 1024).toBeLessThan(most);
      }
    }
    expect(new Set(SHOTS.map(s => s.id)).size).toBe(SHOTS.length);
  });

  it('call a species what the archive calls it', () => {
    const own = species.filter(s => shotOf(s.sci));
    expect(own).toHaveLength(9);
    for (const s of own) expect(shotOf(s.sci)?.ru).toBe(s.ru);
  });

  it('were taken after the summer of the archive, as the notes say', () => {
    for (const s of SHOTS) expect(s.at.slice(0, 10) > meta.lastDay).toBe(true);
  });

  it('keep the animal inside the picture', () => {
    for (const { eye, face, near } of SHOTS) {
      for (const share of [...eye, face]) {
        expect(share).toBeGreaterThan(0);
        expect(share).toBeLessThan(1);
      }
      expect(near).toBeGreaterThanOrEqual(1);
      expect(near).toBeLessThan(1.6);
    }
  });

  it('are signed with the stamp of the camera', () => {
    const says = (id: string) => stampOf(SHOTS.find(s => s.id === id)!).replace(/\u00a0/g, ' ');
    expect(says('fox')).toBe('14 ноября 2025, 07:17, 0 °C');
    expect(says('boar')).toBe('19 февраля 2026, 17:31, −4 °C');
    expect(says('otter')).toBe('6 марта 2026, 19:37');
  });
});

import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import payload from '../../../public/installation.json';
import { widen, type Payload } from '../data';
import { PHRASE, RECORDINGS, SWELL_STEPS, recordingOf, swellOf } from '../voices';

const archive = widen(payload as unknown as Payload, null);
const birds = archive.species.filter(s => s.kind === 'bird');

describe('voices', () => {
  it('belong to birds of this archive', () => {
    const known = new Set(birds.map(s => s.sci));
    expect(RECORDINGS.filter(([sci]) => !known.has(sci))).toEqual([]);
    // A file to each, by its own name, and none left over.
    expect(readdirSync(resolve(__dirname, '../assets/voices')).sort()).toEqual(
      RECORDINGS.map(([sci]) => `${sci.toLowerCase().replace(/ /g, '-')}.mp3`).sort()
    );
  });

  // A winery may play these to its guests: nothing "non-commercial", nothing "no derivatives".
  it('are free to be cut and played, and say whose they are', () => {
    for (const [, r] of RECORDINGS) {
      expect(r.licence).toMatch(/^(CC0|Public domain|CC BY(-SA)? \d\.\d)/i);
      expect(r.by.trim()).not.toBe('');
      expect(r.page).toMatch(/^https:\/\//);
      expect(['xeno-canto', 'iNaturalist']).toContain(r.from);
      expect(r.seconds).toBeGreaterThan(0.8);
      expect(r.seconds).toBeLessThanOrEqual(PHRASE + 0.05);
    }
  });

  it('are heard for the ten commonest birds', () => {
    for (const s of birds.slice(0, 10)) expect(recordingOf(s.sci)).not.toBeNull();
  });

  it('shake a string as loudly as they sound', () => {
    for (const s of birds) {
      const swell = swellOf(s.sci);
      expect(swell).toHaveLength(SWELL_STEPS);
      expect(Math.max(...swell)).toBeGreaterThan(0.6);
      expect(Math.min(...swell)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...swell)).toBeLessThanOrEqual(1);
    }
  });
});

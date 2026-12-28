/// <reference types="node" />
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { guarded } from '../gl/sound';

const GL = join(__dirname, '../gl');

// The scenes of Terroir vivant and Presence stand in the same folder and are not held to
// this yet (docs/INSTALLATION.md).
const THEIRS = [
  'Choir.tsx',
  'Chronogram.tsx',
  'Constellation.tsx',
  'PresenceField.tsx',
  'Refuge.tsx',
  'Stage.tsx',
  'Unseen.tsx',
  'chunks.ts',
];

/** The first argument of every `pow` in a shader, with the brackets counted. */
function bases(code: string): string[] {
  const found: string[] = [];
  for (const m of code.matchAll(/(?<![.\w])pow\(/g)) {
    const from = m.index + m[0].length;
    let depth = 0;
    let to = from;
    while (depth > 0 || code[to] !== ',') {
      if (code[to] === '(') depth += 1;
      if (code[to] === ')') depth -= 1;
      to += 1;
    }
    found.push(code.slice(from, to).trim());
  }
  return found;
}

// Held between nought and one where they are worked out.
const HELD = ['1.0 - nv', '1.0 - cosi'];
const safe = (base: string) =>
  /^(max|clamp|fract)\(/.test(base) ||
  /^1\.0 - (min|clamp)\(/.test(base) ||
  HELD.includes(base) ||
  !/[-+]|sin\(|cos\(|dot\(/.test(base);

describe('shaders', () => {
  it('never raise to a power what could be below nothing', () => {
    // On many a phone and graphics card that is not a number, and the glow makes the
    // whole screen black of it.
    const risky = readdirSync(GL)
      .filter(f => /\.tsx?$/.test(f) && !THEIRS.includes(f))
      .flatMap(f =>
        bases(readFileSync(join(GL, f), 'utf8'))
          .filter(base => !safe(base))
          .map(base => `${f}: pow(${base}, …)`)
      );
    expect(risky).toEqual([]);
  });

  it('let nothing but numbers into the glow', () => {
    const shader = guarded(
      'void main() { vec4 texel = texture2D( tDiffuse, vUv ); gl_FragColor = texel; }'
    );
    expect(shader).toContain('sound(texel.rgb)');
    expect(() => guarded('void main() {}')).toThrow();
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACTS } from '../acts';
import { AGAIN, arrived, gate } from '../arrive';
import { gridIndex, unsqueeze } from '../squeeze';
import type { Archive } from '../data';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');

describe('what comes down the line', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const line = (answers: Array<number | Error>) => {
    const ask = jest.fn(async () => {
      const a = answers.shift() ?? 200;
      if (a instanceof Error) throw a;
      return { ok: a < 300, status: a, arrayBuffer: async () => new ArrayBuffer(3) };
    });
    Object.assign(globalThis, { fetch: ask });
    return ask;
  };

  it('is asked for again when the line drops or the host is out of breath', async () => {
    const ask = line([new Error('gone'), 503]);
    const got = arrived('trees.webp');
    await jest.advanceTimersByTimeAsync(AGAIN[0] + AGAIN[1]);
    expect((await got).byteLength).toBe(3);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('is not asked for twice when it is not there', async () => {
    const ask = line([404]);
    await expect(arrived('landscape.json')).rejects.toThrow('404');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('is read out of the address in the single file', async () => {
    const text = async (url: string) => String.fromCharCode(...new Uint8Array(await arrived(url)));
    expect(await text('data:text/plain;base64,aGk=')).toBe('hi');
  });

  it('does not hold up what waits behind it for ever', async () => {
    const passed = jest.fn();
    const door = gate(9000);
    void door.passed().then(passed);
    await jest.advanceTimersByTimeAsync(8000);
    expect(passed).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1000);
    expect(passed).toHaveBeenCalled();
  });
});

describe('the shape of the estate', () => {
  const shape = JSON.parse(read('assets/estate/estate-shape.json'));

  it('reads back numbers written as steps', () => {
    // 5, −3, 300, −300 in twos: steps 5, −3, 295, −297.
    const raw = [10, 5, 206, 4, 209, 4];
    expect([...unsqueeze(btoa(String.fromCharCode(...raw)), 2)]).toEqual([5, -3, 300, -300]);
  });

  it('is whole', () => {
    for (const [part, own] of Object.entries(shape) as Array<[string, never]>) {
      const { position, uv, index, grids, ...single } = own as Record<string, never>;
      const count = unsqueeze(position, 3).length / 3;
      expect([part, unsqueeze(uv, 2).length / 2]).toEqual([part, count]);
      for (const values of Object.values(single)) expect(unsqueeze(values)).toHaveLength(count);
      const corners = grids ? gridIndex(grids) : unsqueeze(index);
      expect(corners.length % 3).toBe(0);
      expect(Math.max(...Array.from(corners).slice(-3000))).toBe(count - 1);
    }
  });
});

describe('the words the page comes with', () => {
  const threshold = read('ui/threshold.html');

  it('are the ones the first scene will say', () => {
    const [first] = ACTS;
    expect(threshold).toContain(`>${first.title}<`);
    expect(threshold).toContain(`>${first.line({} as Archive)}<`);
  });

  it('stand at the same doors', () => {
    const piece = read('Installation.tsx');
    for (const [, words] of threshold.matchAll(/<(?:button|p class="caption__how")[^>]*>([^<]+)</g))
      expect(piece).toContain(words);
  });
});

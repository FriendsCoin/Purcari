import { load, unload } from '../film/store';

/** As much of a player as the loading of it touches. */
const fake = () => {
  const heard: Record<string, () => void> = {};
  const v = {
    src: '',
    paused: true,
    pause: () => undefined,
    load: () => undefined,
    play: () => Promise.resolve(),
    removeAttribute: () => {
      v.src = '';
    },
    addEventListener: (name: string, then: () => void) => {
      heard[name] = then;
    },
  };
  return { v, heard, video: v as unknown as HTMLVideoElement };
};

const settled = () => new Promise(done => setTimeout(done, 0));
const bytes = { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) };

describe('a clip', () => {
  const was = { fetch: globalThis.fetch, make: URL.createObjectURL, give: URL.revokeObjectURL };
  const back: string[] = [];
  let made = 0;
  beforeEach(() => {
    made = 0;
    back.length = 0;
    URL.createObjectURL = () => `blob:${(made += 1)}`;
    URL.revokeObjectURL = url => {
      back.push(url);
    };
  });
  afterAll(() => {
    globalThis.fetch = was.fetch;
    URL.createObjectURL = was.make;
    URL.revokeObjectURL = was.give;
  });
  const answer = (by: (file: string) => Promise<unknown>) => {
    globalThis.fetch = by as unknown as typeof fetch;
  };

  it('is played out of memory, and the memory is given back', async () => {
    answer(() => Promise.resolve(bytes));
    const { v, video } = fake();
    load(video, 'a.mp4');
    await settled();
    expect(v.src).toBe('blob:1');
    unload(video);
    expect([v.src, back]).toEqual(['', ['blob:1']]);
  });

  it('is played from its address where it cannot be fetched or is not taken from memory', async () => {
    answer(() => Promise.reject(new Error('no')));
    const { v, video } = fake();
    load(video, 'a.mp4');
    await settled();
    expect(v.src).toBe('a.mp4');

    answer(() => Promise.resolve(bytes));
    const other = fake();
    load(other.video, 'b.mp4');
    await settled();
    expect(other.v.src).toBe('blob:1');
    other.heard.error();
    expect(other.v.src).toBe('b.mp4');
  });

  it('that comes late does not take the place of the one asked for after it', async () => {
    const come: Record<string, (r: unknown) => void> = {};
    answer(
      file =>
        new Promise(done => {
          come[file] = done;
        })
    );
    const { v, video } = fake();
    load(video, 'a.mp4');
    load(video, 'b.mp4');
    come['b.mp4'](bytes);
    await settled();
    come['a.mp4'](bytes);
    await settled();
    expect([v.src, made]).toEqual(['blob:1', 1]);
  });
});

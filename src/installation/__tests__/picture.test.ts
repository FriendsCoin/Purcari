import { ImageLoader } from 'three';
import { AGAIN } from '../arrive';
import { loadPicture } from '../gl/picture';

describe('pictures', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** A line that drops the first `cut` requests. */
  const line = (cut: number) => {
    const image = { width: 4 } as HTMLImageElement;
    let asked = 0;
    const load = jest.spyOn(ImageLoader.prototype, 'load').mockImplementation(((
      _url: string,
      done: (i: HTMLImageElement) => void,
      _progress: undefined,
      failed: () => void
    ) => {
      asked += 1;
      if (asked > cut) done(image);
      else failed();
    }) as never);
    return { image, load };
  };

  it('asks once when the line holds', async () => {
    const { image, load } = line(0);
    const texture = loadPicture('trees.webp');
    await jest.runAllTimersAsync();
    expect(load).toHaveBeenCalledTimes(1);
    expect(texture.image).toBe(image);
    expect(texture.version).toBe(1);
  });

  it('asks again when it drops, and shows the picture then', async () => {
    const { image, load } = line(2);
    const texture = loadPicture('trees.webp');
    expect(texture.version).toBe(0);
    await jest.advanceTimersByTimeAsync(AGAIN[0] + AGAIN[1]);
    expect(load).toHaveBeenCalledTimes(3);
    expect(texture.image).toBe(image);
    expect(texture.version).toBe(1);
  });

  it('gives up in the end', async () => {
    const { load } = line(Infinity);
    loadPicture('trees.webp');
    await jest.runAllTimersAsync();
    expect(load).toHaveBeenCalledTimes(AGAIN.length + 1);
  });
});

/**
 * How things come down the line. A line that drops for a moment must not cost the piece its
 * house, its woods or a voice for the rest of the show, so whatever did not arrive is asked
 * for again, each time after a longer wait. And on a thin line everything at once means
 * nothing first: what stands at the door goes ahead of what is behind it.
 */

/** Waits before each new attempt, in milliseconds. */
export const AGAIN = [400, 1500, 4000, 10000, 30000];

const pause = (ms: number) =>
  new Promise<void>(r => {
    globalThis.setTimeout(r, ms);
  });

/** Asks until it comes or the patience runs out. */
export async function insist<T>(ask: () => Promise<T>, attempt = 0): Promise<T> {
  try {
    return await ask();
  } catch (e) {
    if (attempt >= AGAIN.length) throw e;
    await pause(AGAIN[attempt]);
    return insist(ask, attempt + 1);
  }
}

export function bytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

/** A file of the piece. In the single-file build it is in the address itself. */
export async function arrived(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('data:')) return bytes(url.slice(url.indexOf(',') + 1)).buffer;
  const got = await insist(async () => {
    const r = await fetch(url);
    if (r.ok) return r.arrayBuffer();
    // A host may be out of breath; a file that is not there will not come by asking.
    if (r.status >= 500 || r.status === 429) throw new Error(`${url}: ${r.status}`);
    return r.status;
  });
  if (typeof got === 'number') throw new Error(`${url}: ${got}`);
  return got;
}

/** Something others wait for, but not for ever. */
export function gate(patience: number) {
  let open: () => void = () => undefined;
  const opened = new Promise<void>(r => {
    open = r;
  });
  return {
    open: () => open(),
    passed: () => Promise.race([opened, pause(patience)]),
  };
}

/** The house stands at the door, small as its picture may be, or the visitor has gone in. */
export const door = gate(9000);
/** The country behind it is here as well; only sharper pictures of the house are left. */
export const country = gate(20000);

/** Fetches the two payloads once and widens them. */

import { useEffect, useState } from 'react';
import { arrived } from './arrive';
import { widen, type Archive, type Landscape, type Payload } from './data';

type Inlined = { installation: Payload; landscape: Landscape | null };

export function useArchive(): { archive: Archive | null; error: string | null } {
  const [archive, setArchive] = useState<Archive | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // The single-file build carries both payloads inside the page.
    const inlined = (globalThis as { __PURCARI__?: Inlined }).__PURCARI__;
    if (inlined) {
      setArchive(widen(inlined.installation, inlined.landscape));
      return undefined;
    }
    const grab = async (file: string) =>
      JSON.parse(new TextDecoder().decode(await arrived(`${import.meta.env.BASE_URL}${file}`)));
    Promise.all([
      grab('installation.json') as Promise<Payload>,
      // Without the map the piece still plays; only the valley stays bare.
      (grab('landscape.json') as Promise<Landscape>).catch(() => null),
    ])
      .then(([payload, landscape]) => alive && setArchive(widen(payload, landscape)))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  return { archive, error };
}

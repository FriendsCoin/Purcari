import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import raw from './bestiary.json';

/**
 * The sculpted animals, as `npm run bestiary` fired them.
 *
 * Keyed by scientific name. Every animal is a list of paint dabs — where it
 * sits, which way it faces, which way the coat lies, its colour — in metres,
 * shuffled so that any leading slice of the list is the whole animal, coarser.
 */
export interface Beast {
  first: number;
  count: number;
  lo: [number, number, number];
  hi: [number, number, number];
  /** Radius of the species' largest dab, in metres. */
  dab: number;
  /** Turn that shows it best to someone in front of it, in radians. */
  yaw: number;
  /** Where the neck and the tail hinge. */
  head: [number, number, number];
  tail: [number, number, number];
  /** Afloat: its own zero is the waterline, not the soles of its feet. */
  water?: boolean;
  /** On the wing. */
  flies?: boolean;
  /** The height of the branch it sits on, for one that was modelled on one. */
  perch?: number;
  /** Where its legs swing from: x and height of the fore pair, then of the hind. */
  legs?: [number, number, number, number];
}

const file = raw as unknown as { stride: number; dabs: number; species: Record<string, Beast> };

const URL_BESTIARY = '/installation/bestiary.bin';

export function beast(scientific: string): Beast | undefined {
  return file.species[scientific];
}

/** How many metres the animal stands, and its longest side. */
export function beastSize(scientific: string): { height: number; length: number } {
  const b = file.species[scientific];
  if (!b) return { height: 1, length: 1 };
  return {
    height: b.hi[1] - Math.max(0, b.lo[1]),
    length: Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]),
  };
}

let pending: Promise<ArrayBuffer> | null = null;

/** The whole cast in one request, made once and shared by every chapter. */
function load(): Promise<ArrayBuffer> {
  pending ??= (async () => {
    // The single-file build carries the cast inside the page, and a page that
    // forbids outgoing requests forbids fetching a data: address too.
    if (URL_BESTIARY.startsWith('data:')) {
      const text = atob(URL_BESTIARY.slice(URL_BESTIARY.indexOf(',') + 1));
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
      return bytes.buffer;
    }
    const response = await fetch(URL_BESTIARY);
    if (!response.ok) throw new Error(`bestiary: ${response.status}`);
    return response.arrayBuffer();
  })();
  return pending;
}

const geometries = new Map<string, Promise<BufferGeometry>>();

function decodeOctahedral(x: number, y: number, out: Vector3): Vector3 {
  const a = x / 127;
  const b = y / 127;
  out.set(a, b, 1 - Math.abs(a) - Math.abs(b));
  if (out.z < 0) {
    out.x = (1 - Math.abs(b)) * (a < 0 ? -1 : 1);
    out.y = (1 - Math.abs(a)) * (b < 0 ? -1 : 1);
  }
  return out.normalize();
}

/** One animal's dabs, unpacked for the GPU. Shared: never dispose of it. */
export function beastGeometry(scientific: string): Promise<BufferGeometry> {
  const known = geometries.get(scientific);
  if (known) return known;

  const made = load().then(buffer => {
    const b = file.species[scientific];
    if (!b) throw new Error(`bestiary: no sculpture of ${scientific}`);
    const view = new DataView(buffer, b.first * file.stride, b.count * file.stride);
    const position = new Float32Array(b.count * 3);
    const normal = new Float32Array(b.count * 3);
    const flow = new Float32Array(b.count * 3);
    const coat = new Uint8Array(b.count * 4);
    const rig = new Uint8Array(b.count * 4);
    const v = new Vector3();

    for (let i = 0; i < b.count; i += 1) {
      const o = i * file.stride;
      for (let k = 0; k < 3; k += 1) {
        position[i * 3 + k] =
          b.lo[k] + (view.getUint16(o + k * 2, true) / 65535) * (b.hi[k] - b.lo[k]);
      }
      decodeOctahedral(view.getInt8(o + 6), view.getInt8(o + 7), v).toArray(normal, i * 3);
      decodeOctahedral(view.getInt8(o + 8), view.getInt8(o + 9), v).toArray(flow, i * 3);
      for (let k = 0; k < 4; k += 1) coat[i * 4 + k] = view.getUint8(o + 10 + k);
      const a = view.getUint8(o + 14);
      const t = view.getUint8(o + 15);
      rig[i * 4] = (a & 15) * 17;
      rig[i * 4 + 1] = (a >> 4) * 17;
      rig[i * 4 + 2] = (t & 15) * 17;
      rig[i * 4 + 3] = (t >> 4) * 17;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 3));
    geometry.setAttribute('aFlow', new BufferAttribute(flow, 3));
    geometry.setAttribute('aCoat', new BufferAttribute(coat, 4, true));
    geometry.setAttribute('aRig', new BufferAttribute(rig, 4, true));
    return geometry;
  });
  geometries.set(scientific, made);
  return made;
}

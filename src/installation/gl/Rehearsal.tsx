/**
 * Scenes nobody has seen yet, gone through behind the curtain. A shader is only built and
 * a picture only sent to the graphics card when something is first drawn with it, and that
 * used to happen in the middle of the first flight to every scene. Here each of them is
 * made ready a little at a time while another is on: programs, then pictures one a frame,
 * then a few objects at a time drawn once into a target of a few pixels.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  HalfFloatType,
  WebGLRenderTarget,
  type Light,
  type Material,
  type Scene,
  type ShaderMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { Flight } from './Director';

/** How many objects are drawn for the first time in one frame. */
const AT_ONCE = 3;

type Thing = Scene['children'][number];
type Drawn = Thing & { material: Material | Material[] };
const isDrawn = (o: Thing): o is Drawn => Boolean((o as Partial<Drawn>).material);
const materials = (o: Drawn) => (Array.isArray(o.material) ? o.material : [o.material]);
const versionOf = (o: Drawn) =>
  materials(o)
    .map(m => m.uuid + m.version)
    .join();

/** A thing and everything in it. */
function whole(root: Thing): Thing[] {
  const all: Thing[] = [];
  root.traverse(o => all.push(o));
  return all;
}

/** Pictures a thing is painted with, as far as they have arrived; targets need no sending. */
function picturesOf(things: Drawn[]): Texture[] {
  const found = new Set<Texture>();
  const look = (value: unknown) => {
    const t = value as Texture & { isRenderTargetTexture?: boolean };
    if (t?.isTexture && !t.isRenderTargetTexture && t.image && t.version > 0) found.add(t);
  };
  for (const m of things.flatMap(materials)) {
    Object.values(m).forEach(look);
    for (const u of Object.values((m as ShaderMaterial).uniforms ?? {})) look(u?.value);
  }
  return [...found];
}

/** Everything hidden, by the outermost thing that hides it. */
function asleep(root: Thing): Thing[] {
  return root.children.flatMap(o => (o.visible ? asleep(o) : [o]));
}

/** Everything beside a thing, all the way out. */
function beside(o: Thing): Thing[] {
  return o.parent ? [...o.parent.children.filter(c => c !== o), ...beside(o.parent)] : [];
}

/** Whether sun and shadow fall on it: said on the thing itself or on what it is part of. */
const lit = (o: Thing | null): boolean =>
  o !== null && ((o.userData.lit as boolean | undefined) ?? lit(o.parent));

/** Sets something on many objects for as long as `act` takes. */
function lending<K extends 'visible' | 'frustumCulled'>(
  key: K,
  change: Array<[Thing, boolean]>,
  act: () => void
) {
  const was = change.map(([o]) => o[key]);
  for (const [o, value] of change) o[key] = value;
  act();
  change.forEach(([o], i) => {
    o[key] = was[i];
  });
}

/** A hidden thing and what in it has not been drawn yet. */
interface Sleeper {
  root: Thing;
  parts: Drawn[];
}

/**
 * When all of these are ready. three's own `compileAsync` waits for ever, and throws where
 * nobody can catch it, if one of them is thrown away meanwhile, as a change of quality does.
 */
function built(gl: WebGLRenderer, materials: Set<Material>) {
  const waiting = new Set(materials);
  return new Promise<void>(resolve => {
    const look = () => {
      for (const m of waiting) {
        const { currentProgram } = gl.properties.get(m) as {
          currentProgram?: { isReady(): boolean };
        };
        if (!currentProgram || currentProgram.isReady()) waiting.delete(m);
      }
      if (waiting.size) setTimeout(look, 10);
      else resolve();
    };
    setTimeout(look, 10);
  });
}

export function Rehearsal({
  flight,
  samples,
}: {
  flight: React.MutableRefObject<Flight>;
  samples: number;
}) {
  const { gl, scene, camera } = useThree();
  const s = useMemo(
    () => ({
      target: new WebGLRenderTarget(8, 8, { type: HalfFloatType, samples }),
      known: new WeakMap<Thing, string>(),
      building: [] as Array<Promise<unknown>>,
      built: [] as Sleeper[],
      queue: [] as Array<() => void>,
      busy: false,
      wait: 0.5,
      done: false,
    }),
    [samples]
  );
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(globalThis, { __rehearsal: s });
    return () => s.target.dispose();
  }, [s]);

  useFrame((_, delta) => {
    // Never while the camera is flying: it is what all this is for.
    if (flight.current.t < 1) return;
    const task = s.queue.shift();
    if (task) {
      task();
      gl.setRenderTarget(null);
      return;
    }
    s.wait -= delta;
    if (s.busy || s.wait > 0) return;

    // Under the same lights as it will be seen in, or it would be built twice.
    const lamps = whole(scene).filter(o => (o as unknown as Partial<Light>).isLight);
    const lights = (root: Thing) => lamps.map((o): [Thing, boolean] => [o, lit(root)]);

    let parts: Drawn[] = [];
    const root = asleep(scene).find(top => {
      parts = whole(top)
        .filter(isDrawn)
        .filter(o => s.known.get(o) !== versionOf(o));
      return parts.length > 0;
    });
    if (root) {
      gl.setRenderTarget(s.target);
      lending('visible', lights(root), () => {
        s.building.push(built(gl, gl.compile(root, camera, scene)));
      });
      gl.setRenderTarget(null);
      for (const o of parts) s.known.set(o, versionOf(o));
      s.built.push({ root, parts });
      return;
    }

    const draw = ({ root: top }: Sleeper, some: Drawn[]) => {
      // Somebody was quicker.
      if (top.visible) return;
      const inside = whole(top);
      // Whatever holds one of them has to be there as well.
      const held = new Set<Thing>(some);
      for (const o of some) for (let up = o.parent; up; up = up.parent) held.add(up);
      const seen: Array<[Thing, boolean]> = [
        ...beside(top)
          .filter(o => !lamps.some(l => l.parent === o))
          .map((o): [Thing, boolean] => [o, false]),
        ...inside.map((o): [Thing, boolean] => [o, !isDrawn(o) || held.has(o)]),
        ...lights(top),
      ];
      const wide = inside.map((o): [Thing, boolean] => [o, false]);
      lending('visible', seen, () =>
        lending('frustumCulled', wide, () => {
          gl.setRenderTarget(s.target);
          // A shadow is built once for the first frame in the sun and once for the rest.
          for (let k = 0; k < (lit(top) ? 2 : 1); k += 1) {
            gl.shadowMap.needsUpdate = lit(top);
            gl.render(scene, camera);
          }
        })
      );
    };
    // Pictures and far country may still be on their way: look again now and then.
    s.wait = 1.5;
    s.done = s.built.length === 0;
    if (s.done) return;
    s.busy = true;
    const ready = s.built.splice(0);
    const next = () => {
      for (const t of picturesOf(ready.flatMap(r => r.parts)))
        s.queue.push(() => gl.initTexture(t));
      for (const r of ready)
        for (let i = 0; i < r.parts.length; i += AT_ONCE)
          s.queue.push(() => draw(r, r.parts.slice(i, i + AT_ONCE)));
      s.busy = false;
      s.wait = 0;
    };
    Promise.all(s.building.splice(0)).then(next, next);
  }, 2);

  return null;
}

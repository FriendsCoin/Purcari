/**
 * Takes the picture from the scene to the stage of one species and back. The change is
 * made in the dark: the light goes down, the stage is built a step a frame, its shaders
 * are made ready, its three small pictures are taken, and the light comes up on it.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  HalfFloatType,
  WebGLRenderTarget,
  type Material,
  type Mesh,
  type Scene,
} from 'three';
import type { Archive } from '../data';
import type { Story } from '../stories';
import { Stage, type Craft, type Frame } from '../study/stage';
import type { Beat, Show } from '../study/show';
import type { Flight } from './Director';
import { built } from './built';

/** Seconds the light takes to go down from the scene, from one stage to the next, and to come up. */
const DUSK = 0.75;
const BLINK = 0.28;
const DAWN = 0.7;
/** A beast on the grass, one in the air, one in the water: between them they wear everything. */
const REHEARSED = ['Vulpes vulpes', 'Hirundo rustica', 'Ardea cinerea'];

const materialsOf = (scene: Scene) => {
  const all = new Set<Material>();
  scene.traverse(o => {
    const { material } = o as unknown as Mesh;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) all.add(m);
  });
  return all;
};

export function Study({
  archive,
  story,
  show,
  craft,
  flight,
  calm,
}: {
  archive: Archive;
  /** The species to be seen, or null. */
  story: Story | null;
  show: React.MutableRefObject<Show>;
  craft: Craft;
  flight: React.MutableRefObject<Flight>;
  calm: boolean;
}) {
  const { gl } = useThree();
  const s = useMemo(
    () => ({
      target: new WebGLRenderTarget(8, 8, { type: HalfFloatType, samples: craft.cover ? 4 : 0 }),
      /** Whose stage it is or is going to be. */
      key: null as string | null,
      making: null as Generator<void, Stage> | null,
      ready: false,
      photos: 0,
      again: 0,
      frame: 0 as Frame,
      told: '',
      /** One material of each kind is kept, or its shader would have to be built anew. */
      kept: new Map<string, Material>(),
      idle: 0,
      rehearsing: null as Generator<void, Stage> | null,
      rehearsed: 0,
    }),
    [craft]
  );

  const drop = (stage: Stage) => {
    const spare = new Set<Material>();
    for (const m of materialsOf(stage.scene as unknown as Scene)) {
      const { currentProgram } = gl.properties.get(m) as { currentProgram?: { cacheKey: string } };
      if (!currentProgram || s.kept.has(currentProgram.cacheKey)) continue;
      s.kept.set(currentProgram.cacheKey, m);
      spare.add(m);
    }
    stage.dispose(spare);
  };
  const compile = (stage: Stage) => {
    // Under the target it will be drawn into, or it would be built twice.
    gl.setRenderTarget(s.target);
    const all = gl.compile(stage.scene as unknown as Scene, stage.camera);
    gl.setRenderTarget(null);
    return built(gl, all);
  };

  useEffect(
    () => () => {
      const now = show.current;
      if (now.stage) now.stage.dispose();
      Object.assign(now, { stage: null, on: false, dark: 0 });
      s.kept.forEach(m => m.dispose());
      s.kept.clear();
      s.target.dispose();
      s.key = null;
    },
    [s, show]
  );

  useFrame(({ size }, raw) => {
    const now = show.current;
    const delta = Math.min(raw, 0.1);
    const want = story?.key ?? null;
    const tell = (beat: Beat) => {
      const told = `${beat.ready} ${beat.line} ${beat.over}`;
      if (told === s.told) return;
      s.told = told;
      now.tell(beat);
    };

    if (want !== s.key) {
      // Down with the light, and then away with what was there.
      now.dark = Math.min(1, now.dark + delta / (calm ? 0.15 : now.on ? BLINK : DUSK));
      tell({ ready: false, line: 0, over: false });
      if (now.dark < 1) {
        if (now.on) now.stage?.step(delta, calm, size.width, size.height, now.room);
        return;
      }
      if (now.stage) drop(now.stage);
      Object.assign(now, { stage: null, on: false });
      Object.assign(s, { key: want, ready: false, photos: 0, making: null });
      if (story?.species !== undefined) {
        const species = archive.species[story.species];
        const hour = story.lit ?? species.hours.indexOf(Math.max(...species.hours));
        s.making = Stage.make(species, hour + 0.5, craft);
      }
      return;
    }

    if (s.making) {
      const { done, value } = s.making.next();
      if (!done) return;
      s.making = null;
      now.stage = value;
      now.on = true;
      const mine = value;
      void compile(value).then(() => {
        if (now.stage === mine) s.ready = true;
      });
      return;
    }

    const { stage } = now;
    if (!stage) {
      now.dark = Math.max(0, now.dark - delta / (calm ? 0.15 : DAWN));
      rehearse(raw);
      return;
    }
    if (!s.ready) return;
    if (s.photos < 3) {
      // Its three pictures, taken with the same lens and hung under it.
      const canvas = now.pictures[s.photos];
      stage.pose(s.photos as Frame, size.width, size.height);
      now.draw?.();
      if (canvas) {
        const from = gl.domElement;
        const shape = canvas.width / canvas.height;
        const w = Math.min(from.width, from.height * shape);
        const h = w / shape;
        canvas
          .getContext('2d')
          ?.drawImage(
            from,
            (from.width - w) / 2,
            (from.height - h) / 2,
            w,
            h,
            0,
            0,
            canvas.width,
            canvas.height
          );
      }
      const [was, clear] = [gl.getClearColor(new Color()), gl.getClearAlpha()];
      gl.setRenderTarget(null);
      gl.setClearColor(0, 1);
      gl.clear();
      gl.setClearColor(was, clear);
      s.photos += 1;
      if (s.photos === 3) {
        stage.begin();
        stage.show(now.frame);
        s.frame = now.frame;
        s.again = now.again;
      }
      return;
    }
    if (s.frame !== now.frame || s.again !== now.again) {
      s.frame = now.frame;
      s.again = now.again;
      stage.show(now.frame);
    }
    now.dark = Math.max(0, now.dark - delta / (calm ? 0.15 : DAWN));
    const k = 1 - Math.exp(-delta * 9);
    stage.spin.x += (now.spin.x - stage.spin.x) * k;
    stage.spin.y += (now.spin.y - stage.spin.y) * k;
    stage.step(delta, calm, size.width, size.height, now.room);
    now.bar?.style.setProperty('transform', `scaleX(${stage.share.toFixed(3)})`);
    tell({ ready: true, line: stage.line, over: stage.over });
    if (now.wait && now.dark === 0) {
      now.wait.left -= delta;
      if (now.wait.left <= 0) {
        const { turn } = now.wait;
        now.wait = null;
        turn();
      }
    }
  }, 0.5);

  /** Behind the scenes: small rough stages, only for their shaders to be known by the time. */
  function rehearse(delta: number) {
    if (s.rehearsed >= REHEARSED.length) return;
    s.idle = flight.current.t >= 1 && delta < 0.05 ? s.idle + 1 : 0;
    if (s.idle < 90 || s.idle % 6) return;
    if (!s.rehearsing) {
      const species = archive.species.find(x => x.sci === REHEARSED[s.rehearsed]);
      if (!species) {
        s.rehearsed += 1;
        return;
      }
      s.rehearsing = Stage.make(species, 12, {
        ...craft,
        shells: Math.min(craft.shells, 3),
        strands: Math.min(craft.strands, 40),
        coarse: 3.4,
        shadows: craft.shadows && 64,
        sparse: 0.05,
      });
    }
    const { done, value } = s.rehearsing.next();
    if (!done) return;
    s.rehearsing = null;
    s.rehearsed += 1;
    void compile(value).then(() => drop(value));
  }

  return null;
}

/**
 * Draws the points of a scene and opens one of them where it stands: the flower follows
 * its bird or its place, the camera leans in, and the words are held beside it.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3 } from 'three';
import type { Act } from '../acts';
import type { Archive } from '../data';
import type { Layout } from '../layouts';
import { standOf, type Story } from '../stories';
import type { LeafNodes } from '../ui/leafNodes';
import type { World } from '../world';
import { REACH, buildFlower, buildPips } from './bloom';
import type { Focus } from './Director';
import type { Insets } from './Labels';
import type { FieldControls } from './ParticleField';
import type { Pins } from './pins';
import { whereabouts } from './whereabouts';

interface Props {
  archive: Archive;
  act: Act;
  layout: Layout;
  world: World;
  controls: React.MutableRefObject<FieldControls>;
  pins: React.MutableRefObject<Pins>;
  story: Story | null;
  focus: React.MutableRefObject<Focus>;
  leaf: React.MutableRefObject<LeafNodes>;
  insets: React.MutableRefObject<Insets>;
  pointer: React.MutableRefObject<{ x: number; y: number }>;
  progress: React.MutableRefObject<number>;
  calm: boolean;
}

/** Seconds a flower takes to open, and to shut. */
const OPENS = 1.1;
const SHUTS = 0.26;
/** How far a flower may drift, in pixels, before its words come after it. */
const SLACK = 90;

export function Hotspots(props: Props) {
  const { archive, act, layout, world, controls, pins, story, focus, leaf, insets } = props;
  const { pointer, progress, calm } = props;
  const { camera, size } = useThree();
  const pips = useMemo(buildPips, []);
  const flower = useMemo(buildFlower, []);
  useEffect(
    () => () => {
      for (const m of [pips.mesh, ...flower.group.children]) {
        const { geometry, material } = m as typeof pips.mesh;
        geometry.dispose();
        (material as { dispose(): void }).dispose();
      }
    },
    [pips, flower]
  );
  const s = useRef({
    /** The story on the flower, which may be the one before. */
    shown: null as Story | null,
    open: 0,
    fresh: true,
    right: true,
    w: 0,
    h: 0,
    /** Where the words are, and whether they are on their way. */
    wx: 0,
    wy: 0,
    moves: true,
    /** How much of them is to be seen: they change sides out of sight. */
    clear: 1,
    hand: -1,
    pop: new Map<string, [level: number, hand: number, named: number]>(),
    at: new Vector3(),
    to: new Vector3(),
    east: new Vector3(),
    north: new Vector3(),
    axis: new Vector3(),
    v: new Vector3(),
    tip: new Vector3(),
  }).current;

  /** Where the open story is, or null once there is no such place any more. */
  function anchor(of: Story, out: Vector3): Vector3 | null {
    if (of.record !== undefined)
      return whereabouts(
        of.record,
        archive,
        layout,
        controls.current,
        act.creature,
        world.time,
        out
      );
    const pin = pins.current.all.find(p => p.key === of.key);
    if (pin) return out.copy(pin.at);
    const stand = standOf(archive, act.key, of.key);
    return stand && out.set(...stand);
  }

  useFrame((_, raw) => {
    const delta = Math.min(raw, 0.1);
    const cam = camera.matrixWorld.elements;
    const tall = camera.projectionMatrix.elements[5];
    /** World units to a pixel, one unit away. */
    const pixel = 2 / (tall * size.height);
    const screen = (p: Vector3): [number, number] => {
      s.v.copy(p).project(camera);
      return [(s.v.x * 0.5 + 0.5) * size.width, (0.5 - s.v.y * 0.5) * size.height];
    };

    // The points themselves.
    pips.uniforms.uPixel.value = pixel;
    pips.uniforms.uTime.value = world.time;
    let n = 0;
    for (const p of pins.current.all) {
      if (n >= pips.most) break;
      let pop = s.pop.get(p.key);
      if (!pop) {
        pop = [0, 0, p.box ? 1 : 0];
        s.pop.set(p.key, pop);
      }
      const mine = pins.current.open === p.key;
      // Not among the beams of the open one, nor under its words.
      const { bloom } = pins.current;
      p.on &&= !(
        bloom &&
        (Math.hypot(p.x - bloom.x, p.y - bloom.y) < bloom.reach * 1.3 ||
          (p.x > bloom.words[0] - 24 &&
            p.x < bloom.words[2] + 24 &&
            p.y > bloom.words[1] - 20 &&
            p.y < bloom.words[3] + 20))
      );
      const goal = !p.on || mine ? 0 : pins.current.open ? 0.55 : 1;
      pop[0] += (goal - pop[0]) * (1 - Math.exp(-delta * (goal > pop[0] ? 4 : 11)));
      pop[1] += ((pins.current.over === p.key ? 1 : 0) - pop[1]) * (1 - Math.exp(-delta * 12));
      pop[2] += ((p.box ? 1 : 0) - pop[2]) * (1 - Math.exp(-delta * 7));
      if (pop[0] < 0.01) continue;
      pips.at.setXYZ(n, p.at.x, p.at.y, p.at.z);
      const seen = pins.current.seen.has(p.key) ? 1 : 0;
      pips.state.setXYZW(n, pop[0], pop[1], calm ? 1 : seen, (p.at.x * 0.37 + p.at.z * 0.61) % 1);
      pips.named.setX(n, pop[2]);
      n += 1;
    }
    pips.mesh.geometry.instanceCount = n;
    pips.mesh.visible = n > 0;
    pips.at.needsUpdate = true;
    pips.state.needsUpdate = true;
    pips.named.needsUpdate = true;

    // The open one. Another waits until this one has shut.
    const wanted = progress.current >= 0.9 ? story : null;
    if (s.shown?.key !== wanted?.key) {
      s.open = Math.max(0, s.open - delta / SHUTS);
      if (s.open === 0 || !s.shown) {
        s.shown = wanted;
        s.open = 0;
        s.fresh = true;
        if (wanted && wanted.species === undefined) flower.plant(wanted.beams, wanted.lit);
      }
    } else if (wanted) s.open = Math.min(1, s.open + delta / (calm ? 0.2 : OPENS));

    const place = s.shown && anchor(s.shown, s.to);
    const f = focus.current;
    const near = place && s.shown?.key === wanted?.key;
    f.weight += ((near ? 1 : 0) - f.weight) * (1 - Math.exp(-delta * (near ? 1.7 : 2.6)));
    flower.group.visible = f.weight > 0.01;
    const nodes = leaf.current;
    const words = nodes.leaf;
    if (!place || !s.shown || !words) {
      pins.current.bloom = null;
      flower.uniforms.uOpen.value = 0;
      flower.uniforms.uHush.value = f.weight;
      return;
    }
    if (s.fresh) {
      s.at.copy(s.to);
      // From where the camera is looking already, or it would jump to the last place.
      if (f.weight < 0.02) f.at.copy(s.to);
    } else s.at.lerp(s.to, 1 - Math.exp(-delta * 16));
    f.at.lerp(s.at, 1 - Math.exp(-delta * 1.6));
    // A species has a stage of its own: here the camera only leans in to where it was found.
    if (s.shown.species !== undefined) {
      s.fresh = false;
      flower.group.visible = false;
      pins.current.bloom = null;
      return;
    }

    const narrow = size.width <= 820 && size.height > 500;
    const reach = MathUtils.clamp(Math.min(size.width * 0.26, size.height * 0.15), 62, 150);
    const away = s.v.copy(s.at).sub(camera.position).length();
    const u = flower.uniforms;
    u.uAt.value.copy(s.at);
    u.uGrain.value = pixel * away;
    u.uSize.value = (reach / REACH) * pixel * away;
    u.uOpen.value = s.open;
    // Kept from one point to the next, or the light would blink between them.
    u.uHush.value = f.weight;
    u.uTime.value = calm ? 0 : world.time;
    // Its face is turned up and to the eye, and follows the hand a little.
    const px = calm ? 0 : pointer.current.x;
    const py = calm ? 0 : pointer.current.y;
    const sway = calm ? 0 : Math.sin(world.time * 0.5) * 0.08;
    s.axis
      .set(cam[8], cam[9], cam[10])
      .multiplyScalar(0.8)
      .addScaledVector(s.v.set(cam[4], cam[5], cam[6]), 0.56 + 0.14 * py)
      .addScaledVector(s.v.set(cam[0], cam[1], cam[2]), 0.22 * px + sway)
      .normalize();
    s.east.set(cam[0], cam[1], cam[2]);
    s.east.addScaledVector(s.axis, -s.east.dot(s.axis)).normalize();
    s.north.crossVectors(s.axis, s.east);
    u.uAxis.value.copy(s.axis);
    u.uEast.value.copy(s.east);
    u.uNorth.value.copy(s.north);

    const [x, y] = screen(s.at);

    /** Out along a beam, or to where its figure stands. */
    const out = (turn: number, share: number) =>
      s.tip
        .copy(s.at)
        .addScaledVector(s.east, Math.sin(turn) * share * u.uSize.value)
        .addScaledVector(s.north, Math.cos(turn) * share * u.uSize.value);

    // A beam under the hand says what it is.
    const { beams, hours, lit } = s.shown;
    const { x: hx, y: hy } = pins.current.hand ?? { x: -1e4, y: 0 };
    let hand = -1;
    const off = Math.hypot(hx - x, hy - y);
    if (s.open > 0.9 && off < reach * 1.15 && off > reach * 0.16) {
      // Where the beams are few they stand far apart, and the nearest one answers.
      let least = Math.max(16, (off * Math.PI) / beams.length + 2);
      beams.forEach((_beam, i) => {
        const turn = (i / beams.length) * Math.PI * 2;
        const [ex, ey] = screen(out(turn, REACH));
        const [dx, dy] = [ex - x, ey - y];
        const d = Math.hypot(dx, dy);
        const along = ((hx - x) * dx + (hy - y) * dy) / d;
        const gap = Math.abs((hx - x) * dy - (hy - y) * dx) / d;
        if (along > 0 && gap < least) {
          least = gap;
          hand = i;
        }
      });
    }
    s.hand = hand;
    u.uHand.value = hand;
    const tell = hand >= 0 ? hand : lit !== undefined && s.open > 0.9 ? lit : -1;
    if (nodes.says) {
      const said = tell >= 0 ? beams[tell].says : '';
      if (nodes.says.textContent !== said) nodes.says.textContent = said;
      // Under the flower, or over it where the words are below.
      const sy = narrow ? y - reach - 40 : y + reach + 22;
      nodes.says.style.transform = `translate3d(${x.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, 0)`;
    }
    nodes.marks.forEach((el, i) => {
      if (!el) return;
      const [mx, my] = screen(out((i / 4) * Math.PI * 2, REACH + 0.2));
      el.style.transform = `translate3d(${mx.toFixed(1)}px, ${my.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = hours ? MathUtils.smoothstep(s.open, 0.6, 1).toFixed(2) : '0';
    });

    // And the words: beside it on a wide screen, under it on a phone.
    const m = insets.current;
    if (s.open < 1 || s.w === 0) {
      s.w = words.offsetWidth;
      s.h = words.offsetHeight;
    }
    const gap = reach + 62;
    // A bird may take its flower to the edge of the page, and then there is room on the other
    // side of it only.
    const fits = (right: boolean) =>
      right ? x + gap + s.w < size.width - m.right : x - gap - s.w > m.edge;
    if (s.fresh) s.right = fits(true) && !(s.shown.left && fits(false));
    const floor = size.height - m.bottom;
    const ways = s.right ? 1 : -1;
    const turns = !narrow && !fits(s.right) && fits(!s.right);
    s.clear = MathUtils.clamp(s.clear + (turns ? -1 : 1) * delta * 7, 0, 1);
    const turned = turns && s.clear === 0;
    if (turned) s.right = !s.right;
    // Where neither side has the room, they come in over the ring rather than leave the page.
    const beside = s.right ? x + gap : x - gap - s.w;
    const goalX = narrow
      ? m.edge
      : MathUtils.clamp(beside, m.edge, Math.max(m.edge, size.width - m.edge - s.w));
    const goalY = narrow
      ? floor - s.h
      : MathUtils.clamp(y - s.h * 0.45, m.top, Math.max(m.top, floor - s.h));
    // Words are to be read and pressed: they come to rest, and only the hairline goes on
    // after the bird, until it has got well away from them.
    const lag = Math.hypot(goalX - s.wx, goalY - s.wy);
    if (s.fresh || turned) {
      s.wx = goalX;
      s.wy = goalY;
      s.moves = true;
      if (s.fresh) s.clear = 1;
    } else if (f.weight < 0.9 || lag > SLACK) s.moves = true;
    else if (lag < 3) s.moves = false;
    s.fresh = false;
    const over = pins.current.hand;
    const read =
      over !== null &&
      over.x > s.wx - 10 &&
      over.x < s.wx + s.w + 10 &&
      over.y > s.wy - 10 &&
      over.y < s.wy + s.h + 10;
    if (s.moves && !(read && f.weight > 0.6)) {
      const k = 1 - Math.exp(-delta * 7);
      s.wx += (goalX - s.wx) * k;
      s.wy += (goalY - s.wy) * k;
    }
    const wx = Math.round(s.wx);
    const wy = Math.round(s.wy);
    pins.current.bloom =
      s.shown === story && s.open > 0.3
        ? { x, y, reach, words: [wx, wy, wx + s.w, wy + s.h] }
        : null;
    words.style.opacity = s.clear.toFixed(2);
    words.style.transform = `translate3d(${wx}px, ${wy}px, 0)`;
    if (nodes.line) {
      const f1 = (v: number) => v.toFixed(1);
      const title = wy + 20;
      const wordsAt = s.right ? wx : wx + s.w;
      const drawn = narrow
        ? `M${f1(x)} ${f1(Math.min(wy - 14, y + reach + 8))}V${f1(wy - 14)}H${f1(wx)}`
        : `M${f1(x + ways * (reach + 4))} ${f1(y)}L${f1(wordsAt - ways * 24)} ${f1(title)}H${f1(wordsAt - ways * 10)}`;
      nodes.line.setAttribute('d', drawn);
      // Words that already touch the ring need no line to it.
      const touch = !narrow && Math.abs(goalX - beside) > 30;
      nodes.line.style.opacity = touch ? '0' : s.clear.toFixed(2);
    }
  });

  return (
    <>
      <primitive object={pips.mesh} />
      <primitive object={flower.group} />
    </>
  );
}

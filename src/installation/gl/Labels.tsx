/**
 * Projects labels onto the DOM each frame and keeps them out of each other's way
 * and out of the interface's. Touches only styles, never React state.
 */

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { Body, Label, Side } from '../labels';
import { PHRASE } from '../voices';
import { LAKE_MOON, type World } from '../world';
import type { FieldControls } from './ParticleField';
import { makePin, type Box, type Pin, type Pins } from './pins';

export type LabelNodes = Map<string, HTMLElement>;

/** The name of whoever is singing, put over them for as long as they do. */
export interface Plate {
  node: React.MutableRefObject<HTMLElement | null>;
  /** Where to put it for a species, or null in a scene where nobody has a place. */
  over: (species: number) => [number, number, number] | null;
  /** Writes the species on it. */
  write: (species: number) => void;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  /** Box in the lower left the caption occupies. */
  captionWidth: number;
  captionHeight: number;
  /** Margin at the sides of the page. */
  edge: number;
}

interface Shown {
  w: number;
  h: number;
  /** Without the rest of its note, for where there is less room. */
  brief: [w: number, h: number] | null;
  level: number;
  ways: Spot[];
  /** Which of them is in use. */
  way: number;
  /** Where its flock has got to. */
  over: Vector3 | null;
  /** Its point on the screen, and whether that is in front and has come yet. */
  x: number;
  y: number;
  due: boolean;
  /** Which bird it is on. */
  bird: number;
  /** How far the words stand aside from their hairline, px. */
  off: number;
  /** The point it is the name of, if that opens. */
  pin: Pin | null;
  /** Where the words stood last. */
  at: Box;
  /** The hand has asked for a name that had no room: the others make some. */
  asked: boolean;
}

/** A way to stand by a point; `lift` floats the words above it on a hairline, or
 *  hangs them below it when negative. */
interface Spot {
  side: Side;
  lift: number;
  /** The words begin at the hairline. */
  flag?: boolean;
  /** In few words. */
  brief?: boolean;
}

/** Radius of the lake's moon on a picture one unit away. */
const MOON = 1.8 * 0.0131;
/** How far the ring of the moon's handle stands off it, with the marks at its sides, px. */
const RING = 22;

/** Fainter than this a singer's name is only its own shadow, and is put away. */
const FADED = 0.12;

const hits = (a: Box, b: Box, x: number, y: number) =>
  a[0] < b[2] + x && a[2] > b[0] - x && a[1] < b[3] + y && a[3] > b[1] - y;

/** A column on screen. Perspective leans it, so it is a slanted bar, not a box. */
interface Bar {
  top: [x: number, y: number];
  foot: [x: number, y: number];
  girth: number;
}

function crosses(a: Box, b: Bar, gap: number) {
  const from = Math.max(a[1] - gap, b.top[1]);
  const to = Math.min(a[3] + gap, b.foot[1]);
  if (from >= to) return false;
  const lean = (b.foot[0] - b.top[0]) / Math.max(1, b.foot[1] - b.top[1]);
  const x0 = b.top[0] + (from - b.top[1]) * lean;
  const x1 = b.top[0] + (to - b.top[1]) * lean;
  const pad = b.girth + gap;
  return a[0] < Math.max(x0, x1) + pad && a[2] > Math.min(x0, x1) - pad;
}

/** Second and third choices for each preferred side. */
const TRY: Record<Side, Side[]> = {
  right: ['right', 'left', 'above'],
  left: ['left', 'above', 'right'],
  above: ['above', 'right', 'left'],
  centre: ['centre'],
};

const options = (label: Label): Spot[] => {
  const ways: Spot[] = label.lifts
    ? [
        ...(label.side ? [{ side: label.side, lift: 0 }] : []),
        ...label.lifts.map(lift => ({ side: 'above' as const, lift, flag: label.flag })),
      ]
    : TRY[label.side ?? 'right'].slice(0, label.stay ? 1 : 3).map(side => ({ side, lift: 0 }));
  // Rather a short name than none.
  return label.more ? [...ways, ...ways.map(way => ({ ...way, brief: true }))] : ways;
};

/** Room left round a point, and round one that opens. */
const CLEAR = { side: 12, above: 4 };
const PINNED = { side: 20, above: 18 };

function place(
  { side, lift, flag }: Spot,
  px: number,
  py: number,
  w: number,
  h: number,
  pin: boolean,
  /** Left and right ends of the room there is. */
  ends: readonly [number, number]
): Box {
  const room = pin ? PINNED : CLEAR;
  let x =
    side === 'right'
      ? px + room.side
      : side === 'left'
        ? px - w - room.side
        : px - (flag ? 0 : w / 2);
  if (side === 'above') {
    // By the edge of the page the words draw in, as long as they are still over their point.
    const least = Math.min(px - w * 0.12, ends[0]);
    const most = Math.max(px - w * 0.88, ends[1] - w);
    x = Math.max(least, Math.min(most, x));
  }
  const y =
    side !== 'above' ? py - h / 2 : lift < 0 ? py + room.above - lift : py - h - room.above - lift;
  return [x, y, x + w, y + h];
}

export function Labels({
  labels,
  bodies,
  nodes,
  progress,
  insets,
  controls,
  plate,
  world,
  pins,
  ringed,
}: {
  labels: Label[];
  bodies: Body[];
  nodes: React.MutableRefObject<LabelNodes>;
  progress: React.MutableRefObject<number>;
  insets: React.MutableRefObject<Insets>;
  controls: React.MutableRefObject<FieldControls>;
  plate: Plate;
  world: World;
  pins: React.MutableRefObject<Pins>;
  /** The moon of this scene is a handle with a ring about it: names keep off the ring too. */
  ringed: boolean;
}) {
  const { camera, size } = useThree();
  const sung = useRef({ since: -1, w: 0, h: 0, level: 0, x: 0, y: 0, up: 0, back: false }).current;
  const v = useRef(new Vector3()).current;
  const seen = useRef(new WeakMap<Label, Shown>()).current;
  const crown = useRef(new Float32Array(3)).current;

  useFrame((_, delta) => {
    const landed = progress.current >= 0.9;
    // While a point is open its words have the page to themselves.
    const ready = landed && pins.current.open === null;
    pins.current.all.length = 0;
    const m = insets.current;
    const cursor = controls.current.dayCursor;
    const screen = (): [number, number] => {
      v.project(camera);
      return [(v.x * 0.5 + 0.5) * size.width, (0.5 - v.y * 0.5) * size.height];
    };
    const bars = bodies.map((b): Bar => {
      const reach = v.set(...b.foot).distanceTo(camera.position);
      const girth = (b.girth * camera.projectionMatrix.elements[5] * size.height) / 2 / reach;
      const foot = screen();
      v.set(b.foot[0], b.foot[1] + b.height, b.foot[2]);
      return { foot, top: screen(), girth };
    });
    const taken: Box[] = [];
    // Nothing is written across the moon, though a hairline may cross it. It is laid out
    // on the picture: see Sky.
    let moon: Box | null = null;
    if (world.stage === 'lake') {
      v.copy(LAKE_MOON).multiplyScalar(500).add(camera.position);
      const [mx, my] = screen();
      const r =
        (MOON * camera.projectionMatrix.elements[5] * size.height) / 2 + (ringed ? RING : 0);
      if (v.z < 1) moon = [mx - r, my - r, mx + r, my + r];
    }
    // The singer's name goes first, and the others make way for it.
    let flag: Box | null = null;
    const el0 = plate.node.current;
    if (el0) {
      let last = controls.current.chant[0];
      for (const c of controls.current.chant) if (c.y > last.y) last = c;
      const at = last.x >= 0 && world.time - last.y < PHRASE ? plate.over(last.x) : null;
      // One who sings off the page is only heard.
      if (at) v.set(...at);
      const [px, py] = at ? screen() : [-1, 0];
      const named = at !== null && ready && v.z < 1 && px > 4 && px < size.width - 4;
      if (named) {
        const fresh = last.y !== sung.since;
        if (fresh) {
          plate.write(last.x);
          sung.since = last.y;
          el0.style.height = '';
          sung.w = el0.offsetWidth;
          sung.h = el0.offsetHeight;
          sung.level = Math.min(sung.level, 0.35);
        }
        // A flag on the string: its pole is the left edge, unless there is no room to fly it.
        // It goes up the pole until it is clear of the columns, and of their names if it can be.
        if (fresh) {
          const names = labels
            .map(l => seen.get(l))
            .filter(b => b?.pin?.box || (b && b.level > 0.5))
            .map(b => b!.at);
          const tight = px + sung.w > size.width - m.right;
          const sides = tight ? [true] : px - sung.w > m.captionWidth ? [false, true] : [false];
          sung.up = 0;
          [sung.back] = sides;
          const from = py - sung.h;
          search: for (const loose of [false, true])
            for (let up = 0; from - up >= m.top; up += 10)
              for (const back of sides) {
                const x = back ? px - sung.w : px;
                const b: Box = [x, from - up, x + sung.w, from - up + sung.h - 20];
                if (bars.some(o => crosses(b, o, 4))) continue;
                if (!loose && names.some(o => hits(b, o, 8, 4))) continue;
                sung.up = up;
                sung.back = back;
                break search;
              }
        }
        const back = sung.back || px + sung.w > size.width - m.right;
        sung.x = Math.max(14, back ? px - sung.w : px);
        // With no room to either side it goes across, and its pole begins under it.
        const across = back && px - sung.w < 14;
        // On a phone the name would lie on the strings: it goes above them all, on a long line.
        const high = size.width < 600;
        sung.y = high ? m.top : Math.max(m.top, py - sung.h - sung.up);
        if (!high && sung.x < m.captionWidth)
          sung.y = Math.max(m.top, Math.min(sung.y, size.height - m.captionHeight - sung.h));
        el0.style.height =
          high || sung.up > 0 ? `${Math.max(sung.h, py - sung.y).toFixed(1)}px` : '';
        el0.classList.toggle('voice--back', back);
        el0.style.setProperty('--pole', `${(px - sung.x).toFixed(1)}px`);
        el0.style.setProperty('--under', across ? `${sung.h - 22}px` : '0');
        flag = [sung.x, sung.y, sung.x + sung.w, sung.y + sung.h];
        taken.push(flag);
      }
      // Its place is its own until it is gone, or the next name lies over what is left of it.
      else if (sung.level > FADED) taken.push([sung.x, sung.y, sung.x + sung.w, sung.y + sung.h]);
      sung.level += ((named ? 1 : 0) - sung.level) * (1 - Math.exp(-delta * (at ? 12 : 4)));
      el0.style.transform = `translate3d(${sung.x.toFixed(1)}px, ${sung.y.toFixed(1)}px, 0)`;
      el0.style.opacity = Math.max(0, (sung.level - FADED) / (1 - FADED)).toFixed(2);
      el0.style.visibility = sung.level <= FADED ? 'hidden' : 'visible';
    }
    const ends = [13, size.width - m.right - 1] as const;
    const free = (b: Box, gap: number) =>
      b[0] > 12 &&
      b[2] < size.width - m.right &&
      b[1] > m.top &&
      b[3] < size.height - m.bottom &&
      !(b[0] < m.captionWidth && b[3] > size.height - m.captionHeight) &&
      !(moon && hits(b, moon, 4 + gap, 2 + gap)) &&
      !bars.some(o => crosses(b, o, gap)) &&
      !taken.some(o => hits(b, o, 8 + gap, 3 + gap));
    // Where every point is first, so that no name is put across another's.
    for (const label of labels) {
      const el = nodes.current.get(label.id);
      if (!el) continue;
      let box = seen.get(label);
      if (!box) {
        const ways = options(label);
        const pin = label.opens ? makePin(label.opens) : null;
        box = {
          w: 0,
          h: 0,
          brief: null,
          level: 0,
          ways,
          way: 0,
          over: null,
          x: 0,
          y: 0,
          due: false,
          bird: 0,
          off: 0,
          pin,
          at: [0, 0, 0, 0],
          asked: false,
        };
        seen.set(label, box);
      }
      if (box.w === 0) {
        el.classList.remove('is-brief');
        box.w = el.offsetWidth;
        box.h = el.offsetHeight;
        if (label.more) {
          el.classList.add('is-brief');
          box.brief = [el.offsetWidth, el.offsetHeight];
          el.classList.toggle('is-brief', box.ways[box.way].brief === true);
        }
      }
      v.set(...label.at);
      if (label.flock !== undefined && controls.current.birds?.crown(label.flock, crown)) {
        // Unhurried, or it would twitch with every turn they take.
        if (box.over) box.over.lerp(v.fromArray(crown), 1 - Math.exp(-delta * 1.6));
        else box.over = new Vector3().fromArray(crown);
        v.copy(box.over);
      }
      const sky = controls.current.live;
      if (label.rides && sky) {
        const on = (k: number) => {
          v.fromArray(sky, (label.rides?.[k] ?? 0) * 3);
          const [x, y] = screen();
          return (
            v.z < 1 &&
            x > size.width * 0.3 &&
            x < size.width * 0.92 &&
            y > m.top + 60 &&
            y < size.height * 0.6
          );
        };
        if (!on(box.bird))
          box.bird = Math.max(
            0,
            label.rides.findIndex((_, k) => on(k))
          );
        v.fromArray(sky, label.rides[box.bird] * 3);
        // From one bird to the next it goes through the air as they do.
        if (box.over) box.over.lerp(v, 1 - Math.exp(-delta * 5));
        else box.over = v.clone();
        v.copy(box.over);
      }
      const { pin } = box;
      pin?.at.copy(v);
      const [px, py] = screen();
      box.x = px;
      box.y = py;
      box.due = v.z < 1 && !(cursor >= 0 && (label.day ?? 0) > cursor);
      if (pin) {
        // Two in one place cannot be told apart: the later one waits for the other to move.
        const apart = pin.on ? 24 : 30;
        pin.x = px;
        pin.y = py;
        pin.on =
          landed &&
          box.due &&
          px > 20 &&
          px < size.width - m.right &&
          py > m.top - 10 &&
          py < size.height - m.bottom &&
          !(px < m.captionWidth && py > size.height - m.captionHeight - 12) &&
          // Their own point is at the foot of the name, and stays.
          !(flag && hits([px - 9, py + 9, px + 9, py + 18], flag, 0, 0)) &&
          !pins.current.all.some(o => o.on && Math.hypot(o.x - px, o.y - py) < apart);
        pins.current.all.push(pin);
        const under = pins.current.over === pin.key;
        box.asked = under && (box.asked || pin.box === null);
      }
    }
    const first = labels.filter(l => seen.get(l)?.asked);
    for (const label of first.length
      ? [...first, ...labels.filter(l => !first.includes(l))]
      : labels) {
      const el = nodes.current.get(label.id);
      const box = seen.get(label);
      if (!el || !box) continue;
      const { ways, pin, x: px, y: py, due } = box;
      const sizeOf = (spot: Spot) => (spot.brief && box.brief) || ([box.w, box.h] as const);
      const across = (b: Box) =>
        pins.current.all.some(
          o => o !== pin && o.on && hits(b, [o.x - 10, o.y - 10, o.x + 10, o.y + 10], 7, 3)
        );
      const stem = (b: Box): Box =>
        b[1] > py
          ? [px - 1, Math.min(b[1], py + 4), px + 1, b[1]]
          : [px - 1, b[3], px + 1, Math.max(b[3], py - 4)];
      const held = box.way;
      // Moving back to a better spot needs room to spare, or words hop as the camera sways.
      let way =
        ready && due && (!pin || pin.on)
          ? ways.findIndex((option, i) => {
              const [w, h] = sizeOf(option);
              const b = place(option, px, py, w, h, pin !== null, ends);
              return (
                free(b, i < held ? 10 : 0) &&
                // Asked for by hand, it may lie over another point.
                (box.asked || !across(b)) &&
                (option.lift === 0 || !taken.some(o => hits(stem(b), o, 2, 0)))
              );
            })
          : -1;
      // Asked for, it is shown even among columns and rings.
      if (way < 0 && box.asked && ready && due) way = held;
      if (way >= 0 && way !== held) {
        box.way = way;
        box.level = 0;
        el.classList.toggle('is-brief', ways[way].brief === true);
      }
      const [w, h] = sizeOf(ways[box.way]);
      const spot = place(ways[box.way], px, py, w, h, pin !== null, ends);
      if (pin) pin.box = way >= 0 ? spot : null;
      if (way >= 0) {
        taken.push(spot);
        if (ways[way].lift !== 0) taken.push(stem(spot));
      }
      if (box.level === 0)
        el.style.setProperty(
          '--stem',
          `${Math.max(0, Math.abs(ways[box.way].lift) - (pin ? 0 : 4))}px`
        );
      box.at = spot;
      const [x0, y0] = spot;
      // The hairline stays on the point when the words have drawn aside.
      const off = ways[box.way].lift === 0 ? 0 : Math.round(px - x0 - w / 2);
      if (off !== box.off) {
        box.off = off;
        el.style.setProperty('--off', `${off}px`);
      }
      const clear = way >= 0;
      box.level += ((clear ? 1 : 0) - box.level) * (1 - Math.exp(-delta * 7));
      el.style.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
      el.style.opacity = box.level.toFixed(2);
      el.style.visibility = box.level < 0.02 ? 'hidden' : 'visible';
    }
  });

  return null;
}

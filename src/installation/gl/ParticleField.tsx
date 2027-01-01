/**
 * The archive itself: one sprite per record, never more and never fewer.
 *
 * Up close a voice is a bird and a photograph is a pair of eyes; far away both
 * are light. Act changes redirect the same grains, picking up from wherever an
 * interrupted flight had got to.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DynamicDrawUsage,
  MathUtils,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { Archive } from '../data';
import { Murmuration, type Threat } from '../flock';
import { MODEL, PETAL, petalAt, petalLean, turnAbout, type Layout, type Pose } from '../layouts';
import { LAKE_PHASE, SAME, fullAt } from '../moon';
import type { World } from '../world';
import { spread } from '../plumage';
import { swellTexture } from '../voices';
import { buildBirds } from './birds';
import { Choice } from './choice';
import { sizeToTarget } from './points';
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX } from './particleShader';
import { STANDS, type Route } from './routes';

/** An animal seen whole: which record it is, and where it stands on the canvas, pixels. */
export interface Body {
  record: number;
  x: number;
  y: number;
  r: number;
}

export interface FieldControls {
  /** Those of the scene that are in view, for a hand to find. */
  herd: Body[];
  pointer: Vector3;
  pointerStrength: number;
  /** Visible slice of the day, minutes. */
  window: [number, number];
  /** Season playback head in days, or -1. */
  dayCursor: number;
  species: number;
  station: number;
  /** 0 birds, 1 wild mammals, or -1 for everything. */
  kind: number;
  picked: number;
  /** Minute the dial's hand is on, or -1. */
  sweep: number;
  creature: number;
  drift: number;
  /** Recently sung records: (index, world time). */
  sung: Vector2[];
  /** Species singing as one, the latest few: (id, world time). */
  chant: Vector2[];
  /** The hand among the singers: where, and whether it is there. */
  baton: Vector4;
  /** The pointer on the screen, −1…1. */
  gaze: Vector2;
  /** Seconds the columns of this act have been turning. */
  spin: number;
  /** For each station: how far its bunch leans (x, z), and where it hangs (x, z). */
  hang: Vector4[];
  /** How much of the vine is there, 0–1. */
  ripe: number;
  /** Bunch under the hand, or -1, and the species of the berry. */
  bunch: number;
  berry: number;
  /** Bunch just touched, or -1, and how hard the phone was just tipped. */
  knock: number;
  swing: number;
  /** Day of the summer a visitor is pointing at, or -1. */
  dayPoint: number;
  /** The moon taken in the hand: its phase, and how firmly it is held, 0–1. */
  moon: Vector2;
  /** Where the needle is on the record of the summer, in days; −1 while it is lifted. */
  needle: number;
  /** When the needle last let a voice out, and whether that was a photograph (1) or not. */
  onset: Vector2;
  /** Record whose lantern a visitor is pointing at, or -1. */
  lamp: number;
  /** Hour of the petal a visitor is pointing at, or -1. */
  petal: number;
  /**
   * How long each hour's petal stands against its length with everyone in it, and as
   * many voices as it is long for now: one species in hand folds the flower to its own day.
   */
  petalScale: Float32Array;
  petals: number[];
  /** How the petals stand, by the shape of the page. */
  pose: Pose;
  /** Zone of the map that is asked about, or -1, and the one under the hand. */
  zone: number;
  zoneOver: number;
  /** For each station of the map: how much of what is asked about it has, 0–1. */
  ears: number[];
  /** How far each station's tube is lifted with the ground it stands on, scene units. */
  raised: number[];
  /** Page of the Red Book that is wanted. */
  page: number;
  /** Station whose flock a visitor is pointing at, or -1. */
  flock: number;
  /** Stations whose flocks are about to be put up. */
  startled: number[];
  /** When somebody last clapped their hands at the sky, ms. */
  clap: number;
  /** Where every record is while its bird is on the wing, or null. */
  live: Float32Array | null;
  /** The birds themselves, once they are home. */
  birds: Murmuration | null;
}

const SPREAD = 0.55;
const eased = (morph: number, seed: number) => {
  const t = Math.min(1, Math.max(0, morph * (1 + SPREAD) - seed * SPREAD));
  return t * t * (3 - 2 * t);
};

interface Props {
  archive: Archive;
  layout: Layout;
  controls: React.MutableRefObject<FieldControls>;
  world: World;
  seconds: number;
  /** How high grains arc in flight. */
  arc: number;
  /** By the `sky` the flock goes with the camera, past `via`. */
  route: Route;
  via: Vector3;
  /** Written with morph progress, 0–1. */
  progress: React.MutableRefObject<number>;
  /** A visitor asked for less movement. */
  calm: boolean;
}

/** How big birds are between two places. Over the shrinking valley they are close by. */
const SOARING: Record<Route, number> = {
  orbit: 1,
  round: 1,
  sky: 1,
  flood: 0.85,
  drain: 0.85,
  shrink: 0.4,
  inlay: 1,
  outlay: 1,
  // The valley brings its own, and sparks on the fruit stay sparks.
  unfurl: 0,
  wine: 0,
  pour: 0,
};

/** Share of the journey spent overhead. Mirrors `aloft()` in the shader. */
const aloft = (e: number) =>
  MathUtils.smoothstep(e, 0, 0.36) * (1 - MathUtils.smoothstep(e, 0.64, 1));

const fraction = (x: number) => x - Math.floor(x);
/** Where in the crossing flock a grain is: `crossing` in particleShader.ts, for a flight broken off. */
function crossing(seed: number, t: number, over: number): [number, number, number] {
  const along = seed * 2 - 1;
  const out = fraction(seed * 57.31) ** 0.6 * (1 - along * along * 0.8);
  const round = fraction(seed * 911.7) * Math.PI * 2;
  const wave = along * 2.7 + t * 0.55;
  const y = Math.cos(round) * 14 * out + Math.sin(wave) * 7;
  const z = Math.sin(round) * 21 * out + Math.cos(wave * 0.8) * 9;
  const roll = along * 1.5 + t * 0.2;
  const up = Math.cos(roll) * y - Math.sin(roll) * z;
  const aside = Math.sin(roll) * y + Math.cos(roll) * z;
  const turn = (t * 0.12 + 0.4) * over;
  return [
    Math.cos(turn) * along * 40 - Math.sin(turn) * aside,
    up,
    Math.sin(turn) * along * 40 + Math.cos(turn) * aside,
  ];
}

/** Moves a layout made for the valley onto the model, where the model stands in for it. */
function shrink(position: Float32Array, size: Float32Array) {
  const off = STANDS.toArray();
  for (let k = 0; k < position.length; k += 1) position[k] = position[k] * MODEL.scale + off[k % 3];
  for (let i = 0; i < size.length; i += 1) size[i] *= MODEL.scale;
}

export function ParticleField({
  archive,
  layout,
  controls,
  world,
  seconds,
  arc,
  route,
  via,
  progress,
  calm,
}: Props) {
  const n = archive.count;
  const camera = useThree(s => s.camera);
  const size = useThree(s => s.size);

  const field = useMemo(() => {
    const seed = new Float32Array(n);
    const scatter = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const s = Math.sin(i * 12.9898) * 43758.5453;
      seed[i] = s - Math.floor(s);
      scatter[i * 3] = Math.cos(i * 2.279) * (0.3 + seed[i]);
      scatter[i * 3 + 1] = 0.7 + seed[i] * 0.6;
      scatter[i * 3 + 2] = Math.sin(i * 1.985) * (0.3 + seed[i]);
    }
    const g = new BufferGeometry();
    const add = (name: string, data: Float32Array, size: number) =>
      g.setAttribute(name, new BufferAttribute(data, size));
    const buffers = {
      from: Float32Array.from(layout.position),
      to: Float32Array.from(layout.position),
      colorFrom: Float32Array.from(layout.color),
      colorTo: Float32Array.from(layout.color),
      sizeFrom: Float32Array.from(layout.size),
      sizeTo: Float32Array.from(layout.size),
      axis: new Float32Array(n * 3),
      seed,
      scatter,
      /** How big each is on the wing. */
      span: Float32Array.from(archive.sp, kind => 0.72 * spread(archive.species[kind])),
    };
    add('position', buffers.from, 3);
    add('aTo', buffers.to, 3);
    add('aColorFrom', buffers.colorFrom, 3);
    add('aColorTo', buffers.colorTo, 3);
    add('aSizeFrom', buffers.sizeFrom, 1);
    add('aSizeTo', buffers.sizeTo, 1);
    add('aScatter', scatter, 3);
    add('aAxis', buffers.axis, 3);
    // Packed: WebGL guarantees only sixteen attributes.
    const when = new Float32Array(n * 3);
    const who = new Float32Array(n * 4);
    const tag = new Float32Array(n * 4);
    for (let i = 0; i < n; i += 1) {
      const [rise, set] = archive.sun[archive.day[i]];
      const dark = archive.minute[i] < rise || archive.minute[i] > set ? 1 : 0;
      when.set([archive.minute[i], archive.day[i], dark], i * 3);
      who.set([archive.sp[i], archive.st[i], archive.kind[i], archive.src[i]], i * 4);
      const kind = archive.sp[i];
      const doubt = archive.species[kind].doubtful ? 1 : 0;
      tag.set([seed[i], i, doubt, buffers.span[i]], i * 4);
    }
    add('aWhen', when, 3);
    add('aWho', who, 4);
    add('aTag', tag, 4);

    const material = new ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      defines: { STATIONS: archive.stations.length },
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms: {
        uMorph: { value: 1 },
        uVia: { value: via },
        uCross: { value: 0 },
        uSpread: { value: 1 },
        uAloft: { value: 0 },
        uArc: { value: 3 },
        uTime: { value: 0 },
        uScale: { value: 500 },
        uDrift: { value: 0 },
        uCreature: { value: 0 },
        uDay: { value: 0 },
        uPointer: { value: new Vector3(0, -999, 0) },
        uPush: { value: 0 },
        uWindow: { value: [0, 1440] },
        uDayCursor: { value: new Choice() },
        uSpecies: { value: new Choice() },
        uStation: { value: new Choice() },
        uKind: { value: new Choice() },
        uPicked: { value: -1 },
        uSweep: { value: new Choice() },
        uPose: { value: new Vector2(PETAL.shut, PETAL.open) },
        uPetal: { value: controls.current.petalScale },
        uMirror: { value: 0 },
        uWing: { value: 0 },
        uSung: { value: controls.current.sung },
        uChant: { value: controls.current.chant },
        uSwell: { value: swellTexture(archive) },
        uHang: { value: controls.current.hang },
        uRipe: { value: 0 },
        uBeads: { value: 0 },
        uRaised: { value: controls.current.raised },
        uDayPoint: { value: new Choice() },
        uMoonHeld: { value: new Vector4(LAKE_PHASE, 0, SAME, fullAt(archive)) },
        uSpin: { value: 0 },
        uWhirl: { value: 0 },
        uAspect: { value: 1.6 },
        uBaton: { value: new Vector4() },
        uGaze: { value: new Vector3() },
      },
    });
    const points = new Points(g, material);
    points.frustumCulled = false;
    points.renderOrder = 10;
    const birds = buildBirds(g, material.uniforms, archive.species, world);
    // The water's own camera does not see this layer: there a bird is a point of light.
    birds.mesh.layers.set(1);
    camera.layers.enable(1);
    for (const drawn of [points, birds.mesh]) {
      sizeToTarget(drawn, material.uniforms.uScale);
      const fit = drawn.onBeforeRender;
      drawn.onBeforeRender = (...call) => {
        // Water draws the scene through a camera of its own.
        material.uniforms.uMirror.value = call[2] === camera ? 0 : 1;
        fit.apply(drawn, call);
      };
    }
    (g.getAttribute('aTo') as BufferAttribute).setUsage(DynamicDrawUsage);
    return { points, birds, material, geometry: g, buffers };
    // The field outlives every act; layouts are written into it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archive, camera, world]);

  useEffect(
    () => () => {
      field.birds.dispose();
      field.geometry.dispose();
      field.material.dispose();
    },
    [field]
  );

  /** The birds of this act, if it lets them fly. */
  const flock = useRef<Murmuration | null>(null);
  const threat = useRef({
    from: new Vector3(),
    along: new Vector3(),
    seen: { from: [0, 0, 0], along: [0, 0, 0], reach: 0, strength: 0 } as Threat,
  }).current;
  const changed = (names: string[]) => {
    for (const name of names) field.geometry.getAttribute(name).needsUpdate = true;
    field.birds.changed(names);
  };
  const was = useRef<Layout | null>(null);
  const flight = useRef({
    t: 1,
    m: 1,
    arc: 3,
    crossing: false,
    spread: 1,
    /** How big, of their full size, they are on the wing; none if they do not take off. */
    aloft: 0,
    hold: 0,
    loan: false,
  });

  useLayoutEffect(() => {
    const b = field.buffers;
    const swept = field.material.uniforms.uSweep.value as Choice;
    const whirl = field.material.uniforms.uWhirl.value;
    // They leave from where their column has turned to, or the wind has taken them.
    const adrift = was.current?.aloft;
    if (adrift && flight.current.t >= 1)
      for (let i = 0; i < n; i += 1) {
        const [x, y, z] = adrift(i, world.time);
        b.to.set([x, y, z], i * 3);
      }
    was.current = layout;
    for (let i = 0; i < n; i += 1) {
      const rate = b.axis[i * 3 + 2];
      if (rate !== 0)
        turnAbout(b.to, i, b.axis[i * 3], b.axis[i * 3 + 1], controls.current.spin * rate);
      // And from the petal as far as the hour had bent it.
      else if (b.axis[i * 3] < 0) {
        const hour = -b.axis[i * 3] - 1;
        const along = b.axis[i * 3 + 1] * controls.current.petalScale[hour];
        const { pose } = controls.current;
        const lean = petalLean(hour, swept.x, pose);
        const [shut, low] = petalAt(b.axis[i * 3 + 1], PETAL.shut);
        const [r, y] = petalAt(along, pose.shut + (lean - pose.shut) * swept.y);
        const out = Math.hypot(b.to[i * 3], b.to[i * 3 + 2]) || 1;
        b.to[i * 3] *= 1 + ((r - shut) * whirl) / out;
        b.to[i * 3 + 1] += (y - low) * whirl;
        b.to[i * 3 + 2] *= 1 + ((r - shut) * whirl) / out;
      }
    }
    controls.current.spin = 0;
    field.material.uniforms.uWhirl.value = 0;
    if (layout.axis) b.axis.set(layout.axis);
    else b.axis.fill(0);
    const { m: t, arc: bow, crossing: high, spread: wide, aloft: rise } = flight.current;
    const sky = via.toArray();
    for (let i = 0; i < n; i += 1) {
      const e = eased(t, b.seed[i]);
      const lift = Math.sin(e * Math.PI) * bow;
      const over = high ? aloft(e) : 0;
      const own = over > 0 ? crossing(b.seed[i], world.time, over) : [0, 0, 0];
      for (let c = 0; c < 3; c += 1) {
        const k = i * 3 + c;
        b.from[k] += (b.to[k] - b.from[k]) * e + b.scatter[k] * lift;
        b.from[k] += (sky[c] + own[c] * wide - b.from[k]) * over;
        b.colorFrom[k] += (b.colorTo[k] - b.colorFrom[k]) * e;
      }
      b.sizeFrom[i] += (b.sizeTo[i] - b.sizeFrom[i]) * e;
      if (rise > 0 && archive.src[i] === 0)
        b.sizeFrom[i] = Math.max(
          b.sizeFrom[i],
          b.span[i] * rise * MathUtils.smoothstep(Math.sin(e * Math.PI), 0, 0.5)
        );
    }
    // Between the model and the lake they keep together over the water.
    const low = route === 'flood' || route === 'drain';
    b.to.set(layout.position);
    // And what is under way is met where it will be by then.
    if (layout.aloft)
      for (let i = 0; i < n; i += 1) {
        const [x, y, z] = layout.aloft(i, world.time + seconds);
        b.to.set([x, y, z], i * 3);
      }
    b.colorTo.set(layout.color);
    b.sizeTo.set(layout.size);
    flock.current = layout.guide ? new Murmuration(layout.guide) : null;
    if (route === 'shrink') shrink(b.from, b.sizeFrom);
    if (route === 'unfurl') shrink(b.to, b.sizeTo);
    changed(['position', 'aTo', 'aColorFrom', 'aColorTo', 'aSizeFrom', 'aSizeTo', 'aAxis']);
    flight.current = {
      t: 0,
      m: 0,
      arc,
      crossing: route === 'sky' || low,
      spread: low ? 0.45 : 1,
      aloft: SOARING[route],
      // Nothing leaves the vine until the camera is inside the berry.
      hold: route === 'wine' ? 0.42 : 0,
      loan: route === 'unfurl',
    };
    progress.current = 0;
    // The route belongs to the move that brought this layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, field, n, arc, via, progress]);

  useFrame((_, delta) => {
    const u = field.material.uniforms;
    const c = controls.current;
    const f = flight.current;
    if (f.t < 1) {
      // `progress` may be pushed to 1 from outside to land everything at once.
      f.t = Math.min(1, Math.max(progress.current, f.t + Math.min(delta, 0.1) / seconds));
      progress.current = f.t;
    }
    if (f.loan) {
      if (world.stage === 'valley') {
        // The valley is itself again, and so are the places in it.
        const b = field.buffers;
        b.to.set(layout.position);
        b.sizeTo.set(layout.size);
        changed(['aTo', 'aSizeTo']);
        f.t = 1;
        f.loan = false;
        progress.current = 1;
      } else {
        // Until then the words, which are the valley's, stay away.
        f.t = Math.min(f.t, 0.9999);
        progress.current = Math.min(f.t, 0.6);
      }
    }
    // Birds are already on the wing where the others are going to join them.
    if (flock.current && !f.loan) {
      const { gaze } = c;
      const near = c.pointerStrength > 0 && f.t >= 1;
      threat.from.setFromMatrixPosition(camera.matrixWorld);
      threat.along.set(gaze.x, gaze.y, 0.5).unproject(camera).sub(threat.from).normalize();
      const clapped = Math.max(0, 1 - (performance.now() - c.clap) / 700);
      const seen = threat.seen as { -readonly [K in keyof Threat]: Threat[K] };
      seen.from = threat.from.toArray();
      seen.along = threat.along.toArray();
      seen.reach = (layout.guide?.sight ?? 1) * (1.5 + 3.5 * clapped);
      seen.strength = 0.55 + 0.45 * clapped;
      for (const station of c.startled) flock.current.startle(station);
      flock.current.fly(Math.min(delta, 0.1) * (calm ? 0.45 : 1), near ? threat.seen : null);
      const { go } = field.birds;
      flock.current.write(field.buffers.to, go.array as Float32Array);
      go.needsUpdate = true;
      changed(['aTo']);
      c.live = f.t >= 1 ? field.buffers.to : null;
    } else c.live = null;
    c.birds = c.live ? flock.current : null;
    c.startled.length = 0;
    f.m = f.hold ? Math.max(0, (f.t - f.hold) / (1 - f.hold)) : f.t;
    const ease = (rate: number) => 1 - Math.exp(-delta * rate);
    u.uMorph.value = f.m;
    u.uArc.value = f.arc;
    u.uCross.value = f.crossing ? 1 : 0;
    u.uSpread.value = f.spread;
    u.uAloft.value = f.aloft;
    u.uTime.value = world.time;
    u.uDay.value = 1 - world.night;
    u.uPointer.value.copy(c.pointer);
    u.uPush.value += (c.pointerStrength - u.uPush.value) * ease(4);
    u.uDrift.value += (c.drift - u.uDrift.value) * ease(1.4);
    // On the way from one place to another they are birds, whatever they are there.
    const aloft = f.aloft > 0 && f.t > 0.02 && f.t < 0.8;
    const alive = aloft ? Math.max(c.creature, 0.9) : c.creature;
    u.uCreature.value += (alive - u.uCreature.value) * ease(alive > c.creature ? 2.6 : 1.6);
    u.uWindow.value = c.window;
    u.uDayCursor.value.follow(c.dayCursor, delta, true);
    u.uDayPoint.value.follow(c.dayPoint, delta);
    u.uMoonHeld.value.x = c.moon.x;
    u.uMoonHeld.value.y = c.moon.y;
    u.uSpecies.value.follow(c.species, delta);
    u.uStation.value.follow(c.station, delta);
    u.uKind.value.follow(c.kind, delta);
    u.uPicked.value = c.picked;
    u.uSweep.value.follow(c.sweep, delta, true);
    u.uPose.value.set(c.pose.shut, c.pose.open);
    const wings = layout.guide || aloft ? 1 : 0;
    u.uWing.value += (wings - u.uWing.value) * ease(wings ? 2.4 : 1.2);
    field.birds.mesh.visible = u.uWing.value > 0.01;
    const still = calm ? 0.25 : 1;
    u.uWhirl.value += ((f.t >= 1 ? 1 : 0) - u.uWhirl.value) * ease(1.2);
    c.spin += Math.min(delta, 0.1) * u.uWhirl.value * still;
    u.uSpin.value = c.spin;
    const hand = u.uBaton.value as Vector4;
    // It appears where it is, and only then follows.
    const follow = hand.w < 0.05 ? 1 : ease(9);
    hand.x += (c.baton.x - hand.x) * follow;
    hand.y += (c.baton.y - hand.y) * follow;
    hand.z += (c.baton.z - hand.z) * follow;
    hand.w += (c.baton.w - hand.w) * ease(c.baton.w > hand.w ? 5 : 1.4);
    const gaze = u.uGaze.value as Vector3;
    const here = c.pointerStrength > 0 ? 1 : 0;
    const turn = gaze.z < 0.05 ? 1 : ease(4.5);
    gaze.x += (c.gaze.x - gaze.x) * turn;
    gaze.y += (c.gaze.y - gaze.y) * turn;
    gaze.z += (here - gaze.z) * ease(2.2);
    u.uAspect.value = size.width / size.height;
    u.uRipe.value = c.ripe;
    // Over the map the last of them lands as a bead and not as a light.
    const solid = layout.beads && f.t > 0.9 ? 1 : 0;
    u.uBeads.value += (solid - u.uBeads.value) * ease(solid ? 5 : 9);
    if (Math.abs(solid - u.uBeads.value) < 0.01) u.uBeads.value = solid;
    field.points.material.depthWrite = u.uBeads.value > 0.5;
  });

  return (
    <>
      <primitive object={field.birds.mesh} />
      <primitive object={field.points} />
    </>
  );
}

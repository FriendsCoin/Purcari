/**
 * The roll on a light table. Every frame of it is a piece of film of its own here: each comes
 * off the strip where it hung in the scene, flies to its place, and lies there with a lamp
 * under it. It is laid in front of everything else, on the page itself and not in the scene.
 */

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DynamicDrawUsage,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { CLIPS } from '../film/clips';
import { PITCH } from '../film/paths';
import { hasPrint } from '../film/prints';
import { roomOf, type Spread, type Strip } from '../film/table';
import { FILM } from './strip';

/** As many leaders as there can be strips. */
const LEADERS = 24;
const SLOTS = CLIPS.length + LEADERS;
/** Points along a piece; across it there are two. */
const ALONG = 5;
const POINTS = ALONG * 2;
/** A piece is drawn a little wider than the film is, so that its edge can be a soft one. */
const PAST = 0.53;
/** The words of the leaders, so many to a row. */
const SHEET = [4, 6] as const;

/** Seconds in which all of it is laid, or laid anew; and the share of that in which the last sets off. */
const LAYS = 1.5;
const LATE = 0.45;
/** How large a piece under the loupe is, pixels to a frame, and the share of the page it may have. */
const LOUPE = 430;
const SHARE = 0.34;
/** How much nearer the ends of the table are than its middle, a share of the way to it. */
const BEND = 0.055;

const pieceVertex = /* glsl */ `
  attribute vec2 film, cut;
  attribute vec4 piece;
  attribute vec2 page;
  varying vec2 vFilm, vCut, vPage;
  varying vec4 vPiece;
  void main(){
    vFilm = film; vCut = cut; vPiece = piece; vPage = page;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }`;

const pieceFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uWords;
  /** The piece under the loupe, pixels: its middle and half its size; and how far it is up. */
  uniform vec4 uLoupe;
  uniform float uUp, uSheen;
  /** From where to where it is seen, down the page. */
  uniform vec2 uWindow;
  varying vec2 vFilm, vCut, vPage;
  /** Clip, how much of it there is, its light, and whether it is the one under the loupe. */
  varying vec4 vPiece;
  vec3 lampOf(vec3 s){ return pow(max(s, 0.0), vec3(2.2)); }
  /** A leader: dark, and written on by hand with light. */
  vec3 blankFrame(float n, vec2 p, float in_){
    float k = -n - 2.0;
    vec2 at = (vec2(mod(k, ${SHEET[0].toFixed(1)}), floor(k / ${SHEET[0].toFixed(1)})) + vec2(p.x, 1.0 - p.y)) / vec2(${SHEET[0].toFixed(1)}, ${SHEET[1].toFixed(1)});
    vec4 ink = texture2D(uWords, vec2(at.x, 1.0 - at.y));
    vec3 c = mix(vec3(0.016, 0.006, 0.003), ink.rgb * ink.rgb, ink.a);
    return mix(vec3(0.05, 0.018, 0.006), c, in_);
  }
  ${FILM}
  void main(){
    float u = vFilm.x, v = vFilm.y;
    vec2 dx = dFdx(vFilm), dy = dFdy(vFilm);
    float aa = max(0.0008, 0.75 * max(length(vec2(dx.x * PITCH, dx.y)), length(vec2(dy.x * PITCH, dy.y))));
    vec2 px = vec2(length(vec2(dx.x, dy.x)) * PITCH / (2.0 * HALF.x), length(vec2(dx.y, dy.y)) / (2.0 * HALF.y)) * uTile;
    float lod = clamp(log2(max(px.x, px.y)) - 0.35, 0.0, 3.0);
    // What is the same over the whole of a piece comes here a hair off all the same.
    vec4 got = piece(floor(vPiece.x * 2.0 + 0.5) * 0.5, u, u * PITCH, v, aa, lod);
    // What is under the loupe is off the table, and has the light and not the strips behind its holes.
    got = mix(got, vec4(mix(vec3(0.36, 0.2, 0.08), got.rgb, got.a), 1.0), vPiece.w);
    float alpha = got.a * (1.0 - smoothstep(0.5 - aa, 0.5 + aa * 0.5, abs(v)));
    vec2 end = (0.5 - vec2(-u, u)) * PITCH;
    alpha *= mix(1.0, smoothstep(0.0, 2.0 * aa, end.x), vCut.x) * mix(1.0, smoothstep(0.0, 2.0 * aa, end.y), vCut.y);
    alpha *= vPiece.y * smoothstep(uWindow.x - 26.0, uWindow.x + 10.0, vPage.y) * (1.0 - smoothstep(uWindow.y - 10.0, uWindow.y + 26.0, vPage.y));
    if (alpha < 0.004) discard;
    vec3 c = got.rgb * vPiece.z;
    // What is round the loupe is in the shade of it.
    vec2 off = max(abs(vPage - uLoupe.xy) - uLoupe.zw, 0.0);
    c *= mix(1.0 - 0.72 * uUp * exp(-dot(off, off) / (uLoupe.w * uLoupe.w * 0.5)), 1.0, vPiece.w);
    // It is shiny, and the window it lies under goes over it as one moves.
    float band = (vPage.x * 0.8 + vPage.y * 0.42) / 900.0 - uSheen;
    c += vec3(0.5, 0.56, 0.7) * 0.03 * exp(-band * band * 40.0) * (1.0 - 0.6 * vPiece.w);
    c += vec3(0.9, 0.7, 0.5) * 0.05 * smoothstep(0.5 - 0.012 - aa * 2.0, 0.5 - aa, abs(v));
    gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), alpha);
  }`;

const lampFragment = /* glsl */ `
  uniform vec2 uSize;
  /** The sheet of light, pixels from the upper left corner: its middle and half its size. */
  uniform vec4 uPlate;
  uniform float uOn, uGlow, uUp;
  varying vec2 vPage;
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main(){
    vec2 p = vec2(vPage.x, 1.0 - vPage.y) * uSize;
    // Ground glass with lamps under it. It has no edge: the light goes out towards the ends.
    vec2 r = (p - uPlate.xy) / (uPlate.zw + vec2(34.0, 26.0));
    float far = sqrt(sqrt(dot(r * r, r * r)));
    float light = 1.0 - smoothstep(0.5, 1.16, far);
    light *= light * (0.9 + 0.1 * cos(r.y * 9.4)) * (1.0 - 0.6 * uUp) * uGlow;
    // Hot in the middle, and redder the less there is of it.
    vec3 lamp = vec3(1.0, 0.9, 0.74) * vec3(light, pow(light, 1.34), pow(light, 1.9));
    float spill = exp(-max(far - 0.7, 0.0) * 3.4) * uGlow;
    vec3 c = vec3(0.021, 0.018, 0.028) + vec3(0.09, 0.036, 0.012) * spill + lamp * 0.92;
    c = pow(c, vec3(1.0 / 1.35));
    c += (hash(gl_FragCoord.xy) - 0.5) * 0.014;
    gl_FragColor = vec4(c, uOn);
  }`;

/** Where the film has a point in the scene: so many frames from the gate, −½…½ across it. */
export type Spot = (along: number, across: number, out: Vector3) => Vector3;

/** What the table takes from the strip it came off. */
export interface Hung {
  spot: Spot;
  /** Frames there are of it before the gate and after it. */
  before: number;
  after: number;
  /** Where on it a clip is, in frames from the gate; or null. */
  place: (clip: number) => number | null;
}

type Shared = Record<
  | 'uSheet'
  | 'uLiveA'
  | 'uLiveB'
  | 'uPrint'
  | 'uTile'
  | 'uLive'
  | 'uSeenA'
  | 'uSeenB'
  | 'uAny'
  | 'uGround'
  | 'uStep'
  | 'uLamp',
  { value: unknown }
>;

interface Lie {
  x: number;
  y: number;
  turn: number;
  pitch: number;
  alpha: number;
}

const nowhere = (): Lie => ({ x: 0, y: 0, turn: 0, pitch: 0, alpha: 0 });
const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

export type Table = ReturnType<typeof buildTable>;

export function buildTable(shared: Shared, small: boolean) {
  const geometry = new BufferGeometry();
  const count = SLOTS * POINTS;
  const dynamic = (size: number) =>
    new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
  const at = dynamic(3);
  const page = dynamic(2);
  const piece = dynamic(4);
  const cut = dynamic(2);
  const film = new Float32Array(count * 2);
  for (let s = 0; s < SLOTS; s += 1)
    for (let i = 0; i < POINTS; i += 1)
      film.set([(i >> 1) / (ALONG - 1) - 0.5, i % 2 ? PAST : -PAST], (s * POINTS + i) * 2);
  const index = new BufferAttribute(new Uint16Array(SLOTS * (ALONG - 1) * 6), 1).setUsage(
    DynamicDrawUsage
  );
  geometry.setAttribute('position', at);
  geometry.setAttribute('page', page);
  geometry.setAttribute('piece', piece);
  geometry.setAttribute('cut', cut);
  geometry.setAttribute('film', new BufferAttribute(film, 2));
  geometry.setIndex(index);

  const [tw, th] = small ? [200, 108] : [320, 172];
  const canvas = document.createElement('canvas');
  canvas.width = tw * SHEET[0];
  canvas.height = th * SHEET[1];
  const words = new CanvasTexture(canvas);
  words.minFilter = LinearMipmapLinearFilter;
  words.magFilter = LinearFilter;
  words.anisotropy = 4;

  const uniforms = {
    ...shared,
    uWords: { value: words as Texture },
    uLoupe: { value: new Vector4(-999, -999, 1, 1) },
    uUp: { value: 0 },
    uSheen: { value: 0 },
    uWindow: { value: new Vector2() },
  };
  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as ShaderMaterial['uniforms'],
    vertexShader: pieceVertex,
    fragmentShader: pieceFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    side: 2,
  });
  const pieces = new Mesh(geometry, material);
  pieces.frustumCulled = false;
  const scene = new Scene();
  scene.add(pieces);

  const sheet = new BufferGeometry();
  sheet.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  const lamp = new ShaderMaterial({
    uniforms: {
      uSize: { value: new Vector2(1, 1) },
      uPlate: { value: new Vector4(0, 0, 1, 1) },
      uOn: { value: 0 },
      uGlow: { value: 0 },
      uUp: { value: 0 },
    },
    vertexShader:
      'varying vec2 vPage; void main(){ vPage = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: lampFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const plate = new Mesh(sheet, lamp);
  plate.frustumCulled = false;
  const under = new Scene();
  under.add(plate);
  const flat = new OrthographicCamera();

  const from = Array.from({ length: SLOTS }, nowhere);
  const now = Array.from({ length: SLOTS }, nowhere);
  const to = Array.from({ length: SLOTS }, nowhere);
  /** How late each sets off, 0–1; how far it is up; which clip it is of. */
  const late = new Float32Array(SLOTS);
  const up = new Float32Array(SLOTS);
  const clipOf = Array.from({ length: SLOTS }, (_, i) => (i < CLIPS.length ? i : -1));
  const order = Array.from({ length: SLOTS }, (_, i) => i);

  const s = {
    /** 0 on the strip, 1 on the table. */
    open: 0,
    /** Seconds since it was last laid anew. */
    since: LAYS,
    spread: null as Spread | null,
    strips: [] as Strip[],
    size: [1, 1] as [number, number],
    look: { x: 0, y: 0 },
    shape: [0, 0, 1, 1] as [number, number, number, number],
    /** What the sheet of light is on its way to. */
    lit: [0, 0, 1, 1] as [number, number, number, number],
  };
  const world = new Vector3();
  const hung = new Vector3();

  /** What is written on the leaders. */
  function write(strips: Strip[]) {
    const c = canvas.getContext('2d')!;
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.textBaseline = 'alphabetic';
    const k = tw / 320;
    strips.forEach((strip, i) => {
      c.save();
      c.translate((i % SHEET[0]) * tw, Math.floor(i / SHEET[0]) * th);
      c.beginPath();
      c.rect(0, 0, tw, th);
      c.clip();
      c.scale(k, k);
      const long = strip.name.split(' ').sort((a, b) => b.length - a.length)[0];
      let size = 50;
      const serif = (px: number) => `400 ${px}px 'Old Standard TT', 'Times New Roman', serif`;
      c.font = serif(size);
      size = Math.min(56, (size * 284) / Math.max(150, c.measureText(long).width));
      c.font = serif(size);
      c.fillStyle = '#ffce8a';
      const lines: string[] = [];
      for (const word of strip.name.split(' ')) {
        const last = lines[lines.length - 1];
        if (last !== undefined && c.measureText(`${last} ${word}`).width < 288)
          lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
      }
      lines.slice(0, 2).forEach((line, j) => c.fillText(line, 16, 20 + size * (0.78 + j * 0.98)));
      c.font = `400 29px Golos, system-ui, sans-serif`;
      c.fillStyle = '#e8c9a4';
      if (strip.note) {
        // In as many lines as it takes, if the name has left room for them.
        const notes: string[] = [];
        for (const word of strip.note.split(' ')) {
          const last = notes[notes.length - 1];
          if (last !== undefined && c.measureText(`${last} ${word}`).width < 290)
            notes[notes.length - 1] = `${last} ${word}`;
          else notes.push(word);
        }
        const top = 20 + size * (0.78 + (Math.min(2, lines.length) - 1) * 0.98) + 37;
        notes
          .slice(0, lines.length > 1 ? 1 : 2)
          .forEach((line, j) => c.fillText(line, 17, top + j * 32));
      }
      c.font = `600 40px Golos, system-ui, sans-serif`;
      c.fillStyle = '#ff9f43';
      c.textAlign = 'right';
      c.fillText(String(strip.clips.length), 302, 156);
      c.restore();
    });
    words.needsUpdate = true;
  }

  /** From a point of the page, pixels, to where that is before the camera. */
  function before(camera: PerspectiveCamera, x: number, y: number, far: number, out: Vector3) {
    const [w, h] = s.size;
    const e = camera.projectionMatrix.elements;
    const b = BEND * (w > h ? 1 : 0.2);
    const nx = ((x / w) * 2 - 1) * (1 - b);
    const ny = (1 - (y / h) * 2) * (1 - b / 2);
    // The table is bent round whoever stands at it, and turns a little as they move.
    const bend = far * (1 - b * nx * nx);
    const d = bend * (1 + 0.05 * s.look.x * nx - 0.035 * s.look.y * ny);
    out.set((nx * far + e[8] * d) / e[0], (ny * far + e[9] * d) / e[5], -d);
    return out.applyMatrix4(camera.matrixWorld);
  }

  /** The frame a point of the page is over, as they lie; or −1. */
  function pick(x: number, y: number): number {
    if (!s.spread || s.open < 0.9) return -1;
    for (let i = 0; i < SLOTS; i += 1) {
      const l = to[i];
      if (l.alpha < 0.5) continue;
      const [cx, cy] = bent(l.x, l.y - table.scroll);
      const [dx, dy] = [x - cx, y - cy];
      if (Math.abs(dx) < l.pitch / 2 && Math.abs(dy) < (l.pitch / PITCH / 2) * 1.04) return i;
    }
    return -1;
  }
  /** Where a place on it is seen, for the bend of it. */
  function bent(x: number, y: number): [number, number] {
    const [w, h] = s.size;
    const b = BEND * (w > h ? 1 : 0.2);
    // It is so much smaller that its ends, which are nearer, still end where the page has room.
    const nx = ((x / w) * 2 - 1) * (1 - b);
    const ny = ((y / h) * 2 - 1) * (1 - b / 2);
    const by = 1 / (1 - b * nx * nx);
    return [((nx * by + 1) / 2) * w, ((ny * by + 1) / 2) * h];
  }

  const table = {
    /** The visitor wants it. */
    on: false,
    /** The slot under the hand, or −1. */
    over: -1,
    /** Pixels it has been pulled up by, and the most there are of that. */
    scroll: 0,
    most: 0,
    speed: 0,
    held: false,
    uniforms,
    pick,
    clipOf: (slot: number) => (slot < 0 ? -1 : clipOf[slot]),
    /** Which strip a leader is of. */
    stripOf: (slot: number) => (slot < CLIPS.length ? -1 : slot - CLIPS.length),
    get open() {
      return s.open;
    },
    get spread() {
      return s.spread;
    },

    /** Lays these strips on it, from wherever everything is. */
    lay(strips: Strip[], spread: Spread, size: { width: number; height: number }) {
      const fresh = s.spread === null || s.open <= 0;
      s.size = [size.width, size.height];
      s.spread = spread;
      const same = s.strips === strips;
      s.strips = strips;
      if (!same) write(strips);
      for (let i = 0; i < SLOTS; i += 1) {
        Object.assign(from[i], now[i]);
        to[i].alpha = 0;
        to[i].pitch = spread.pitch * 0.5;
        if (i >= CLIPS.length && !same) from[i].alpha = 0;
      }
      const c = cut.array as Float32Array;
      const room = roomOf(s.size[0], s.size[1]);
      spread.pieces.forEach((p, k) => {
        const i = p.clip < 0 ? CLIPS.length + p.strip : p.clip;
        const l = to[i];
        l.x = room.x + p.x;
        l.y = room.y + p.y;
        l.turn = p.turn;
        l.pitch = spread.pitch;
        l.alpha = 1;
        late[i] = k / Math.max(1, spread.pieces.length - 1);
        if (from[i].alpha <= 0 || fresh) Object.assign(from[i], l, { alpha: fresh ? 1 : 0 });
        for (let j = 0; j < POINTS; j += 1)
          c.set([Number(p.cut[0]), Number(p.cut[1])], (i * POINTS + j) * 2);
      });
      cut.needsUpdate = true;
      s.since = fresh ? LAYS : 0;
      const wide = spread.pieces.reduce((n, p) => Math.max(n, p.x), 0) + spread.pitch / 2;
      const left = spread.pieces.reduce((n, p) => Math.min(n, p.x), Infinity) - spread.pitch / 2;
      const pad = spread.pitch * 0.16;
      const tall = Math.min(room.h, spread.tall);
      s.lit = [
        room.x + (left + wide) / 2,
        room.y + room.h / 2,
        (wide - left) / 2 + pad,
        tall / 2 + pad * 0.6,
      ];
      if (fresh) s.shape = [...s.lit];
      table.most = Math.max(0, spread.tall - room.h);
      table.scroll = MathUtils.clamp(table.scroll, 0, table.most);
      table.over = -1;
    },

    /** The piece next to this one: along the strips, or in the row above or below. */
    step(from: number, across: number, down: number): number {
      if (!s.spread) return -1;
      const on = s.spread.pieces.map(p => (p.clip < 0 ? CLIPS.length + p.strip : p.clip));
      if (from < 0 || !on.includes(from)) return on[1] ?? -1;
      if (across) return on[(on.indexOf(from) + across + on.length) % on.length];
      const here = to[from];
      const tall = here.pitch / PITCH;
      let best = from;
      let least = Infinity;
      for (const i of on) {
        const rows = ((to[i].y - here.y) * down) / tall;
        if (rows < 0.6) continue;
        const d = Math.round(rows) * 100 + Math.abs(to[i].x - here.x) / here.pitch;
        if (d < least) [best, least] = [i, d];
      }
      // Where there are more of them than the page has room for, it is pulled up to this one.
      const room = roomOf(s.size[0], s.size[1]);
      const y = to[best].y - room.y;
      table.scroll = MathUtils.clamp(
        table.scroll,
        Math.max(0, y + tall * 0.6 - room.h),
        Math.max(0, Math.min(table.most, y - tall * 0.6))
      );
      return best;
    },

    /** A corner of a piece as it lies now, −½…½ along and across. */
    corner(clip: number, along: number, across: number, out: Vector3): Vector3 {
      const p = at.array as Float32Array;
      const i = (along + 0.5) * (ALONG - 1);
      const k = Math.min(ALONG - 2, Math.floor(i));
      const u = i - k;
      const v = (across + PAST) / (2 * PAST);
      const read = (j: number, n: number) => p[(clip * POINTS + j) * 3 + n];
      const of = (n: number) =>
        (read(k * 2, n) * (1 - v) + read(k * 2 + 1, n) * v) * (1 - u) +
        (read(k * 2 + 2, n) * (1 - v) + read(k * 2 + 3, n) * v) * u;
      return out.set(of(0), of(1), of(2));
    },

    /** One step of it. False while there is nothing of it to be seen. */
    run(
      delta: number,
      camera: PerspectiveCamera,
      size: { width: number; height: number },
      far: number,
      look: { x: number; y: number },
      strip: Hung,
      calm: boolean
    ): boolean {
      s.size = [size.width, size.height];
      s.open = MathUtils.clamp(
        s.open + (table.on ? delta / (calm ? 0.3 : LAYS) : -delta / (calm ? 0.3 : 1.15)),
        0,
        1
      );
      if (s.open <= 0 || !s.spread) {
        table.scroll = 0;
        table.over = -1;
        up.fill(0);
        return false;
      }
      s.since = Math.min(LAYS, s.since + delta * (calm ? 6 : 1.25));
      const k = 1 - Math.exp(-delta * 4);
      s.look.x += ((calm ? 0 : look.x) - s.look.x) * k;
      s.look.y += ((calm ? 0 : look.y) - s.look.y) * k;
      s.shape = s.shape.map((v, i) => v + (s.lit[i] - v) * (1 - Math.exp(-delta * 5))) as [
        number,
        number,
        number,
        number,
      ];
      // Pulled and let go it runs on, and past its ends it is drawn back.
      if (!table.held) {
        table.scroll += table.speed * delta;
        table.speed *= Math.exp(-delta * 3.2);
        const back = MathUtils.clamp(table.scroll, 0, table.most);
        if (back !== table.scroll) {
          table.scroll += (back - table.scroll) * (1 - Math.exp(-delta * 11));
          table.speed *= Math.exp(-delta * 14);
        }
      }

      const room = roomOf(size.width, size.height);
      const p = at.array as Float32Array;
      const q = page.array as Float32Array;
      const a = piece.array as Float32Array;
      const t = s.since / LAYS;
      const want = Math.max(
        Math.min(LOUPE, size.width * (size.width < size.height ? 0.7 : SHARE)),
        s.spread.pitch * 1.12
      );
      let highest = 0;
      for (let i = 0; i < SLOTS; i += 1) {
        const [f, n, g] = [from[i], now[i], to[i]];
        const e = ease(MathUtils.clamp((t - late[i] * LATE) / (1 - LATE), 0, 1));
        n.x = MathUtils.lerp(f.x, g.x, e);
        n.y = MathUtils.lerp(f.y, g.y, e);
        n.turn = MathUtils.lerp(f.turn, g.turn, e);
        n.pitch = MathUtils.lerp(f.pitch, g.pitch, e);
        n.alpha = MathUtils.lerp(f.alpha, g.alpha, g.alpha < f.alpha ? Math.min(1, t * 4) : e);
        const held = table.over === i && table.on;
        up[i] += (Number(held) - up[i]) * (1 - Math.exp(-delta * (held ? 13 : 17)));
        if (up[i] < 0.002 && !held) up[i] = 0;
        const lift = up[i];
        highest = Math.max(highest, lift);

        // Off the strip, each in its turn: the one in the gate first.
        const on = strip.place(clipOf[i]);
        const there = on !== null && on > -strip.before + 1.5 && on < strip.after - 0.5;
        const turn = there ? Math.min(1, Math.abs(on!) / 9) * 0.5 : 0.4 + late[i] * 0.3;
        const o = ease(MathUtils.clamp((s.open - turn * 0.55) / (1 - 0.55), 0, 1));
        const pitch = MathUtils.lerp(n.pitch, want, i < CLIPS.length ? lift : lift * 0.1);
        const tall = pitch / PITCH;
        // Under the loupe it is straight, and all of it on the page.
        const fx = MathUtils.clamp(n.x, room.x + pitch / 2, room.x + room.w - pitch / 2);
        const fy = MathUtils.clamp(
          n.y - table.scroll,
          room.y * 0.35 + tall / 2,
          size.height - tall / 2 - 8
        );
        const x = MathUtils.lerp(n.x, fx, lift);
        const y = MathUtils.lerp(n.y - table.scroll, fy, lift);
        const lean = n.turn * (1 - lift);
        const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
        const alpha = n.alpha * (there ? 1 : MathUtils.smoothstep(o, 0.1, 0.7));
        if (lift > 0 && lift >= highest)
          uniforms.uLoupe.value.set(...bent(x, y), pitch / 2, tall / 2);
        for (let j = 0; j < POINTS; j += 1) {
          const m = i * POINTS + j;
          const along = (j >> 1) / (ALONG - 1) - 0.5;
          const across = j % 2 ? PAST : -PAST;
          // A hair longer than it is, or there is light between two of one strip.
          const by = along * pitch * 1.006;
          const px = x + by * cos + across * tall * sin;
          const py = y + by * sin - across * tall * cos;
          before(camera, px, py, far, world);
          if (o < 1) {
            if (there) strip.spot(on! + along * 1.012, MathUtils.clamp(across, -0.5, 0.5), hung);
            else {
              // The rest comes from where the strip goes out of sight.
              const end = on !== null && on > 0 ? strip.after : -strip.before + 1;
              strip.spot(end + along * 0.6, across * 0.6, hung);
            }
            world.lerp(hung, 1 - o);
          }
          p[m * 3] = world.x;
          p[m * 3 + 1] = world.y;
          p[m * 3 + 2] = world.z;
          [q[m * 2], q[m * 2 + 1]] = bent(px, py);
          a[m * 4] = i < CLIPS.length ? i + (hasPrint(i) ? 0.5 : 0) : -2 - (i - CLIPS.length);
          a[m * 4 + 1] = alpha;
          a[m * 4 + 2] = 1 + 0.22 * lift;
          a[m * 4 + 3] = lift;
        }
      }
      at.needsUpdate = true;
      page.needsUpdate = true;
      piece.needsUpdate = true;

      // What is up lies on top of the rest.
      order.sort((x, y) => up[x] - up[y] || x - y);
      const list = index.array as Uint16Array;
      let n = 0;
      for (const i of order)
        for (let j = 0; j < ALONG - 1; j += 1) {
          const k0 = i * POINTS + j * 2;
          list.set([k0, k0 + 2, k0 + 1, k0 + 1, k0 + 2, k0 + 3], n);
          n += 6;
        }
      index.needsUpdate = true;
      uniforms.uUp.value = highest;
      uniforms.uSheen.value = 0.6 + s.look.x * 0.35;
      // While it flies there is nothing to cut it off at; before the words come there is.
      const shut = s.spread.long ? MathUtils.smoothstep(s.open, 0.3, 0.75) : 0;
      const spare = shut > 0 ? (1 - shut) * size.height : 9999;
      uniforms.uWindow.value.set(room.y - spare, room.y + room.h + spare);
      return true;
    },

    draw(gl: WebGLRenderer, camera: PerspectiveCamera) {
      const u = lamp.uniforms;
      u.uSize.value.set(...s.size);
      u.uPlate.value.set(...s.shape);
      u.uOn.value = MathUtils.smoothstep(s.open, 0, 0.55);
      u.uGlow.value = MathUtils.smoothstep(s.open, 0.45, 1);
      u.uUp.value = uniforms.uUp.value;
      const clear = gl.autoClear;
      gl.autoClear = false;
      gl.setRenderTarget(null);
      gl.render(under, flat);
      gl.render(scene, camera);
      gl.autoClear = clear;
    },

    compile(gl: WebGLRenderer, camera: PerspectiveCamera) {
      gl.compile(scene, camera);
      gl.compile(under, flat);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      sheet.dispose();
      lamp.dispose();
      words.dispose();
    },
  };
  return table;
}

import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  type IUniform,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Ambience } from '../engine/Ambience';
import { ADDITIVE } from '../engine/blending';
import {
  CURL,
  EASING,
  HASH,
  POINT_SIZE,
  RIPPLE_UNIFORMS,
  SIMPLEX3,
  SPRITE,
  TOUCH_UNIFORMS,
} from '../engine/glsl';
import {
  BIRD_LEGEND,
  color,
  guildColorArray,
  guildCss,
  guildIndex,
  PALETTE,
} from '../engine/palette';
import { speciesSelection } from '../engine/selection';
import type { Block, ChapterId, FrameContext, Readout } from '../engine/Scene';
import { atlas, points, VOICES } from '../data/atlas';
import { CAST, KINDS } from '../data/cast';
import { beastSize } from '../data/bestiary';
import { passages, type PassageSpecies } from '../data/passages';
import { CHATEAU, METRES_PER_UNIT } from '../data/place';
import { chart, type Corner, HOUSE, standing } from '../data/estate';
import { elevationAtLonLat } from '../data/terrain';
import { CHAPTERS } from '../ui/chapters';
import { ChapterBase, clamp, damp, type TouchUniforms } from './ChapterBase';
import { type Clock, hourAt } from './chorusLand';
import { Creature } from './creature';
import { Ground } from './estateGround';
import { Grove, plant } from './estateGrove';
import { CHATEAU_SCALE, Hamlet } from './estateHamlet';
import { aim, createEstateUniforms, type EstateUniforms, LIE, light } from './estateLight';
import { arrange, type Box, type Circle } from './estateLayout';
import { DIAL, Mark, Marks, radius, RADIUS } from './estateMarks';
import { relief, Tract } from './estateRelief';
import { createSky } from './estateSky';
import { Speaker } from './estateVoice';

/**
 * One day over the estate, seconds against the hour. It opens in the last of the
 * afternoon, when the rows throw shadows and the windows are about to be lit,
 * and gives the light hours of it most of the time there is.
 */
const CLOCK: Clock = [
  [0, 17.9],
  [16, 19.3],
  [30, 20.5],
  [37, 21.9],
  [44, 28.4],
  [54, 30.1],
  [70, 32.6],
  [80, 40.4],
  [84, 41.9],
];
const DAY = CLOCK[CLOCK.length - 1][0];
/** How much of it a hand drawn half across the panel brings round. */
const SECONDS_IN_A_DRAG = 30;

/** Where the visitor looks from. The lens is moved by a share of the frame, right and down. */
interface View {
  eye: [x: number, y: number, z: number];
  /** Degrees to the right, and degrees down. */
  turn: number;
  tip: number;
  fov: number;
  shift: [x: number, y: number];
}

/**
 * From over the village, looking south: the château at the foot of its hill, the
 * vines going up behind it, the woods in their fold and the crest with its
 * turbines. Three frames, three places to stand; from each of them all eight
 * cameras are in the picture, every one where it is.
 */
const VIEWS: Record<'wall' | 'tall' | 'phone', View> = {
  wall: { eye: [-5, 32, 104.5], turn: 0, tip: 16.2, fov: 45, shift: [0.02, 0] },
  tall: { eye: [3, 39, 108], turn: 0, tip: 18.5, fov: 54, shift: [0, -0.115] },
  phone: { eye: [3, 43, 104], turn: 0, tip: 22, fov: 54, shift: [0, -0.005] },
};
/** A phone on its side has its type on the left, as the wall has, and less height. */
const LYING: View = { eye: [1, 42, 105], turn: 0, tip: 21, fov: 50, shift: [0.11, -0.02] };

/** How near a pinch brings it. */
const CLOSEST = 2.6;

/**
 * The listening post.
 *
 * Touching a recorder does not just frame it: the visitor is set down at that
 * exact spot and the station's own record unfolds around them. One scene unit is
 * thirty metres, so the instrument below is roughly a hundred metres across: the
 * size of the clearing a recorder actually listens over, not a diagram floating
 * in space.
 */
const POST_ALTITUDE = 3.4;
const POST_RADIUS = 1.85;
/**
 * Lean, not horizon. Past about forty degrees the frame stops being the clearing
 * the recorder listens over and becomes the next village, and the instrument —
 * a hundred and fifty metres across — turns into a speck on a landscape.
 */
const POST_TILT_DEGREES = 38;
const POST_BEADS = 9;

/** Filaments a post shows. Beyond this the ring becomes a hedge. */
const POST_SPECIES_LIMIT = 34;

const POST_TAP_RADIUS = 0.075;

/** The lens everything but the whole estate is looked at through. */
const DIVE_FOV = 34;

/**
 * Left alone, the map goes and shows somebody: it comes down at a camera, has two
 * of its animals step forward and speak, and goes up again; and at every third
 * stop it is a recorder, and the birds it heard. In seconds: how long the map is
 * given first when somebody has just opened it, and when nobody is there; after
 * the last touch, on the map and down at a place; and between one stop and the
 * next.
 */
const PATIENCE = { opened: 13, alone: 6, map: 15, place: 32, between: 4.5 };
/** How loud: whoever is held, and whoever calls from among the others. */
const LEVEL = { held: 0.85, greeting: 0.5 };
/** How many of its company step forward at a stop. */
const SPEAKERS = { seen: 2, heard: 3 };

type Focus =
  | { kind: 'place'; index: number }
  | { kind: 'chateau' }
  | { kind: 'gate'; index: number }
  | null;

/**
 * The map as the way in.
 *
 * Every other chapter is reached from the list down the side, which is a menu
 * bolted to an artwork. These are the same chapters, each where it would happen:
 * the river's on the river, the day's at the water or the turbines, the meetings
 * at a crossroads, the passers-by on a track, the species in the woods, the Red
 * Book among the vines and the call over the gardens. There is more than one
 * such spot, and each takes whichever has room, the first for choice.
 */
// prettier-ignore
const GATES: { id: ChapterId; spots: Corner[] }[] = [
  {
    id: 'circadian',
    spots: [[1740, 1297], [1620, 2210], [2560, 2565], [2500, 2892], [2928, 2339]],
  },
  {
    id: 'species',
    spots: [[1750, 1750], [1850, 1700], [1650, 1750], [1480, 570], [1380, 490], [2150, 1600]],
  },
  {
    id: 'flux',
    spots: [[2880, 810], [2890, 640], [3010, 950], [3170, 430], [3330, 1070], [3680, 1370], [3330, 1700], [3205, 490], [1836, 665]],
  },
  {
    id: 'overlap',
    spots: [[2693, 2390], [2370, 2760], [1984, 830], [2280, 1290], [2420, 1385], [1620, 2165]],
  },
  {
    id: 'passages',
    spots: [[2050, 1243], [1900, 1290], [2190, 1860], [1645, 1387], [1410, 1472], [1500, 1780], [2130, 2200]],
  },
  {
    id: 'status',
    spots: [[1700, 1050], [1560, 1100], [1400, 1150], [1250, 1150], [1900, 1380], [2050, 1350], [1900, 2300]],
  },
  {
    id: 'call',
    spots: [[2100, 760], [2280, 850], [2350, 600], [2600, 900], [2400, 1250], [1700, 300], [2640, 400]],
  },
];

/** Seconds between touching a gate and the chapter behind it opening. */
const GATE_SECONDS = 0.95;

/** Somewhere an instrument stood. Every recorder shares its post with a camera. */
interface Place {
  camera: number;
  station: number | null;
  /** The animal it saw most, standing in its circle. */
  host: Creature;
}

/** One member of a trap's cast, on its mark. */
interface CastMember {
  species: PassageSpecies;
  /** Individuals seen by this camera — not records, and not the species' total. */
  here: number;
  creature: Creature;
  /** Seconds after the dive at which it begins to gather. */
  cue: number;
}

/** One species as it was heard at one station. */
interface PostSpecies {
  /** Index into atlas.species. */
  species: number;
  /** Detections of it at this station — not its total across the survey. */
  count: number;
  /** Circular mean of the hours it was heard at, here. */
  meanHour: number;
  /** Where its filament stands, for picking and for the marker. */
  position: Vector3;
}

interface Marker {
  focus: Focus;
  /** On the ground, at its real height. */
  position: Vector3;
  label: string;
  kind: number;
  /** How much of it may be seen where it is on the screen. */
  shown: number;
  /** From its spot to the middle of its circle, in the marks' unit: right, and up. */
  off: Vector2;
  /** Where `arrange` would have that. */
  rest: Vector2;
}

/** Where a camera is, and where it looks. */
interface Pose {
  eye: Vector3;
  look: Vector3;
  fov: number;
  shift: Vector2;
}

const pose = (): Pose => ({
  eye: new Vector3(),
  look: new Vector3(),
  fov: DIVE_FOV,
  shift: new Vector2(),
});

/**
 * Chapter I — Terroir.
 *
 * The estate as a painting, and everything on it where it is.
 *
 * It was an aerial photograph before, which was exact and looked like nothing
 * else in the piece; and from straight above, six of the eight cameras were off
 * the edge of it. What is here now is drawn from the same picture, field by
 * field and row by row, over the real lie of the land, and seen the way the
 * painters of panoramas saw a valley: from over the village, with the château in
 * front and the hill tipped up behind it, so that the whole of the survey is in
 * the frame and there is nothing that has to be looked for.
 *
 * Touch a circle with an animal in it and the visitor is set down there, among
 * whoever passed; touch one with a sign in it, and that chapter opens.
 */
export class TerroirScene extends ChapterBase {
  readonly id = 'terroir' as const;
  readonly look = { exposure: 1.0, bloom: 0.2, grain: 0.03, aberration: 0.4, vignette: 0.7 };

  private readonly uniforms: EstateUniforms & ReturnType<typeof createUniforms>;
  private readonly markers: Marker[] = [];
  private readonly marks: Marks;

  /** The spot the visitor has come down to, on the flat ground there. */
  private readonly centre = new Vector3();
  private readonly centreTarget = new Vector3();
  private altitude = POST_ALTITUDE;
  private altitudeTarget = POST_ALTITUDE;
  /** 0 over the estate, 1 down on the ground. */
  private down = 0;
  /** 0 over the estate, 1 before the château. */
  private visit = 0;
  /** What the visitor has moved the whole view by, and how near they have drawn it. */
  private readonly pan = new Vector2();
  private readonly panTarget = new Vector2();
  private zoom = 1;
  private zoomTarget = 1;
  private clock = 0;

  private readonly over = pose();
  private readonly other = pose();

  private focus: Focus = null;
  private readonly places: Place[] = [];
  private readonly frame = new Vector2(1280, 720);
  /** Pixels to the marks' unit. */
  private unit = 1;
  private layout: 'wall' | 'tall' | 'phone' = 'wall';
  /** Where the type is, and for what frame the circles were last arranged. */
  private type: Block[] = [];
  private settled = '';
  /** What an upright screen leaves for the picture, from the top, in shares of it. */
  private readonly gapTarget = new Vector2(0.15, 0.55);
  private readonly gap = new Vector2(0.15, 0.55);
  /** The animals on the stage: where the back row stands, and the tallest of it. */
  private readonly company = new Vector2();
  private readonly probeLens = new PerspectiveCamera();
  private readonly labels: NonNullable<Readout['labels']> = [];

  /** The gate being entered, and how long ago it was touched. */
  private leaving: ChapterId | null = null;
  private leavingFor = 0;

  /**
   * The camera-trap dive. The visitor comes down and looks across the ground at
   * the animals, because from overhead a deer is a brown lozenge.
   * Touching a place falls to the trap and calls up
   * everything it photographed: each species as itself, gathering out of the
   * post, each of its passings a spark on a 24-hour ring on the ground.
   */
  private trap: number | null = null;
  private trapSpecies: number | null = null;
  private trapElapsed = 0;
  private trapSparks: Points | null = null;
  private cast: CastMember[] = [];
  /** Casts on their way out, dissolving until there is nothing left of them. */
  private readonly departed: Creature[] = [];
  private stageStrength = 0;
  private stageAltitude = 4;
  private stageLook = 0.62;
  private stageTilt = 67;
  private navigate: ((id: ChapterId) => void) | null = null;
  private focusStrength = 0;
  private pinchPrevious = 0;

  /** The station whose post is open, or null while the map is the whole chapter. */
  private post: number | null = null;
  private postStrength = 0;
  private postOrbit = 0;
  private postOrbitTarget = 0;
  /** Index into postList[post] — the filament being held. */
  private postSpecies: number | null = null;
  private postSelectStrength = 0;

  /** Every species each station heard, as that station heard it. */
  private readonly postList: PostSpecies[][] = [];

  private readonly speaker = new Speaker();
  /** Whoever is calling at the moment. */
  private calling: Creature | null = null;
  /** Has the company that came last said anything yet. */
  private greeted = true;
  /** The bird on the filament that is held, and about how high the last one sat. */
  private singer: Creature | null = null;
  private perch = 1;

  /** Where the map goes by itself, one after the other, and where it is in that. */
  private readonly stops = itinerary();
  private stop = 0;
  /** Seconds until it does the next thing by itself; none are left until it has one. */
  private patience = Infinity;
  /** It came down here by itself, and how far it has got with showing the place. */
  private guided = false;
  private step = 0;

  private cachedReadout: Readout;
  private readoutKey = '';
  private readonly probe = new Vector3();
  private readonly spot = new Vector3();

  constructor() {
    super(DIVE_FOV);
    this.yields = false;

    this.interactionPlane.normal.set(0, 1, 0);
    this.interactionPlane.constant = 0;

    this.camera.near = 0.5;
    const own = createUniforms(this.touch);
    this.uniforms = Object.assign(createEstateUniforms(own), own);

    const tract = new Tract();
    const trees = plant(tract);
    const grove = new Grove(this.uniforms, tract, trees);
    const hamlet = new Hamlet(this.uniforms, tract);
    const ground = new Ground(this.uniforms, tract, trees, hamlet.blocks);
    this.scene.add(
      createSky(this.uniforms),
      hamlet.mesh,
      grove.vines,
      grove.trees,
      hamlet.mills,
      ground.mesh
    );

    this.buildMarkers();
    this.marks = new Marks(
      this.uniforms,
      this.markers.map((m, i) => ({
        kind: m.kind,
        sign: m.focus?.kind === 'gate' ? m.focus.index : 0,
        weight: (i * 0.37) % 1,
      }))
    );
    this.scene.add(this.marks.points);
    this.buildMotes();
    this.buildPostList();
    this.buildPostDial();
    this.buildPostFilaments();
    light(this.uniforms, CLOCK[0][1]);

    this.cachedReadout = this.overviewReadout();
  }

  // ------------------------------------------------------------------ build --

  /** One circle for every place, one for the château, one for each chapter. */
  private buildMarkers(): void {
    const add = (focus: Focus, x: number, z: number, label: string, kind: number): void => {
      this.markers.push({
        focus,
        position: new Vector3(x, relief(x, z), z),
        label,
        kind,
        shown: 1,
        off: new Vector2(0, 35),
        rest: new Vector2(0, 35),
      });
    };
    passages.cameras.forEach((camera, i) => {
      const c = standing(camera.lon, camera.lat);
      // The two surveys hung their instruments on the same posts, so a place is
      // one circle that opens both. Two rings on one spot was a target nobody
      // could hit twice.
      const station = recorderAt(i);
      const host = new Creature(mostSeen(i).scientific, {
        size: 1,
        touch: this.touch,
        density: 0.4,
        shadow: false,
        tint: PALETTE.ember,
      });
      host.cut(0, 1);
      host.formSeconds = 1.4;
      this.scene.add(host.object);
      this.places.push({ camera: i, station: station?.id ?? null, host });
      add({ kind: 'place', index: i }, c.x, c.z, camera.code, station ? Mark.Place : Mark.Camera);
    });
    add({ kind: 'chateau' }, chart.x(HOUSE.at[0]), chart.z(HOUSE.at[1]), CHATEAU.name, Mark.House);
    GATES.forEach(({ id, spots }, i) =>
      add(
        { kind: 'gate', index: i },
        chart.x(spots[0][0]),
        chart.z(spots[0][1]),
        CHAPTERS.find(c => c.id === id)?.name ?? id,
        Mark.Gate
      )
    );
  }

  resize(width: number, height: number): void {
    super.resize(width, height);
    this.frame.set(width, height);
    this.layout =
      width <= 620 || height <= 480 ? 'phone' : width / height < 8 / 9 ? 'tall' : 'wall';
    this.unit =
      this.layout === 'phone'
        ? 0.84
        : this.layout === 'tall'
          ? clamp(width / 720, 0.9, 2.6)
          : clamp(Math.min(height / 720, width / 1200), 0.8, 3);
    this.uniforms.uNarrow.value = width / height < 0.9 ? 1 : 0;
    this.settled = '';
  }

  /**
   * Hangs every circle where it and its name are clear of the others, of the
   * house and of the type. It is asked several times a second and does it again
   * only if something has changed: the frame, the language, the type.
   */
  keepClear(type: Block[], measure: (text: string, strong: boolean) => [number, number]): void {
    const { x: width, y: height } = this.frame;
    // What is over the picture on an upright screen, and what is under it.
    this.gapTarget.set(0, 1);
    for (const t of type)
      if (this.lying && t.x1 < width * 0.46) continue;
      else if (t.y1 < height * 0.45) this.gapTarget.x = Math.max(this.gapTarget.x, t.y1 / height);
      else this.gapTarget.y = Math.min(this.gapTarget.y, t.y0 / height);
    if (this.focus || this.down > 0.01 || this.visit > 0.01) return;
    this.type = type;
    const key = [width, height, ...type.flatMap(t => [t.x0, t.y0, t.x1, t.y1])]
      .map(v => Math.round(v / 4))
      .join();
    if (key === this.settled) return;
    const first = this.settled === '';
    this.settled = key;

    // As the picture is when nobody has moved it.
    const view = this.over;
    this.survey(null, view);
    const lens = this.probeLens;
    lens.fov = view.fov;
    lens.aspect = width / height;
    lens.position.copy(view.eye);
    lens.lookAt(view.look);
    lens.setViewOffset(width, height, -view.shift.x * width, -view.shift.y * height, width, height);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    const at = (x: number, y: number, z: number): [number, number] => {
      this.probe.set(x, y - this.uniforms.uDatum.value, z).project(lens);
      return [((this.probe.x + 1) / 2) * width, ((1 - this.probe.y) / 2) * height];
    };
    const spot = ([px, py]: Corner): [number, number] => {
      const x = chart.x(px);
      const z = chart.z(py);
      return at(x, relief(x, z), z);
    };

    const house = this.markers.find(m => m.kind === Mark.House);
    if (!house) return;
    const { x, y, z } = house.position;
    const s = CHATEAU_SCALE;
    const [left, foot] = at(x - 0.95 * s, y, z + 0.4 * s);
    const [right] = at(x + 1.6 * s, y, z + 0.4 * s);
    const [tower, top] = at(x - 0.62 * s, y + 1.9 * s, z);
    const [, eaves] = at(x, y + 0.95 * s, z);
    const [nameWide, nameHigh] = measure(house.label, true);
    const [over] = at(x + 0.72 * s, y + 0.95 * s, z);
    const block: Box[] = [
      { x0: left, y0: eaves, x1: right, y1: foot },
      {
        x0: tower - 0.25 * (right - left) * 0.4,
        y0: top,
        x1: tower + 0.25 * (right - left) * 0.4,
        y1: eaves,
      },
    ];
    // Its name is written beside the tower, over the roof: see `updateLabels`.
    const title: Box = {
      x0: over - nameWide / 2,
      y0: eaves - 28 * this.unit,
      x1: over + nameWide / 2,
      y1: eaves - 28 * this.unit + nameHigh,
    };

    const hung = this.markers.filter(m => m.kind !== Mark.House);
    const circles = hung.map((m): Circle => {
      const code = m.kind !== Mark.Gate;
      return {
        r: (radius(m.kind) + (code ? DIAL : 2)) * this.unit,
        name: code && this.layout === 'phone' ? [0, 0] : measure(m.label, !code),
        spots:
          m.focus?.kind === 'gate'
            ? GATES[m.focus.index].spots.map(spot)
            : [at(m.position.x, m.position.y, m.position.z)],
      };
    });
    arrange(circles, [width, height], [...type, title], block, 3 * this.unit).forEach(
      (place, i) => {
        const m = hung[i];
        m.rest.set(place.dx / this.unit, place.dy / this.unit);
        if (m.focus?.kind === 'gate') {
          const [px, py] = GATES[m.focus.index].spots[place.spot];
          const gx = chart.x(px);
          const gz = chart.z(py);
          m.position.set(gx, relief(gx, gz), gz);
        }
        if (first) m.off.copy(m.rest);
      }
    );
  }

  /** One mote per voice, rising from the recorder that logged it. */
  private buildMotes(): void {
    const count = points.voices;
    const position = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const phase = new Float32Array(count);
    const guild = new Float32Array(count);
    const weight = new Float32Array(count);
    const station = new Float32Array(count);

    const sites = atlas.stations.map(s => standing(s.lon, s.lat));

    for (let i = 0; i < count; i += 1) {
      const site = sites[points.station[i]];
      position[i * 3] = site.x;
      position[i * 3 + 1] = relief(site.x, site.z);
      position[i * 3 + 2] = site.z;
      seed[i] = (i * 0.6180339887) % 1;
      phase[i] = points.minute[i] / 1440;
      const species = atlas.species[points.species[i]];
      guild[i] = guildIndex(species.guild);
      weight[i] = clamp(Math.log2(species.count + 1) / 8, 0.25, 1);
      station[i] = points.station[i];
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));
    geometry.setAttribute('aPhase', new BufferAttribute(phase, 1));
    geometry.setAttribute('aGuild', new BufferAttribute(guild, 1));
    geometry.setAttribute('aWeight', new BufferAttribute(weight, 1));
    geometry.setAttribute('aStation', new BufferAttribute(station, 1));

    const motes = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: MOTE_VERTEX,
        fragmentShader: MOTE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    motes.frustumCulled = false;
    motes.renderOrder = 2;
    this.scene.add(motes);
  }

  // ------------------------------------------------------------------- post --

  /**
   * What each station heard, from its own detections.
   *
   * The atlas carries a species' total across the survey and the list of
   * stations that heard it, but not how many times each one did — and that is
   * exactly what a post is about. Two thousand six hundred rows is nothing to
   * walk once at boot, so it is counted here rather than baked, and the hours
   * are averaged on the circle: a bird heard at 23:00 and at 01:00 peaks at
   * midnight, not at noon.
   */
  private buildPostList(): void {
    const tally = atlas.stations.map(
      () => new Map<number, { n: number; sx: number; sy: number }>()
    );

    for (let i = 0; i < points.voices; i += 1) {
      const station = points.station[i];
      const species = points.species[i];
      let entry = tally[station].get(species);
      if (!entry) {
        entry = { n: 0, sx: 0, sy: 0 };
        tally[station].set(species, entry);
      }
      const angle = (points.minute[i] / 1440) * Math.PI * 2;
      entry.n += 1;
      entry.sx += Math.cos(angle);
      entry.sy += Math.sin(angle);
    }

    atlas.stations.forEach((station, s) => {
      const site = standing(station.lon, station.lat);
      const list = [...tally[s].entries()]
        .map(([species, e]) => ({
          species,
          count: e.n,
          meanHour: ((Math.atan2(e.sy, e.sx) / (Math.PI * 2)) * 24 + 24) % 24,
          position: new Vector3(),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, POST_SPECIES_LIMIT);

      const loudest = list[0]?.count ?? 1;
      list.forEach((entry, i) => {
        // Angle is when it was heard, so the dawn chorus gathers on one side of
        // the post and the owls on the other — the same clock as every other
        // chapter. Radius is rank, so the loudest stand nearest the recorder.
        const angle = Math.PI / 2 - (entry.meanHour / 24) * Math.PI * 2;
        const radius = POST_RADIUS * (0.46 + (i / Math.max(1, list.length - 1)) * 0.54);
        entry.position.set(
          site.x + Math.cos(angle) * radius,
          (Math.log(entry.count + 1) / Math.log(loudest + 1)) * POST_RADIUS * 1.03,
          site.z - Math.sin(angle) * radius
        );
      });

      this.postList.push(list);
    });
  }

  /**
   * The station's own twenty-four hours, engraved on the ground around it.
   *
   * Every post gets its own rhythm rather than the survey's: a third of what
   * ct48 heard is of the night, and a tenth of what the others did.
   */
  private buildPostDial(): void {
    const position: number[] = [];
    const station: number[] = [];
    const along: number[] = [];
    const share: number[] = [];
    const hour: number[] = [];

    atlas.stations.forEach((entry, s) => {
      const site = standing(entry.lon, entry.lat);
      const peak = Math.max(...entry.hourly, 1);

      for (let h = 0; h < 24; h += 1) {
        const length = POST_RADIUS * (0.12 + Math.pow(entry.hourly[h] / peak, 0.7) * 0.54);
        const a0 = Math.PI / 2 - ((h + 0.12) / 24) * Math.PI * 2;
        const a1 = Math.PI / 2 - ((h + 0.88) / 24) * Math.PI * 2;
        const inner = POST_RADIUS * 0.24;

        const corner = (angle: number, radius: number): [number, number] => [
          site.x + Math.cos(angle) * radius,
          site.z - Math.sin(angle) * radius,
        ];

        const [x0i, z0i] = corner(a0, inner);
        const [x1i, z1i] = corner(a1, inner);
        const [x0o, z0o] = corner(a0, inner + length);
        const [x1o, z1o] = corner(a1, inner + length);

        const quad: [number, number, number][] = [
          [x0i, z0i, 0],
          [x1i, z1i, 0],
          [x1o, z1o, 1],
          [x0i, z0i, 0],
          [x1o, z1o, 1],
          [x0o, z0o, 1],
        ];
        for (const [x, z, t] of quad) {
          position.push(x, 0.012, z);
          station.push(s);
          along.push(t);
          share.push(entry.hourly[h] / peak);
          hour.push(h);
        }
      }
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('aStation', new BufferAttribute(new Float32Array(station), 1));
    geometry.setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 1));
    geometry.setAttribute('aShare', new BufferAttribute(new Float32Array(share), 1));
    geometry.setAttribute('aHour', new BufferAttribute(new Float32Array(hour), 1));

    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: DIAL_VERTEX,
        fragmentShader: DIAL_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        ...ADDITIVE,
      })
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    this.scene.add(mesh);
  }

  /** One filament per species the station heard, standing where it was heard. */
  private buildPostFilaments(): void {
    const position: number[] = [];
    const station: number[] = [];
    const local: number[] = [];
    const guild: number[] = [];
    const up: number[] = [];
    const weight: number[] = [];

    this.postList.forEach((list, s) => {
      const loudest = list[0]?.count ?? 1;
      list.forEach((entry, i) => {
        const species = atlas.species[entry.species];
        const beads = Math.max(3, Math.round((entry.count / loudest) * POST_BEADS) + 2);
        for (let b = 0; b < beads; b += 1) {
          const t = b / (beads - 1);
          position.push(entry.position.x, 0.02 + t * entry.position.y, entry.position.z);
          station.push(s);
          local.push(i);
          guild.push(guildIndex(species.guild));
          up.push(t);
          weight.push(entry.count / loudest);
        }
      });
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('aStation', new BufferAttribute(new Float32Array(station), 1));
    geometry.setAttribute('aLocal', new BufferAttribute(new Float32Array(local), 1));
    geometry.setAttribute('aGuild', new BufferAttribute(new Float32Array(guild), 1));
    geometry.setAttribute('aUp', new BufferAttribute(new Float32Array(up), 1));
    geometry.setAttribute('aWeight', new BufferAttribute(new Float32Array(weight), 1));

    const cloud = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: FILAMENT_VERTEX,
        fragmentShader: FILAMENT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    cloud.frustumCulled = false;
    cloud.renderOrder = 5;
    this.scene.add(cloud);
  }

  setAmbience(ambience: Ambience): void {
    this.speaker.ambience = ambience;
  }

  /** Opens a chapter, when one of its circles is touched. */
  setNavigator(go: (id: ChapterId) => void): void {
    this.navigate = go;
  }

  /** Which of the place's two instruments is speaking. */
  setMode(id: string): void {
    const place = this.focus?.kind === 'place' ? this.places[this.focus.index] : null;
    if (!place || place.station === null) return;
    this.guided = false;
    this.patience = PATIENCE.place;
    if (id === 'heard' && this.trap !== null) {
      this.dismissCast();
      this.enterPost(place.station);
    } else if (id === 'seen' && this.post !== null) {
      this.holdVoice(null);
      this.post = null;
      this.enterTrap(place.camera);
    }
  }

  private instruments(active: 'seen' | 'heard'): Readout['modes'] {
    const place = this.focus?.kind === 'place' ? this.places[this.focus.index] : null;
    if (!place || place.station === null) return undefined;
    return [
      { id: 'seen', label: 'Vus', active: active === 'seen' },
      { id: 'heard', label: 'Entendus', active: active === 'heard' },
    ];
  }

  /** Sets the visitor down at a place, on ground made level for them. */
  private land(x: number, z: number, altitude: number): void {
    this.centreTarget.set(x, 0, z);
    this.altitudeTarget = altitude;
    this.postOrbitTarget = 0;
    if (this.down > 0.05) return;
    this.centre.copy(this.centreTarget);
    this.altitude = altitude;
    this.postOrbit = 0;
    this.uniforms.uStageAt.value.set(x, 0, z);
    this.uniforms.uDatum.value = relief(x, z);
  }

  private enterTrap(index: number): void {
    const camera = passages.cameras[index];
    const site = standing(camera.lon, camera.lat);
    this.trap = index;
    this.trapSpecies = null;
    this.trapElapsed = 0;
    this.greeted = false;
    this.raiseCast(index, site.x, site.z);
    this.land(site.x, site.z, this.stageAltitude);
  }

  private leaveTrap(): void {
    this.dismissCast();
    this.focus = null;
  }

  /** Lets the animals go back to the dust they gathered from. */
  private dismissCast(): void {
    this.hush();
    for (const { creature } of this.cast) {
      creature.form = 0;
      creature.formSeconds = 1.6;
      this.departed.push(creature);
    }
    this.cast = [];
    this.trap = null;
    this.trapSpecies = null;
    if (this.trapSparks) {
      this.trapSparks.removeFromParent();
      this.trapSparks.geometry.dispose();
      (this.trapSparks.material as ShaderMaterial).dispose();
      this.trapSparks = null;
    }
  }

  /** Everything this trap saw, called up around it. Built fresh on each dive. */
  private raiseCast(index: number, cx: number, cz: number): void {
    // Who, and how many *here* — counted in animals from the per-event record,
    // because a species' total is not this camera's total and one record can
    // hold a whole sounder of boar.
    const here = new Map<number, number>();
    const { events } = passages;
    for (let e = 0; e < events.species.length; e += 1) {
      if (events.camera[e] !== index) continue;
      here.set(events.species[e], (here.get(events.species[e]) ?? 0) + events.count[e]);
    }
    const seen = [...here].map(([i, count]) => ({ species: passages.species[i], count }));

    // A group portrait: the tall ones behind, the small ones in front, the
    // commonest nearest the middle of its row.
    const narrow = this.frame.x / this.frame.y < 0.9;
    const crowded = seen.length > 6;
    const rows = Math.ceil(seen.length / (narrow && !crowded ? 2 : 3));
    const bulk = (n: string): number => Math.max(beastSize(n).height, beastSize(n).length * 0.78);
    seen.sort((a, b) => bulk(b.species.scientific) - bulk(a.species.scientific));

    const crowd = seen.length <= 4 ? 1.22 : 1.06;
    const halfWidth = narrow ? (crowded ? 2.75 : 1.85) : seen.length <= 4 ? 2.5 : 3.3;
    // And where there are three rows, room between them for the names.
    const aisle = (narrow ? 2.3 : 2.35) + (rows > 2 ? (narrow ? 0.55 : 0.4) : 0);
    // The more rows, the higher the seat: from the stalls the back one is hidden.
    this.stageTilt = rows <= 2 && !narrow ? 67 : Math.max(50, 66 - rows * 3.2);
    const post = new Vector3(cx, 0.4, cz);
    let next = 0;
    this.cast = [];
    for (let row = 0; row < rows; row += 1) {
      const size = Math.ceil((seen.length - next) / (rows - row));
      const line = seen.slice(next, next + size).sort((a, b) => b.count - a.count);
      next += size;
      line.forEach((entry, i) => {
        // Commonest at the centre, then alternately outward.
        const slot = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) + (size % 2 === 0 ? 0.5 : 0);
        const gap = Math.min(2.2, (halfWidth * 2) / size);
        const depth = 0.2 + (row - (rows - 1) / 2) * aisle;
        // Sizes keep their order and lose their distance: a horse is fifteen
        // times a robin, and at true scale one of them is not on the screen.
        const grand = 1.28 * Math.pow(bulk(entry.species.scientific) / 0.6, 0.34) * crowd;
        const creature = new Creature(entry.species.scientific, {
          size: grand,
          touch: this.touch,
          tint: entry.species.kind === 'bird' ? PALETTE.gold : PALETTE.ember,
        });
        creature.object.position.set(cx + slot * gap, 0, cz + depth + (i % 2) * 0.18);
        creature.setSources([post]);
        creature.cut(0, 1);
        creature.form = 0;
        creature.formSeconds = 1.9;
        this.scene.add(creature.object);
        this.cast.push({ species: entry.species, here: entry.count, creature, cue: 0 });
      });
    }
    this.company.set(Infinity, 0);
    for (const { creature } of this.cast) {
      const z = creature.object.position.z;
      if (z < this.company.x - 0.5) this.company.set(z, creature.height);
      else if (z < this.company.x + 0.5) this.company.y = Math.max(this.company.y, creature.height);
    }
    // Most-seen first onto the stage.
    [...this.cast]
      .sort((a, b) => b.here - a.here)
      .forEach((member, i) => {
        member.cue = 0.55 + i * 0.22;
      });

    // Far enough back that the whole company fits between the type and the menu.
    const up = Math.tan(MathUtils.degToRad(DIVE_FOV) / 2);
    const across = up * (this.frame.x / this.frame.y);
    const lean = Math.cos(MathUtils.degToRad(this.stageTilt));
    const range = Math.max(
      (halfWidth + (narrow && crowded ? 0.95 : 0.75)) / (across * (narrow ? 0.92 : 0.58)),
      ((rows - 1) * aisle * lean + 1.9) / (2 * up * (narrow ? 0.54 : 0.62))
    );
    this.stageAltitude = clamp(range, 7, 27) * lean;

    // -- the passings, on the day's own dial ---------------------------------
    const where: number[] = [];
    const night: number[] = [];
    const seed: number[] = [];
    for (let e = 0; e < events.species.length; e += 1) {
      if (events.camera[e] !== index) continue;
      for (let c = 0; c < events.count[e]; c += 1) {
        const minute = events.minute[e];
        const angle = Math.PI * 0.5 - (minute / 1440) * Math.PI * 2;
        const r = (narrow ? 2.0 : 3.3) + hash(e * 3.7 + c) * 0.4;
        where.push(cx + Math.cos(angle) * r, 0.05, cz - Math.sin(angle) * r);
        // Night is 21:00–05:00, the atlas' own convention.
        night.push(minute >= 1260 || minute < 300 ? 1 : 0);
        seed.push(hash(e * 1.91 + c * 7.3));
      }
    }
    const dial = new BufferGeometry();
    dial.setAttribute('position', new BufferAttribute(Float32Array.from(where), 3));
    dial.setAttribute('aNight', new BufferAttribute(Float32Array.from(night), 1));
    dial.setAttribute('aSeed', new BufferAttribute(Float32Array.from(seed), 1));
    this.trapSparks = new Points(
      dial,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: TRAP_SPARK_VERTEX,
        fragmentShader: TRAP_SPARK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    this.trapSparks.frustumCulled = false;
    this.trapSparks.renderOrder = 3;
    this.scene.add(this.trapSparks);
  }

  // ---------------------------------------------------------------- voices --

  private call(creature: Creature, level: number): number {
    this.hush();
    const seconds = this.speaker.say(creature.scientific, level);
    if (seconds > 0) this.calling = creature;
    return seconds;
  }

  private hush(): void {
    this.speaker.stop();
    if (this.calling) this.calling.voice = 0;
    this.calling = null;
  }

  /** Brings one of the company forward, and it speaks; or lets it go back. */
  private hold(member: number | null): number {
    this.greeted = true;
    this.trapSpecies = member;
    if (member !== null) return this.call(this.cast[member].creature, LEVEL.held);
    this.hush();
    return 0;
  }

  /** Takes hold of a filament: the bird it is the voice of sits on top of it, and sings. */
  private holdVoice(local: number | null): number {
    this.hush();
    if (this.singer) {
      this.singer.form = 0;
      this.singer.formSeconds = 0.9;
      this.departed.push(this.singer);
      this.singer = null;
    }
    this.postSpecies = local;
    if (local === null || this.post === null) return 0;
    const entry = this.postList[this.post][local];
    const { scientific } = CAST[entry.species];
    if (!scientific) return 0;
    const bird = new Creature(scientific, {
      size: 0.56,
      touch: this.touch,
      tint: guildCss(atlas.species[entry.species].guild),
      shadow: false,
    });
    const { x, y, z } = entry.position;
    bird.object.position.set(x, y + 0.14, z);
    bird.setSources([0.15, 0.45, 0.8].map(t => new Vector3(x, y * t, z)));
    bird.cut(0, 1);
    bird.form = 1;
    bird.formSeconds = 1.1;
    this.scene.add(bird.object);
    this.singer = bird;
    return this.call(bird, LEVEL.held);
  }

  // --------------------------------------------------------- left to itself --

  /** What it does when nobody does anything. */
  private stroll(ctx: FrameContext): void {
    const up = this.trap === null && this.post === null && !this.focus;
    // A short tap is over before the frame that hears of it, however slow that is.
    const touched = ctx.pointer.activeCount > 0 || ctx.pointer.idleTime <= ctx.delta + 0.05;
    if (touched || this.leaving) {
      this.guided = false;
      this.patience = up ? PATIENCE.map : PATIENCE.place;
      return;
    }
    if (this.patience === Infinity)
      this.patience = ctx.idle > 0.5 ? PATIENCE.alone : PATIENCE.opened;
    this.patience -= ctx.delta;
    if (this.patience > 0) return;

    if (up) {
      if (this.down > 0.03 || this.visit > 0.03) return;
      const { place, heard } = this.stops[this.stop];
      this.stop = (this.stop + 1) % this.stops.length;
      this.focus = this.markers[place].focus;
      this.guided = true;
      this.step = 0;
      const { camera, station } = this.places[place];
      if (heard && station !== null) this.enterPost(station);
      else this.enterTrap(camera);
      this.patience = heard ? 3 : 5.4;
      return;
    }

    const who = this.guided ? this.speakers() : [];
    const turn = this.step >> 1;
    if (turn >= who.length) {
      this.goUp();
      this.patience = PATIENCE.between;
      return;
    }
    if (this.step % 2 === 0) {
      const seconds = this.post !== null ? this.holdVoice(who[turn]) : this.hold(who[turn]);
      this.patience = clamp(seconds + 1.2, 3.4, 6.5);
    } else {
      if (this.post !== null) this.holdVoice(null);
      else this.hold(null);
      this.patience = turn + 1 < who.length ? 0.7 : 1.6;
    }
    this.step += 1;
  }

  /** Who steps forward at this stop, the most met first. */
  private speakers(): number[] {
    if (this.post !== null)
      return this.postList[this.post].slice(0, SPEAKERS.heard).map((_, i) => i);
    return this.cast
      .map((_, i) => i)
      .sort((a, b) => this.cast[b].here - this.cast[a].here)
      .slice(0, SPEAKERS.seen);
  }

  /** Back to the map, from wherever it is. */
  private goUp(): void {
    if (this.trap !== null) this.leaveTrap();
    else if (this.post !== null) this.leavePost();
    this.focus = null;
  }

  private pickCast(ndcX: number, ndcY: number): number | null {
    let best: number | null = null;
    let bestDistance = 1;
    this.cast.forEach(({ creature }, i) => {
      const distance = creature.hit(ndcX, ndcY, this.camera);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    });
    return best;
  }

  private enterPost(index: number): void {
    const station = atlas.stations[index];
    const site = standing(station.lon, station.lat);
    this.holdVoice(null);
    this.post = index;
    this.land(site.x, site.z, POST_ALTITUDE);
  }

  /** Back up over the estate. */
  private leavePost(): void {
    this.holdVoice(null);
    this.post = null;
    this.focus = null;
  }

  private pickFilament(ndcX: number, ndcY: number): number | null {
    if (this.post === null) return null;
    const list = this.postList[this.post];
    let best: number | null = null;
    let bestDistance = POST_TAP_RADIUS;

    for (let i = 0; i < list.length; i += 1) {
      // The whole filament is the target, not just its tip.
      this.probe.copy(list[i].position).project(this.camera);
      if (this.probe.z > 1) continue;
      const topX = this.probe.x;
      const topY = this.probe.y;
      this.probe.set(list[i].position.x, 0.02, list[i].position.z).project(this.camera);
      const dx = topX - this.probe.x;
      const dy = topY - this.probe.y;
      const lengthSq = dx * dx + dy * dy;
      const t =
        lengthSq < 1e-9
          ? 0
          : clamp(((ndcX - this.probe.x) * dx + (ndcY - this.probe.y) * dy) / lengthSq, 0, 1);
      const distance = Math.hypot(this.probe.x + dx * t - ndcX, this.probe.y + dy * t - ndcY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  }

  // ----------------------------------------------------------------- update --

  enter(): void {
    super.enter();
    this.uniforms.uReveal.value = 0;
    this.focus = null;
    this.focusStrength = 0;
    this.pinchPrevious = 0;
    this.holdVoice(null);
    this.post = null;
    this.postStrength = 0;
    this.postSelectStrength = 0;
    this.guided = false;
    this.patience = Infinity;
    this.postOrbit = 0;
    this.postOrbitTarget = 0;
    this.dismissCast();
    this.stageStrength = 0;
    this.down = 0;
    this.visit = 0;
    this.leaving = null;
    this.clock = 0;
    this.pan.set(0, 0);
    this.panTarget.set(0, 0);
    // It opens close to the house and draws back until the whole of it is there.
    this.zoom = 1.5;
    this.zoomTarget = 1;
    for (const { host } of this.places) host.cut(0, 1);
    const house = this.markers.find(m => m.kind === Mark.House);
    if (house) this.uniforms.uHouseAt.value.copy(house.position).x += 1.2;
  }

  exit(): void {
    super.exit();
    this.hush();
    this.speaker.ambience?.follow(null);
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    this.uniforms.uTime.value = ctx.time;
    this.uniforms.uReveal.value = damp(this.uniforms.uReveal.value, 1, 1.0, ctx.delta);

    for (const tap of ctx.pointer.consumeTaps()) {
      if (this.leaving) continue;
      if (this.trap !== null) {
        // Among the animals, an animal is itself and anything else is the way
        // back up to the map.
        const hit = this.pickCast(tap.ndc.x, tap.ndc.y);
        if (hit !== null) {
          this.hold(this.trapSpecies === hit ? null : hit);
          speciesSelection.set(this.trapSpecies === null ? null : this.cast[hit].species.fr);
        } else if (this.trapSpecies !== null) {
          this.hold(null);
          speciesSelection.clear();
        } else {
          speciesSelection.clear();
          this.leaveTrap();
        }
        continue;
      }
      if (this.post !== null) {
        // Inside a post: a filament is a species, and the ground outside the
        // instrument is the way back up to the map.
        const filament = this.pickFilament(tap.ndc.x, tap.ndc.y);
        if (filament !== null) {
          this.holdVoice(this.postSpecies === filament ? null : filament);
          const entry = this.postList[this.post][filament];
          speciesSelection.set(
            this.postSpecies === null ? null : atlas.species[entry.species].name
          );
        } else {
          // Anything that is not a filament is the way out. Holding a species
          // and letting it go is the same filament twice, so this rule costs
          // nothing and it is the only one a visitor finds without being told —
          // which matters on a phone, where the sentence that explains it is
          // folded away behind the title.
          speciesSelection.clear();
          this.leavePost();
        }
        continue;
      }
      // At the house, and anywhere on the way up, a touch only goes back.
      if (this.focus) {
        this.focus = null;
        continue;
      }
      if (this.down > 0.25) continue;

      this.focus = this.pick(tap.ndc.x, tap.ndc.y);
      if (this.focus?.kind === 'place') {
        // A place is not a pin on a map: touching one comes down to it and
        // calls up what was there.
        this.enterTrap(this.places[this.focus.index].camera);
      } else if (this.focus?.kind === 'gate') {
        // Straight through. One touch opens a chapter, and the fall toward the
        // circle is the door.
        this.leaving = GATES[this.focus.index].id;
        this.leavingFor = 0;
      }
    }

    if (this.leaving) {
      this.leavingFor += ctx.delta;
      if (this.leavingFor > GATE_SECONDS) {
        const id = this.leaving;
        this.leaving = null;
        this.focus = null;
        this.navigate?.(id);
      }
    } else {
      this.handleNavigation(ctx);
    }
    this.stroll(ctx);
    this.updateCast(ctx);

    // The day goes by over the estate, and waits for whoever has come down.
    this.clock = (this.clock + ctx.delta * (1 - this.down)) % DAY;
    const hour = hourAt(CLOCK, this.clock) % 24;
    light(this.uniforms, hour);
    this.uniforms.uHour.value = hour;
    // Down among the animals it is night, whatever it was over the estate.
    this.speaker.ambience?.follow(this.trap !== null ? 23 : hour);

    this.focusStrength = damp(this.focusStrength, this.focus ? 1 : 0, 3.2, ctx.delta);
    if (this.focus)
      this.uniforms.uPicked.value = this.markers.findIndex(m => sameFocus(m.focus, this.focus));
    this.uniforms.uFocusStrength.value = this.focusStrength;

    this.updateCamera(ctx);
    this.groundTouches();
    this.updateMarks(ctx);
    this.updateLabels();
    this.refreshReadout();
  }

  /** Cues, light and the turn of every head on the stage. */
  private updateCast(ctx: FrameContext): void {
    if (this.trap !== null) {
      this.trapElapsed += ctx.delta;
      this.uniforms.uTrapTime.value = this.trapElapsed;
      const site = this.uniforms.uStageAt.value;
      if (this.trapSpecies === null) {
        this.centreTarget.set(site.x, 0, site.z);
      } else {
        const held = this.cast[this.trapSpecies].creature.object.position;
        this.centreTarget.set(held.x, 0, held.z + 0.2);
      }
    }
    const front =
      this.trapSpecies === null
        ? null
        : this.cast[this.trapSpecies].creature.object.position.z + 0.5;
    this.cast.forEach((member, i) => {
      const { creature } = member;
      const held = this.trapSpecies === i;
      // Holding one lets the others fall back to bronze behind it, and whoever
      // was standing in front of it goes back to the post until it is let go.
      const inTheWay = front !== null && !held && creature.object.position.z > front;
      creature.form = this.trapElapsed > member.cue && !inTheWay ? 1 : 0;
      creature.wake = this.trapSpecies === null || held ? 1 : 0;
      creature.wakeSeconds = held ? 1.6 : 1.1;
      creature.light = this.trapSpecies === null || held ? 1 : 0.55;
      if (!held) creature.face(this.camera, ctx.time, ctx.delta);
      creature.update(ctx.time, ctx.delta);
    });
    if (this.trap !== null && !this.greeted && this.trapElapsed > 3.4) {
      // The one that came most often says that they are here.
      this.greeted = true;
      const first = this.speakers()[0];
      if (!this.guided && first !== undefined) this.call(this.cast[first].creature, LEVEL.greeting);
    }
    if (this.singer) {
      this.singer.face(this.camera, ctx.time, ctx.delta, 0.3);
      this.singer.update(ctx.time, ctx.delta);
    }
    if (this.calling) this.calling.voice = this.speaker.level;
    for (let i = this.departed.length - 1; i >= 0; i -= 1) {
      this.departed[i].update(ctx.time, ctx.delta);
      if (this.departed[i].formed > 0) continue;
      this.departed[i].dispose();
      this.departed.splice(i, 1);
    }
  }

  /**
   * One finger moves the view and two draw it nearer. Everything is in the
   * picture as it opens, so neither has far to go, and a view that is left alone
   * goes back to it.
   */
  private handleNavigation(ctx: FrameContext): void {
    const active = [...ctx.pointer.touches.values()].filter(t => t.down);
    let pinch = 1;
    if (active.length >= 2) {
      const separation = active[0].ndc.distanceTo(active[1].ndc);
      if (this.pinchPrevious > 0.001 && separation > 0.001) pinch = separation / this.pinchPrevious;
      this.pinchPrevious = separation;
    } else {
      this.pinchPrevious = 0;
      // Wheel is the laptop stand-in for a pinch; the panel never sends one.
      const wheel = ctx.pointer.consumeWheel();
      if (wheel !== 0) pinch = Math.pow(0.84, -wheel);
    }
    const drag = ctx.pointer.dragWithInertia;

    // Set down somewhere, there is nowhere to slide to. A drag walks around
    // whatever stands there instead, and a pinch changes how close to it.
    if (this.post !== null || this.trap !== null) {
      const base = this.post !== null ? POST_ALTITUDE : this.stageAltitude;
      this.altitudeTarget = clamp(
        this.altitudeTarget / pinch,
        base * 0.55,
        base * (this.post !== null ? 2.4 : 1.25)
      );
      if (active.length < 2 && Math.abs(drag.x) > 1e-6) this.postOrbitTarget -= drag.x * 3.2;
      // Left alone, a post turns slowly on its own.
      this.postOrbitTarget += ctx.delta * ctx.idle * 0.06;
      return;
    }

    // At the house there is nowhere to go either, so a hand there moves the sun.
    if (this.focus?.kind === 'chateau') {
      if (active.length < 2) this.clock = (this.clock + drag.x * SECONDS_IN_A_DRAG + DAY) % DAY;
      return;
    }

    this.zoomTarget = clamp(this.zoomTarget * pinch, 1, CLOSEST);
    if (active.length < 2 && drag.lengthSq() > 1e-9) {
      this.panTarget.x -= (drag.x * 40) / this.zoom;
      this.panTarget.y += (drag.y * 40) / this.zoom;
    }
    if (ctx.idle > 0.2) {
      this.zoomTarget = damp(this.zoomTarget, 1, 0.5, ctx.delta);
      this.panTarget.multiplyScalar(Math.exp(-0.5 * ctx.delta));
    }
    const room = 1 - 1 / this.zoomTarget;
    this.panTarget.set(
      clamp(this.panTarget.x, -9 - 52 * room, 9 + 52 * room),
      clamp(this.panTarget.y, -5 - 62 * room, 3 + 34 * room)
    );
  }

  /** A phone held on its side: as short as a phone, and as wide as a wall. */
  private get lying(): boolean {
    return this.layout === 'phone' && this.frame.x > this.frame.y;
  }

  /** The view of the whole estate, moved by as much as the visitor has moved it. */
  private survey(ctx: FrameContext | null, out: Pose): void {
    const view = this.lying ? LYING : VIEWS[this.layout];
    const turn = MathUtils.degToRad(view.turn);
    const tip = MathUtils.degToRad(view.tip);
    out.look.set(Math.sin(turn) * Math.cos(tip), -Math.sin(tip), -Math.cos(turn) * Math.cos(tip));
    out.eye.fromArray(view.eye);
    // The middle of the picture, on the ground: what a pinch comes toward.
    const reach = (view.eye[1] - 12) / Math.sin(tip);
    this.probe.copy(out.eye).addScaledVector(out.look, reach);
    const zoom = ctx ? this.zoom : 1;
    if (ctx) {
      this.probe.x += this.pan.x * (1 - 1 / zoom);
      this.probe.z += this.pan.y * (1 - 1 / zoom);
      out.eye.lerp(this.probe, 1 - 1 / zoom);
      out.eye.x += this.pan.x / zoom;
      out.eye.z += this.pan.y / zoom;
    }
    out.look.multiplyScalar(reach / zoom).add(out.eye);
    if (ctx) {
      // Never quite still, and it leans a little toward a hand; but it turns
      // about the land rather than going past it.
      const sway = Math.sin(ctx.time * 0.11) * 0.8 + ctx.pointer.centroid.x * 1.3;
      out.eye.x += sway;
      out.look.x += sway * 0.2;
      out.eye.y += Math.sin(ctx.time * 0.083 + 1) * 0.4 + ctx.pointer.centroid.y * 0.5;
    }
    out.eye.y = Math.max(out.eye.y, relief(out.eye.x, out.eye.z) + 5);
    out.eye.y -= this.uniforms.uDatum.value;
    out.look.y -= this.uniforms.uDatum.value;
    out.fov = view.fov;
    out.shift.fromArray(view.shift);
  }

  /** In front of the house, near enough to count its windows. */
  private doorstep(ctx: FrameContext, out: Pose): void {
    const x = chart.x(HOUSE.at[0]);
    const z = chart.z(HOUSE.at[1]);
    const y = relief(x, z) - this.uniforms.uDatum.value;
    const back = this.layout === 'wall' ? 24 : 37;
    const swing = Math.sin(ctx.time * 0.09) * 0.09 + ctx.pointer.centroid.x * 0.12 - 0.2;
    out.eye.set(x + 1 + Math.sin(swing) * back, y + back * 0.24, z + Math.cos(swing) * back);
    out.look.set(x + 1, y + 2.9, z);
    out.fov = DIVE_FOV;
    out.shift.set(this.layout === 'wall' ? 0.025 : 0, this.layout === 'wall' ? 0.02 : -0.14);
  }

  /** On the ground at a place: its animals, or its instrument. */
  private stage(ctx: FrameContext, out: Pose): void {
    const eased = smooth(this.postStrength);
    const staged = smooth(this.stageStrength);
    const share = staged / Math.max(1e-3, eased + staged);
    // A bird is not looked at from above: with one on a filament the eye comes
    // down to it.
    const level = smooth(this.postSelectStrength) * (1 - share);
    const tilt = MathUtils.degToRad(
      MathUtils.lerp(MathUtils.lerp(POST_TILT_DEGREES, 66, level), this.stageTilt, share)
    );
    const back = this.altitude * Math.tan(tilt);
    const swing = this.postOrbit;
    const drift = this.altitude * 0.012;
    out.eye.set(
      this.centre.x +
        Math.sin(swing) * back +
        Math.sin(ctx.time * 0.045) * drift +
        ctx.pointer.centroid.x * this.altitude * 0.02,
      this.altitude,
      this.centre.z +
        Math.cos(swing) * back +
        Math.cos(ctx.time * 0.037) * drift -
        ctx.pointer.centroid.y * this.altitude * 0.02
    );
    // The wall has its type on the left, so the company stands a little right
    // of centre; a phone has it below, so there it stands a little high.
    const narrow = ctx.aspect < 0.9;
    const across = Math.tan(MathUtils.degToRad(DIVE_FOV) / 2) * (this.altitude / Math.cos(tilt));
    const aside = (narrow ? 0 : -0.07 * ctx.aspect) * across * share;
    out.look.set(
      this.centre.x + Math.cos(swing) * aside,
      // Looking a little above the ground inside a post, so the filaments stand
      // in the frame rather than pointing out of the top of it.
      MathUtils.lerp(narrow ? -0.7 : 0.7, this.perch - (narrow ? 0.55 : 0), level) * (1 - share) +
        (this.stageLook - (narrow ? 0 : 0.03 * across)) * share,
      this.centre.z - Math.sin(swing) * aside
    );
    out.fov = DIVE_FOV;
    // A phone on its side has the type in the left half of it, top to bottom.
    out.shift.set(this.lying ? 0.12 * share : 0, 0);
    if (!(narrow || this.lying) || this.cast.length === 0) return;

    // On a phone and on a tall panel the company has what the type leaves it and
    // no more: it is seen from as far back as that takes, and set in the middle.
    const held = this.trapSpecies === null ? null : this.cast[this.trapSpecies].creature;
    const at = held?.object.position;
    const lens = this.probeLens;
    lens.fov = out.fov;
    lens.aspect = ctx.aspect;
    lens.clearViewOffset();
    lens.up.set(0, 1, 0);
    const down = (x: number, y: number, z: number): number =>
      (1 - this.probe.set(x, y, z).project(lens).y) / 2;
    const room = this.gap.y - this.gap.x - 0.02;
    let top = 0;
    let foot = 1;
    for (let pass = 0; pass < 2; pass += 1) {
      lens.position.copy(out.eye);
      lens.lookAt(out.look);
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld();
      const site = this.uniforms.uStageAt.value;
      top =
        at && held ? down(at.x, held.height, at.z) : down(site.x, this.company.y, this.company.x);
      foot = 0;
      if (at) foot = down(at.x, 0, at.z + 0.3);
      else
        for (const { creature } of this.cast) {
          const { x, z } = creature.object.position;
          foot = Math.max(foot, down(x, 0, z + 0.15));
        }
      foot += (42 * this.unit) / this.frame.y;
      const pull = MathUtils.lerp(1, Math.max(1, (foot - top) / room), share);
      if (pass === 0) out.eye.sub(out.look).multiplyScalar(pull).add(out.look);
    }
    out.shift.y = ((this.gap.x + this.gap.y) / 2 - (top + foot) / 2) * share;
  }

  private updateCamera(ctx: FrameContext): void {
    // Holding one animal steps the camera in on it without touching the
    // distance the visitor may have set by hand.
    const held = this.trapSpecies === null ? null : this.cast[this.trapSpecies].creature;
    const landed = this.post !== null || this.trap !== null;
    if (landed) {
      if (this.post !== null) {
        const site = this.uniforms.uStageAt.value;
        this.centreTarget.copy(site);
        if (this.singer) {
          const at = this.singer.object.position;
          this.centreTarget.lerp(this.probe.set(at.x, 0, at.z), 0.75);
          this.perch = damp(this.perch, at.y + 0.1, 2.4, ctx.delta);
        }
      }
      const near = held ? 0.56 : this.singer ? 0.58 : 1;
      this.altitude = damp(this.altitude, this.altitudeTarget * near, 2.4, ctx.delta);
      this.centre.lerp(this.centreTarget, 1 - Math.exp(-2.6 * ctx.delta));
    }
    const ease = (now: number, on: boolean, rise: number, fall: number): number =>
      clamp(damp(now, on ? 1.02 : -0.02, on ? rise : fall, ctx.delta), 0, 1);
    this.postStrength = ease(this.postStrength, this.post !== null, 2.2, 2.2);
    this.stageStrength = ease(this.stageStrength, this.trap !== null, 1.9, 3.2);
    this.down = ease(this.down, landed, 1.7, 1.9);
    this.visit = ease(this.visit, this.focus?.kind === 'chateau', 1.5, 1.7);
    this.postOrbit = damp(this.postOrbit, this.postOrbitTarget, 3.0, ctx.delta);
    this.postSelectStrength = ease(this.postSelectStrength, this.postSpecies !== null, 3, 3);
    this.gap.lerp(this.gapTarget, 1 - Math.exp(-4 * ctx.delta));
    this.stageLook = damp(this.stageLook, held ? held.height * 0.5 : 0.62, 2.4, ctx.delta);
    this.zoom = damp(this.zoom, this.zoomTarget, 5, ctx.delta);
    this.pan.lerp(this.panTarget, 1 - Math.exp(-5 * ctx.delta));

    // One fall, from wherever the view was to wherever it is going, rather than
    // a cut: the visitor watches the ground come up.
    this.survey(ctx, this.over);
    if (this.leaving) {
      const gate = this.markers.find(m => sameFocus(m.focus, this.focus));
      if (gate) {
        const t = smooth(clamp(this.leavingFor / GATE_SECONDS, 0, 1)) * 0.72;
        this.other.eye.copy(gate.position).sub(this.over.eye);
        this.other.look.copy(gate.position);
        this.over.eye.addScaledVector(this.other.eye, t);
        this.over.look.lerp(this.other.look, t);
      }
    }
    if (this.visit > 0.001) {
      this.doorstep(ctx, this.other);
      this.blend(this.other, smooth(this.visit));
    }
    if (this.down > 0.001) {
      this.stage(ctx, this.other);
      this.blend(this.other, smooth(this.down));
    }
    const { eye, look, fov, shift } = this.over;
    const { x: width, y: height } = this.frame;
    this.camera.position.copy(eye);
    this.camera.lookAt(look);
    this.camera.fov = fov;
    this.camera.setViewOffset(width, height, -shift.x * width, -shift.y * height, width, height);
    this.camera.updateProjectionMatrix();
    aim(this.uniforms, this.camera);

    const u = this.uniforms;
    u.uAltitude.value = MathUtils.lerp(62, this.altitude, smooth(this.down));
    u.uFlat.value = smooth(this.down);
    u.uStage.value = this.stageStrength;
    u.uPost.value = this.post ?? (this.postStrength > 0.02 ? u.uPost.value : -1);
    u.uPostStrength.value = this.postStrength;
    u.uPostSpecies.value = this.postSpecies ?? -1;
    u.uPostSelect.value = this.postSelectStrength;
    u.uUnit.value = (this.unit * ctx.pixelHeight) / height;
    u.uFrame.value.set((ctx.pixelHeight * width) / height, ctx.pixelHeight);
  }

  private blend(to: Pose, t: number): void {
    this.over.eye.lerp(to.eye, t);
    this.over.look.lerp(to.look, t);
    this.over.fov += (to.fov - this.over.fov) * t;
    this.over.shift.lerp(to.shift, t);
  }

  /**
   * What a finger is over, on the land as it lies. The pointer knows only a flat
   * floor, and this one climbs.
   */
  private groundTouches(): void {
    const drop = (at: { x: number; y: number; z: number }): void => {
      this.probe.set(at.x, at.y, at.z).sub(this.camera.position).normalize();
      if (this.probe.y > -0.01) return;
      const { x: ex, y: ey, z: ez } = this.camera.position;
      const datum = this.uniforms.uDatum.value;
      const flat = this.uniforms.uFlat.value;
      let t = 2;
      for (let i = 0; i < 60; i += 1) {
        const above =
          ey +
          this.probe.y * t -
          (relief(ex + this.probe.x * t, ez + this.probe.z * t) - datum) * (1 - flat);
        if (above < 0.1 || t > 320) break;
        t += Math.max(0.2, above * 0.8);
      }
      at.x = ex + this.probe.x * t;
      at.y = ey + this.probe.y * t;
      at.z = ez + this.probe.z * t;
    };
    for (let i = 0; i < this.touch.uTouchCount.value; i += 1) drop(this.touch.uTouchPos.value[i]);
    for (const ripple of this.touch.uRipples.value) if (ripple.w < 4) drop(ripple);
  }

  /** How much of a circle may be seen at a place on the screen: none of it under type. */
  private clear(x: number, y: number, r: number): number {
    let room = Math.min(x, this.frame.x - x, y, this.frame.y - y) + r;
    for (const t of this.type)
      room = Math.min(
        room,
        Math.hypot(Math.max(t.x0 - x, x - t.x1, 0), Math.max(t.y0 - y, y - t.y1, 0))
      );
    return clamp((room - r * 0.6) / (r * 0.3), 0, 1);
  }

  /** Sets every circle by its spot and every host in its circle. */
  private updateMarks(ctx: FrameContext): void {
    const datum = this.uniforms.uDatum.value;
    const { x: width, y: height } = this.frame;
    const overhead = 1 - smooth(clamp(Math.max(this.down, this.visit) * 1.6, 0, 1));
    this.uniforms.uHouseRing.value = overhead * this.uniforms.uReveal.value;
    const wpp = 2 / (this.camera.projectionMatrix.elements[5] * height);
    this.markers.forEach((m, i) => {
      if (m.kind === Mark.House) {
        this.marks.set(i, m.position, m.off, 0);
        return;
      }
      m.off.lerp(m.rest, 1 - Math.exp(-4 * ctx.delta));
      const spot = this.spot.set(m.position.x, m.position.y - datum, m.position.z);
      this.probe.copy(spot).project(this.camera);
      const sx = ((this.probe.x + 1) / 2) * width + m.off.x * this.unit;
      const sy = ((1 - this.probe.y) / 2) * height - m.off.y * this.unit;
      const shown =
        this.probe.z > 1 ? 0 : this.clear(sx, sy, radius(m.kind) * this.unit) * overhead;
      m.shown = damp(m.shown, shown, 14, ctx.delta);
      this.marks.set(i, spot, m.off, m.shown);
    });

    this.places.forEach((place, i) => {
      const m = this.markers[i];
      const { host } = place;
      const others = this.focus && !sameFocus(this.focus, m.focus) ? 0 : 1;
      host.form = overhead * others > 0.5 && this.uniforms.uReveal.value > 0.3 + i * 0.05 ? 1 : 0;
      host.object.visible = m.shown > 0.03;
      if (!host.object.visible) return;
      const spot = this.spot.set(m.position.x, m.position.y - datum, m.position.z);
      const depth = this.probe.copy(spot).applyMatrix4(this.camera.matrixWorldInverse).z * -1;
      this.probe.copy(spot).project(this.camera);
      this.probe.x += (m.off.x * this.unit * 2) / width;
      this.probe.y += ((m.off.y - RADIUS.place * 0.62) * this.unit * 2) / height;
      this.probe.unproject(this.camera);
      // As tall as its circle and a head over; a long one fills it across.
      host.grown = RADIUS.place * 1.5 * this.unit * wpp * depth * Math.max(0.05, m.shown);
      host.object.position.copy(this.probe);
      host.setSources([spot]);
      host.face(this.camera, ctx.time + i * 7, ctx.delta);
      host.update(ctx.time, ctx.delta);
      host.object.position.copy(this.probe);
    });
  }

  private pick(ndcX: number, ndcY: number): Focus {
    let best: Focus = null;
    // Measured in pixels. Normalised coordinates are not square, and on a phone
    // the same number that is generous down the screen is a hair across it.
    const { x: width, y: height } = this.frame;
    const datum = this.uniforms.uDatum.value;
    let nearest = 1;
    for (const m of this.markers) {
      const house = m.kind === Mark.House;
      if (!house && m.shown < 0.4) continue;
      // The house is touched on its front, the rest in their circles.
      this.probe
        .set(m.position.x + (house ? 1 : 0), m.position.y - datum + (house ? 2.5 : 0), m.position.z)
        .project(this.camera);
      if (this.probe.z > 1) continue;
      const dx = ((this.probe.x - ndcX) * width) / 2 + (house ? 0 : m.off.x * this.unit);
      const dy = ((this.probe.y - ndcY) * height) / 2 + (house ? 0 : m.off.y * this.unit);
      const reach = house ? 84 * this.unit : Math.max(radius(m.kind) * this.unit * 1.35, 30);
      // Its name is part of it, and hangs below. A circle standing in front of
      // the house is meant before the house is.
      const distance = Math.hypot(dx, dy > 0 ? Math.max(0, dy - 16 * this.unit) : dy) / reach;
      const score = house ? 0.5 + distance * 0.5 : distance;
      if (score < nearest) {
        nearest = score;
        best = m.focus;
      }
    }
    return best;
  }

  /**
   * Names, written where the things are. On the map each circle says what it
   * is; on a stage each animal says who it is and how many came.
   */
  private updateLabels(): void {
    this.labels.length = 0;
    const put = (text: string, drop: number, strong: boolean, shy: boolean): void => {
      if (this.probe.z > 1 || Math.abs(this.probe.x) > 1.05 || Math.abs(this.probe.y) > 1.05)
        return;
      const x = (this.probe.x + 1) / 2;
      const y = (1 - this.probe.y) / 2 + drop;
      this.labels.push({ text, x, y, strong, shy });
    };
    if (this.trap !== null) {
      this.cast.forEach(({ species, here, creature }) => {
        if (creature.formed < 0.7 || this.trapSpecies !== null) return;
        this.probe.copy(creature.object.position).project(this.camera);
        put(`${species.fr} · ${here}`, (15 * this.unit) / this.frame.y, true, false);
      });
      return;
    }
    if (this.post !== null || this.leaving || this.focus || this.uniforms.uReveal.value < 0.5)
      return;
    // The ways in first, then the house: a name that finds its place taken is
    // not written, and a camera's code is the one that can be spared.
    for (const kind of [Mark.Gate, Mark.House, Mark.Place, Mark.Camera])
      for (const m of this.markers) {
        if (m.kind !== kind) continue;
        const code = kind === Mark.Place || kind === Mark.Camera;
        if (code && this.layout === 'phone') continue;
        if (kind === Mark.House) {
          // Over its roof, beside the tower.
          this.probe
            .set(
              m.position.x + 0.72 * CHATEAU_SCALE,
              m.position.y - this.uniforms.uDatum.value + 0.95 * CHATEAU_SCALE,
              m.position.z
            )
            .project(this.camera);
          put(m.label, (-28 * this.unit) / this.frame.y, true, true);
          continue;
        }
        if (m.shown < 0.7) continue;
        this.probe
          .set(m.position.x, m.position.y - this.uniforms.uDatum.value, m.position.z)
          .project(this.camera);
        this.probe.x += (m.off.x * this.unit * 2) / this.frame.x;
        const drop = radius(kind) + (code ? DIAL : 2) - m.off.y;
        put(m.label, (drop * this.unit) / this.frame.y, !code, true);
      }
  }

  // ---------------------------------------------------------------- readout --

  private refreshReadout(): void {
    const gate = this.focus?.kind === 'gate' ? this.focus.index : null;
    const key =
      this.trap !== null
        ? `trap-${this.trap}-${this.trapSpecies ?? 'all'}`
        : this.post !== null
          ? `post-${this.post}-${this.postSpecies ?? 'all'}`
          : gate !== null
            ? `gate-${gate}`
            : this.focus?.kind === 'chateau'
              ? 'chateau'
              : 'overview';
    if (key !== this.readoutKey) {
      this.readoutKey = key;
      this.cachedReadout =
        this.trap !== null
          ? this.trapSpecies === null
            ? this.trapReadout(this.trap)
            : this.trapSpeciesReadout(this.trapSpecies)
          : this.post !== null
            ? this.postSpecies === null
              ? this.postReadout(this.post)
              : this.postSpeciesReadout(this.post, this.postSpecies)
            : gate !== null
              ? this.gateReadout(gate)
              : this.focus?.kind === 'chateau'
                ? this.chateauReadout()
                : this.overviewReadout();
    }
    this.cachedReadout.labels = this.labels;
  }

  /** Three numbers and a sentence; the theatre carries the rest. */
  private trapReadout(index: number): Readout {
    const camera = passages.cameras[index];
    return {
      eyebrow: 'Piège photo',
      title: camera.code,
      body: 'Tous ceux qu’elle a vus passer. Chacun a sa voix.',
      hint: { gesture: 'tap', text: 'Touchez un animal' },
      modes: this.instruments('seen'),
      stats: [
        { label: 'Passages', value: String(camera.total) },
        { label: 'Espèces', value: String(camera.species) },
        { label: 'La nuit', value: `${Math.round(camera.nightShare * 100)} %` },
      ],
      legend: [],
      period: '29 mai — 16 août 2025',
      source: `Every1Counts · pièges photo`,
      accent: PALETTE.ember,
    };
  }

  private trapSpeciesReadout(member: number): Readout {
    const cast = this.cast[member];
    return {
      eyebrow: `${cast.species.kind === 'bird' ? 'Oiseau' : 'Mammifère'} · ${cast.species.scientific}`,
      title: cast.species.fr,
      hint: null,
      stats: [
        { label: 'Ici', value: String(cast.here) },
        { label: 'Partout', value: String(cast.species.count) },
        { label: 'La nuit', value: `${Math.round(cast.species.nightShare * 100)} %` },
      ],
      spark: cast.species.hourly.map(v => v / Math.max(1, ...cast.species.hourly)),
      legend: [],
      period: '29 mai — 16 août 2025',
      source: `Every1Counts · pièges photo`,
      accent: PALETTE.ember,
    };
  }

  /** Shown for the second it takes to fall through a gate. */
  private gateReadout(index: number): Readout {
    const chapter = CHAPTERS.find(c => c.id === GATES[index].id);
    return {
      eyebrow: 'Sur le domaine',
      title: chapter?.name,
      hint: null,
      legend: [],
      period: '29 mai — 16 août 2025',
      accent: PALETTE.bone,
    };
  }

  private overviewReadout(): Readout {
    return {
      eyebrow: 'Chapitre I',
      title: 'Terroir',
      body: 'Chaque cercle est un lieu : touchez-le, et ceux qui y sont passés reviennent.',
      stats: [
        { label: 'Voix', value: VOICES },
        { label: 'Passages', value: String(passages.meta.total) },
        { label: 'Espèces', value: String(KINDS) },
      ],
      accent: PALETTE.gold,
      // Nothing on the map is coloured by guild.
      legend: [],
      // Passages and voices together: the longer of the two surveys.
      period: '29 mai — 16 août 2025',
      source: 'Every1Counts & BirdNET · tracé d’après Esri, Maxar, Earthstar',
    };
  }

  private chateauReadout(): Readout {
    const chateau = standing(CHATEAU.lon, CHATEAU.lat);
    const nearest = [...atlas.stations]
      .map(s => {
        const p = standing(s.lon, s.lat);
        return {
          station: s,
          distance: Math.hypot(p.x - chateau.x, p.z - chateau.z) * METRES_PER_UNIT,
        };
      })
      .sort((a, b) => a.distance - b.distance)[0];

    return {
      eyebrow: `Fondé en ${CHATEAU.founded}`,
      title: CHATEAU.name,
      body:
        `Le domaine et ses deux étangs. La station ${nearest.station.code.toUpperCase()}, à ` +
        `${Math.round(nearest.distance / 10) * 10} m d’ici, a enregistré plus de détections que ` +
        `n’importe quelle autre.`,
      stats: [
        { label: 'Station la plus proche', value: nearest.station.code.toUpperCase() },
        { label: 'Ses détections', value: nearest.station.heard.toLocaleString('fr-FR') },
        { label: 'Ses espèces', value: String(nearest.station.species) },
      ],
      hint: { gesture: 'drag', text: 'Faites passer le jour' },
      legend: [],
      accent: PALETTE.bone,
      source: `Every1Counts & BirdNET`,
    };
  }

  /**
   * A post, from the inside: what this one recorder heard, in its own hours.
   */
  private postReadout(index: number): Readout {
    const station = atlas.stations[index];
    const list = this.postList[index];
    const elevation = Math.round(elevationAtLonLat(station.lon, station.lat));
    const peak = station.hourly.indexOf(Math.max(...station.hourly));
    const night = station.hourly.reduce((sum, n, h) => (h >= 21 || h < 6 ? sum + n : sum), 0);

    return {
      eyebrow: `Poste d’écoute ${station.code.toUpperCase()} · ${elevation} m`,
      title: `${station.heard.toLocaleString('fr-FR')} voix`,
      modes: this.instruments('heard'),
      body: 'Chaque filament est une voix entendue ici, dressée à l’heure où elle chante. Touchez-en un.',
      hint: { gesture: 'tap', text: 'Touchez un filament' },
      stats: [
        { label: 'Espèces', value: String(station.species) },
        { label: 'Heure de pointe', value: `${String(peak).padStart(2, '0')}:00` },
        { label: 'La nuit', value: `${Math.round((night / Math.max(1, station.heard)) * 100)} %` },
        {
          label: 'Part du corpus',
          value: `${((station.heard / atlas.meta.heard) * 100).toFixed(1)} %`,
        },
      ],
      spark: normalise(station.hourly),
      accent: PALETTE.gold,
      legend: BIRD_LEGEND,
      source: `Every1Counts & BirdNET · ${list.length} espèces représentées`,
    };
  }

  /**
   * One species as this one recorder heard it.
   *
   * The sparkline is the species' hours *here*, not across the survey — which is
   * the whole reason to stand at a post rather than read the atlas: the same
   * bird keeps different hours at the ponds and on the plateau.
   */
  private postSpeciesReadout(index: number, local: number): Readout {
    const station = atlas.stations[index];
    const entry = this.postList[index][local];
    const species = atlas.species[entry.species];

    const hourly = new Array<number>(24).fill(0);
    for (let i = 0; i < points.voices; i += 1) {
      if (points.station[i] === index && points.species[i] === entry.species) {
        hourly[Math.floor(points.minute[i] / 60)] += 1;
      }
    }
    const guild = atlas.guilds.find(g => g.id === species.guild);

    return {
      eyebrow: `${guild?.label ?? 'Espèce'} · ${station.code.toUpperCase()}`,
      title: species.name,
      body:
        `${entry.count} voix à ce poste, sur ${species.heard} dans tout le relevé. ` +
        `Ici, son heure moyenne est ${String(Math.round(entry.meanHour) % 24).padStart(2, '0')}:00.`,
      stats: [
        { label: 'Ici', value: String(entry.count) },
        { label: 'Part du poste', value: `${((entry.count / station.heard) * 100).toFixed(1)} %` },
        { label: 'Dans le relevé', value: String(species.heard) },
        { label: 'Micros', value: `${species.stations.length} / ${atlas.meta.recorderCount}` },
      ],
      spark: normalise(hourly),
      accent: guildCss(species.guild),
      legend: BIRD_LEGEND,
      source: `Every1Counts & BirdNET`,
      hint: null,
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }
}

function sameFocus(a: Focus, b: Focus): boolean {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  return 'index' in a && 'index' in b ? a.index === b.index : true;
}

/** The animal a camera saw most of: animals, not records of them. */
function mostSeen(camera: number): PassageSpecies {
  const { events } = passages;
  const seen = new Map<number, number>();
  events.species.forEach((species, e) => {
    if (events.camera[e] === camera) seen.set(species, (seen.get(species) ?? 0) + events.count[e]);
  });
  return passages.species[[...seen].sort((a, b) => b[1] - a[1])[0][0]];
}

function createUniforms(touch: TouchUniforms) {
  return {
    /** How far off the eye is, as far as a plume of voices is concerned. */
    uAltitude: { value: 60 },
    uHour: { value: CLOCK[0][1] },
    uFocusStrength: { value: 0 },
    uPost: { value: -1 },
    uPostStrength: { value: 0 },
    uPostSpecies: { value: -1 },
    uPostSelect: { value: 0 },
    uGuildColors: { value: guildColorArray() },
    uGold: { value: color(PALETTE.gold) },
    uBone: { value: color(PALETTE.bone) },
    uWine: { value: color(PALETTE.wine) },
    uEmber: { value: color(PALETTE.ember) },
    uTrapTime: { value: 0 },
    uPicked: { value: -1 },
    /** Device pixels to a mark's unit. */
    uUnit: { value: 1 },
    uStage: { value: 0 },
    uStageAt: { value: new Vector3() },
    uDusk: { value: color(PALETTE.dusk) },
    ...(touch as TouchUniforms & Record<string, IUniform>),
  };
}

/**
 * Every camera, the one with the most to show first, and after every second of
 * them a recorder.
 */
function itinerary(): { place: number; heard: boolean }[] {
  const seen = passages.cameras
    .map((camera, place) => ({ place, heard: false, rank: camera.species }))
    .sort((a, b) => b.rank - a.rank);
  const heard = seen.filter(({ place }) => recorderAt(place)).reverse();
  return seen.flatMap((stop, i) => {
    const post = i % 2 === 1 ? heard[i >> 1] : undefined;
    return post ? [stop, { ...post, heard: true }] : [stop];
  });
}

/** The recorder that hung on a camera's post, if there was one. */
function recorderAt(camera: number): (typeof atlas.stations)[number] | undefined {
  const c = standing(passages.cameras[camera].lon, passages.cameras[camera].lat);
  return atlas.stations.find(s => {
    const p = standing(s.lon, s.lat);
    return s.heard > 0 && Math.hypot(p.x - c.x, p.z - c.z) * METRES_PER_UNIT < 40;
  });
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function normalise(values: number[]): number[] {
  const max = Math.max(...values, 1);
  return values.map(v => v / max);
}

// ------------------------------------------------------------------ shaders --

/** Which post is open, how far in, and which filament is being held. */
const POST_UNIFORMS = /* glsl */ `
uniform float uPost;
uniform float uPostStrength;
uniform float uPostSpecies;
uniform float uPostSelect;

/** 1 for the station whose post is open. */
float isPost(float station){
  return uPost < -0.5 ? 0.0 : step(abs(uPost - station), 0.5);
}
`;

const DIAL_VERTEX = /* glsl */ `
uniform float uTime;
attribute float aStation;
attribute float aAlong;
attribute float aShare;
attribute float aHour;
varying float vAlong;
varying float vShare;
varying float vHour;
varying float vOpen;
varying vec3 vWorld;

${POST_UNIFORMS}

void main(){
  vAlong = aAlong;
  vShare = aShare;
  vHour = aHour;
  vOpen = isPost(aStation) * uPostStrength;

  // The spokes grow out of the ground as the post opens, hour by hour around
  // the clock, so the dial draws itself while the camera is still falling.
  vec3 pos = position;
  vec3 centre = vec3(pos.x, pos.y, pos.z);
  vWorld = pos;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const DIAL_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uGold;
uniform vec3 uBone;
uniform vec3 uDusk;
varying float vAlong;
varying float vShare;
varying float vHour;
varying float vOpen;
varying vec3 vWorld;

${POST_UNIFORMS}
${TOUCH_UNIFORMS}

void main(){
  if (vOpen < 0.01) discard;

  // Each spoke is bright at the recorder and fades outward, with a lit tip that
  // says how far it reaches — the station's own count for that hour.
  float body = pow(1.0 - vAlong, 1.4);
  float tip = exp(-pow((vAlong - 0.94) * 12.0, 2.0));

  // Night hours violet, day hours gold: the same reading as Chapter II, so a
  // visitor who has seen the crown recognises this ground.
  float night = step(20.5, vHour) + (1.0 - step(5.5, vHour));
  vec3 tint = mix(uGold, uDusk * 1.5, clamp(night, 0.0, 1.0));

  // The dial unrolls clockwise as the post opens.
  float unroll = smoothstep(vHour / 24.0, vHour / 24.0 + 0.35, uPostStrength * 1.35);

  float a = (body * 0.14 + tip * 0.3) * (0.35 + vShare * 0.9) * vOpen * unroll;
  a += touchGlow(vWorld, 1.1) * 0.08 * vOpen;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(tint, uBone, tip * 0.5) * a, a);
}
`;

const FILAMENT_VERTEX = /* glsl */ `
uniform float uTime;
uniform vec3 uGuildColors[6];
uniform vec3 uBone;
attribute float aStation;
attribute float aLocal;
attribute float aGuild;
attribute float aUp;
attribute float aWeight;
varying vec3 vColor;
varying float vAlpha;
varying float vHeld;

${SIMPLEX3}
${EASING}
${POST_UNIFORMS}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${RIPPLE_UNIFORMS}

void main(){
  float open = isPost(aStation) * uPostStrength;
  if (open < 0.01){
    // Parked behind the camera rather than drawn: a post that is not open costs
    // nothing but the vertex.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    vColor = vec3(0.0);
    vHeld = 0.0;
    return;
  }

  vHeld = (uPostSpecies < -0.5 ? 0.0 : step(abs(uPostSpecies - aLocal), 0.5)) * uPostSelect;

  vec3 pos = position;
  // The filaments sway; they are made of air and birdsong, not of masonry.
  float sway = snoise(vec3(aLocal * 0.6, uTime * 0.25, aUp * 1.6)) * aUp * 0.07;
  pos.x += sway;
  pos.z += sway * 0.7;
  pos.y += vHeld * 0.12;
  pos += touchDisplace(pos, 1.2, 0.09);

  float ripple = rippleField(pos, 2.4, 2.6, 0.5);

  // They rise as the post opens, tallest last.
  float grow = easeOutQuart(clamp(uPostStrength * 1.6 - aWeight * 0.3, 0.0, 1.0));
  pos.y *= grow;

  vec3 guild = uGuildColors[int(aGuild)];
  vColor = mix(guild, mix(guild, uBone, 0.5) * 1.5, vHeld) + vec3(0.3, 0.2, 0.08) * ripple;

  // Bright at the foot, thinning upward; everything but the held one steps back.
  float taper = mix(1.0, 0.4, aUp);
  vAlpha = open * taper * (0.3 + aWeight * 0.55) * mix(1.0, 0.3, uPostSelect * (1.0 - vHeld));

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = pointSizeFor(0.04 + aWeight * 0.07 + vHeld * 0.05, mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const FILAMENT_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vHeld;

void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  float core = 1.0 - smoothstep(0.0, 0.58, d);
  float halo = exp(-d * 2.7) * 0.5 * (1.0 - smoothstep(0.6, 1.0, d));
  float ring = (1.0 - smoothstep(0.03, 0.09, abs(d - 0.8))) * vHeld * 0.6;

  float a = (core + halo + ring) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a * 0.8 + vec3(ring) * 0.15, a);
}
`;

const MOTE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uStage;
uniform float uReveal;
uniform float uAltitude;
uniform float uHour;
uniform vec3 uGuildColors[6];
attribute float aSeed;
attribute float aPhase;
attribute float aGuild;
attribute float aWeight;
attribute float aStation;
varying vec3 vColor;
varying float vAlpha;

${SIMPLEX3}
${CURL}
${HASH}
${EASING}
${LIE}
${POST_UNIFORMS}
${TOUCH_UNIFORMS}
${POINT_SIZE}
${RIPPLE_UNIFORMS}

void main(){
  // Released, rising and dissipating on a loop whose offset is the detection's
  // own time of day, so the swarm pulses with the dawn chorus.
  float life = fract(uTime * 0.055 + aPhase);
  float rise = easeOutQuart(life);

  // Everything scales with altitude so a plume reads the same at any zoom.
  float spread = uAltitude * 0.022;

  // Each detection is released from its own point on a disc rather than from the
  // exact station coordinate. A thousand sprites leaving the same pixel is a
  // white blob; released across twenty metres of ground they are a plume, and
  // the station underneath stays visible as a marker on a map.
  float birth = 0.35 + hash11(aSeed * 37.3) * 0.65;
  float angle = aSeed * 6.2831853 + life * 1.4 + uTime * 0.06;
  float radius = birth * mix(0.5, 1.0 + aWeight * 0.6, rise) * spread;

  vec3 pos = vec3(position.x, lie(position.xz, position.y), position.z);
  pos += vec3(cos(angle) * radius, rise * spread * (2.2 + aWeight * 3.4), sin(angle) * radius);
  pos += curlNoise(pos * 0.5 + vec3(0.0, uTime * 0.04, 0.0)) * spread * (0.15 + rise * 0.5);
  pos += touchDisplace(pos, 3.0, 0.5);

  float ripple = rippleField(pos, 6.0, 2.6, 1.2);
  pos.y += ripple * spread * 0.8;

  vec3 guild = uGuildColors[int(aGuild)];
  vColor = guild + vec3(0.3, 0.2, 0.07) * ripple + vec3(0.3) * touchGlow(pos, 3.0);
  // Whoever sings at this hour is heard over the land; the rest only breathe.
  float off = abs(fract(aPhase - uHour / 24.0 + 0.5) - 0.5) * 24.0;
  float sings = 0.14 + 0.86 * exp(-off * off / 3.0);
  vAlpha = sin(life * 3.14159) * (0.10 + aWeight * 0.20) * uReveal * mix(sings, 1.0, uPostStrength)
         * mix(1.0, 0.45, uPostStrength) * (1.0 - uStage);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = pointSizeFor((0.0018 + aWeight * 0.0034 + ripple * 0.006) * uAltitude, mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const MOTE_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
${SPRITE}

void main(){
  float a = spriteAlpha(gl_PointCoord, 0.85) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a * 0.24, a);
}
`;

function hash(n: number): number {
  const v = Math.sin(n) * 43758.5453;
  return v - Math.floor(v);
}

// ---------------------------------------------------------- trap theatre --

const TRAP_SPARK_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uTrapTime;
uniform vec3 uGold;
uniform vec3 uWine;
uniform vec3 uBone;
attribute float aNight;
attribute float aSeed;
varying vec3 vColor;
varying float vAlpha;

${TOUCH_UNIFORMS}
${POINT_SIZE}

void main(){
  // The trap's whole record on a 24-hour dial around the instrument: midnight
  // away from the visitor, each passing at the minute it happened. Day passes
  // burn gold, night passes violet-blue — the same night Chapter VI keeps.
  vec3 pos = position;
  pos.y += sin(uTime * 1.1 + aSeed * 30.0) * 0.02;

  float reveal = smoothstep(aSeed, aSeed + 0.25, uTrapTime * 0.55);
  vColor = mix(uGold, mix(uWine, vec3(0.42, 0.4, 0.85), 0.6), aNight);
  vAlpha = reveal * (0.5 + 0.5 * sin(uTime * 1.3 + aSeed * 44.0));

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = pointSizeFor(0.085 + aSeed * 0.035, mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const TRAP_SPARK_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  float a = (1.0 - smoothstep(0.0, 0.55, d)) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, a);
}
`;

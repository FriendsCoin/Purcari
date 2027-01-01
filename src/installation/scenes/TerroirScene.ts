import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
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
import { color, guildColorArray, guildCss, guildIndex, PALETTE } from '../engine/palette';
import { speciesSelection } from '../engine/selection';
import type { ChapterId, FrameContext, Readout } from '../engine/Scene';
import { atlas, points, VOICES } from '../data/atlas';
import { KINDS } from '../data/cast';
import { beastSize } from '../data/bestiary';
import { passages, type PassageSpecies } from '../data/passages';
import { basemap, CHATEAU, lonLatToScene, mapExtent, METRES_PER_UNIT } from '../data/basemap';
import { elevationAtLonLat } from '../data/terrain';
import { CHAPTERS } from '../ui/chapters';
import { ChapterBase, clamp, damp, type TouchUniforms } from './ChapterBase';
import { Creature } from './creature';
import { createGround } from './ground';

/** Camera altitude floor, in scene units (one unit is 30 m). */
const MIN_ALTITUDE = 7;

/** Where the map opens: the estate, ponds and the two busiest recorders. */
const HOME_ALTITUDE = 34;

/** A fingertip on a circle, in CSS pixels, before the panel scales it up. */
const TAP_PIXELS = 38;

/**
 * The listening post.
 *
 * Touching a recorder does not just frame it — it drops the camera to about
 * eighty metres above the ground at that exact spot and unfolds the station's
 * own record around it, standing on the imagery of the ground it was recorded
 * from. One scene unit is thirty metres, so the instrument below is roughly a
 * hundred metres across: the size of the clearing a recorder actually listens
 * over, not a diagram floating in space.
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

/** Camera tilt off vertical. Enough that the rising motes have somewhere to go. */
const TILT_DEGREES = 13;

/**
 * How far the frustum reaches across the ground, as multiples of tan(fov/2), at
 * this chapter's tilt. Half the width, how far the view runs away from the
 * camera, and how far it runs back under it — deliberately a little generous,
 * because the corners of a tilted frustum reach further than its centre line.
 *
 * The pan clamp and the zoom ceiling are both derived from these, and they have
 * to agree or the map either shows its own edge or refuses to reach it.
 */
const REACH = { side: 1.25, far: 1.55, near: 0.9 };

type Focus =
  | { kind: 'place'; index: number }
  | { kind: 'chateau' }
  | { kind: 'gate'; index: number }
  | null;

/**
 * The map as the way in.
 *
 * Every other chapter is reached from the list down the side, which is a menu
 * bolted to an artwork. These are the same chapters set round the château like
 * the hours on a dial. They are placed in the frame rather than on fixed plots:
 * a ring laid out in coordinates sat half under the menu on the wall and off
 * the screen altogether on a phone, which is not a way in to anything.
 */
const GATES: ChapterId[] = [
  'circadian',
  'species',
  'flux',
  'overlap',
  'passages',
  'status',
  'call',
];

/**
 * Where on the ring each gate hangs, in degrees clockwise from the right. Open
 * at the top, where CT47 stands, and at the foot, where the places down the
 * valley wait.
 */
const GATE_ANGLES = [128, 166, 204, 243, 300, 345, 390];

/** Seconds between touching a gate and the chapter behind it opening. */
const GATE_SECONDS = 0.95;

/** Somewhere an instrument stood. Every recorder shares its post with a camera. */
interface Place {
  camera: number;
  station: number | null;
  /** Where it really is. */
  site: Vector3;
  /** Where its circle is on the screen, 0..1: at the site, or held at the edge. */
  pin: Vector2;
  /** Its circle is waiting at the edge because the site is out of frame. */
  beyond: boolean;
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
  position: Vector3;
  label: string;
  /** 0 microphone and camera, 1 camera alone, 2 the château, 3 a gate. */
  kind: number;
}

/**
 * Chapter I — Terroir.
 *
 * The estate seen from above, on aerial imagery, with the recorders marked where
 * they actually stand. Drag to pan, pinch to zoom, tap a marker to fly to it.
 *
 * This replaced a three-dimensional rendering of the landform built from a 30 m
 * elevation model. The elevation data was correct — the ground does fall about
 * 130 m from the vineyard plateau to the river over three kilometres — but that
 * is a four percent grade, and drawing it with the seven times vertical
 * exaggeration the earlier version used turned a gentle slope into a cliff face
 * with the château perched on it. A photograph cannot misrepresent the shape of
 * the ground that way. The elevations survive as figures in the readouts, where
 * they are honest.
 *
 * The imagery also corrected the story. The recorder with 1,082 detections, more
 * than any other, sits on the two ponds in the estate park — not on the Dniester
 * floodplain three kilometres north, as the elevation model alone had suggested.
 * That is where the herons, bitterns, crakes and little bitterns come from.
 */
export class TerroirScene extends ChapterBase {
  readonly id = 'terroir' as const;
  // Less bloom and less vignette than the other chapters: the winery roofs and
  // the yard lights are genuinely blown out in the imagery, and a chapter whose
  // job is to be a map cannot afford to lose its corners or halo its buildings.
  readonly look = { exposure: 1.0, bloom: 0.32, grain: 0.02, aberration: 0.6, vignette: 0.8 };

  private readonly uniforms: ReturnType<typeof createUniforms>;
  private readonly markers: Marker[] = [];

  /** Point on the map under the centre of the screen. */
  private readonly centre = new Vector3();
  private readonly centreTarget = new Vector3();
  private altitude = HOME_ALTITUDE * 2.4;
  private altitudeTarget = HOME_ALTITUDE;

  private focus: Focus = null;
  private readonly places: Place[] = [];
  private readonly gates: { id: ChapterId; position: Vector3 }[] = [];
  private pinPositions!: BufferAttribute;
  private readonly home = new Vector3();
  private readonly frame = new Vector2(1280, 720);
  private readonly labels: NonNullable<Readout['labels']> = [];

  /** The gate being entered, and how long ago it was touched. */
  private leaving: ChapterId | null = null;
  private leavingFor = 0;

  /**
   * The camera-trap dive. The camera comes down and looks across the ground at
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
  /** Altitude the map was left at, restored on the way back up. */
  private mapAltitude = HOME_ALTITUDE;

  /** Every species each station heard, as that station heard it. */
  private readonly postList: PostSpecies[][] = [];

  private cachedReadout: Readout;
  private readoutKey = '';
  private readonly probe = new Vector3();
  private marker: { x: number; y: number } | undefined;
  private scale: { metres: number; fraction: number } | undefined;

  constructor() {
    super(34);
    this.yields = false;

    this.interactionPlane.normal.set(0, 1, 0);
    this.interactionPlane.constant = 0;

    this.uniforms = createUniforms(this.touch);
    this.scene.add(
      createGround({ uniforms: this.uniforms, pars: GROUND_PARS, light: GROUND_LIGHT })
    );
    this.buildMarkers();
    this.buildMotes();
    this.buildPostList();
    this.buildPostDial();
    this.buildPostFilaments();
    this.layGates();
    this.centre.copy(this.home);
    this.centreTarget.copy(this.home);

    this.cachedReadout = this.overviewReadout();
  }

  // ------------------------------------------------------------------ build --

  /** One circle for every place, one for the château, one for each chapter. */
  private buildMarkers(): void {
    passages.cameras.forEach((camera, i) => {
      const c = lonLatToScene(camera.lon, camera.lat);
      const position = new Vector3(c.x, 0, c.z);
      // The two surveys hung their instruments on the same posts, so a place is
      // one circle that opens both. Two rings on one spot was a target nobody
      // could hit twice.
      const station = atlas.stations.find(s => {
        const p = lonLatToScene(s.lon, s.lat);
        return s.heard > 0 && Math.hypot(p.x - c.x, p.z - c.z) * METRES_PER_UNIT < 40;
      });
      this.places.push({
        camera: i,
        station: station?.id ?? null,
        site: position.clone(),
        pin: new Vector2(-1, -1),
        beyond: false,
      });
      this.markers.push({
        focus: { kind: 'place', index: i },
        position,
        label: camera.code,
        kind: station ? 0 : 1,
      });
    });

    const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
    this.markers.push({
      focus: { kind: 'chateau' },
      position: new Vector3(chateau.x, 0, chateau.z),
      label: CHATEAU.name,
      kind: 2,
    });

    GATES.forEach((id, i) => {
      const position = new Vector3();
      this.gates.push({ id, position });
      this.markers.push({
        focus: { kind: 'gate', index: i },
        position,
        label: CHAPTERS.find(c => c.id === id)?.name ?? id,
        kind: 3,
      });
    });

    const count = this.markers.length;
    const weight = new Float32Array(count);
    const index = new Float32Array(count);
    const kind = new Float32Array(count);
    const most = Math.max(...passages.cameras.map(c => c.total));
    this.markers.forEach((m, i) => {
      const seen =
        m.focus?.kind === 'place' ? passages.cameras[this.places[m.focus.index].camera].total : 0;
      weight[i] = m.kind < 2 ? clamp(Math.sqrt(seen / most), 0.3, 1) : m.kind === 2 ? 0.75 : 0.62;
      index[i] = i;
      kind[i] = m.kind;
    });

    this.pinPositions = new BufferAttribute(new Float32Array(count * 3), 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.pinPositions);
    geometry.setAttribute('aWeight', new BufferAttribute(weight, 1));
    geometry.setAttribute('aIndex', new BufferAttribute(index, 1));
    geometry.setAttribute('aKind', new BufferAttribute(kind, 1));

    const pins = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: MARKER_VERTEX,
        fragmentShader: MARKER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        ...ADDITIVE,
      })
    );
    pins.frustumCulled = false;
    pins.renderOrder = 3;
    this.scene.add(pins);
  }

  /**
   * Sets the opening view for this screen: the château at the middle of the
   * free part of the frame, and the chapters round it, clear of the type.
   */
  private layGates(): void {
    const { x: width, y: height } = this.frame;
    const phone = width <= 620 || height <= 480;
    // Centre and radii of the ring, as fractions of the screen.
    const ring =
      height <= 480
        ? { x: 0.66, y: 0.4, rx: 0.27, ry: 0.27 }
        : phone
          ? { x: 0.5, y: 0.37, rx: 0.36, ry: 0.2 }
          : width / height < 8 / 9
            ? { x: 0.5, y: 0.34, rx: 0.34, ry: 0.2 }
            : { x: 0.55, y: 0.46, rx: (0.345 * height) / width, ry: 0.3 };

    const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
    const eye = new PerspectiveCamera(this.camera.fov, width / height, 0.1, 4000);
    eye.position.set(0, HOME_ALTITUDE, HOME_ALTITUDE * Math.tan(MathUtils.degToRad(TILT_DEGREES)));
    eye.lookAt(0, 0, 0);
    eye.updateMatrixWorld();
    const onGround = (fx: number, fy: number): Vector3 => {
      const ray = new Vector3(fx * 2 - 1, 1 - fy * 2, 0.5).unproject(eye).sub(eye.position);
      return ray
        .multiplyScalar(-eye.position.y / ray.y)
        .add(eye.position)
        .setY(0);
    };

    const middle = onGround(ring.x, ring.y);
    this.home.set(chateau.x - middle.x, 0, chateau.z - middle.z);
    this.gates.forEach((gate, i) => {
      const angle = MathUtils.degToRad(GATE_ANGLES[i]);
      gate.position
        .copy(onGround(ring.x + Math.cos(angle) * ring.rx, ring.y + Math.sin(angle) * ring.ry))
        .add(this.home);
    });
    this.markers.forEach((m, i) => this.pinPositions.setXYZ(i, m.position.x, 0, m.position.z));
    this.pinPositions.needsUpdate = true;
  }

  resize(width: number, height: number): void {
    super.resize(width, height);
    if (width === this.frame.x && height === this.frame.y) return;
    const atHome = this.centreTarget.distanceTo(this.home) < 0.5;
    this.frame.set(width, height);
    this.uniforms.uNarrow.value = width / height < 0.9 ? 1 : 0;
    this.layGates();
    if (atHome) this.centreTarget.copy(this.home);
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

    const sites = atlas.stations.map(s => lonLatToScene(s.lon, s.lat));

    for (let i = 0; i < count; i += 1) {
      const site = sites[points.station[i]];
      position[i * 3] = site.x;
      position[i * 3 + 1] = 0;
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
      const site = lonLatToScene(station.lon, station.lat);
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
      const site = lonLatToScene(entry.lon, entry.lat);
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

  /** Drops into a station's post, from wherever the map happens to be. */
  setNavigator(go: (id: ChapterId) => void): void {
    this.navigate = go;
  }

  /** Which of the place's two instruments is speaking. */
  setMode(id: string): void {
    const place = this.focus?.kind === 'place' ? this.places[this.focus.index] : null;
    if (!place || place.station === null) return;
    if (id === 'heard' && this.trap !== null) {
      this.dismissCast();
      this.enterPost(place.station);
    } else if (id === 'seen' && this.post !== null) {
      this.post = null;
      this.postSpecies = null;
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

  private enterTrap(index: number): void {
    const camera = passages.cameras[index];
    const site = lonLatToScene(camera.lon, camera.lat);
    this.trap = index;
    this.trapSpecies = null;
    this.trapElapsed = 0;
    this.postOrbit = 0;
    this.postOrbitTarget = 0;
    this.centreTarget.set(site.x, 0, site.z);
    this.uniforms.uStageAt.value.set(site.x, 0, site.z);
    this.raiseCast(index, site.x, site.z);
    this.altitudeTarget = this.stageAltitude;
  }

  private leaveTrap(): void {
    this.dismissCast();
    this.focus = null;
    this.centreTarget.copy(this.home);
    this.altitudeTarget = this.mapAltitude;
  }

  /** Lets the animals go back to the dust they gathered from. */
  private dismissCast(): void {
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
    const aisle = narrow ? 2.15 : 2.35;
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
    // Most-seen first onto the stage.
    [...this.cast]
      .sort((a, b) => b.here - a.here)
      .forEach((member, i) => {
        member.cue = 0.55 + i * 0.22;
      });

    // Far enough back that the whole company fits between the type and the menu.
    const across =
      Math.tan(MathUtils.degToRad(this.camera.fov) / 2) * (this.frame.x / this.frame.y);
    const up = Math.tan(MathUtils.degToRad(this.camera.fov) / 2);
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
    const site = lonLatToScene(station.lon, station.lat);
    this.altitudeTarget = POST_ALTITUDE;
    this.post = index;
    this.postSpecies = null;
    this.postOrbit = 0;
    this.postOrbitTarget = 0;
    this.centreTarget.set(site.x, 0, site.z);
  }

  /** Back up to the map, to the altitude it was left at. */
  private leavePost(): void {
    this.post = null;
    this.postSpecies = null;
    this.focus = null;
    this.centreTarget.copy(this.home);
    this.altitudeTarget = this.mapAltitude;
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
    this.post = null;
    this.postStrength = 0;
    this.postSpecies = null;
    this.postSelectStrength = 0;
    this.postOrbit = 0;
    this.postOrbitTarget = 0;
    this.mapAltitude = HOME_ALTITUDE;
    this.dismissCast();
    this.stageStrength = 0;
    this.leaving = null;
    this.centreTarget.copy(this.home);
    this.centre.copy(this.home);
    this.altitude = HOME_ALTITUDE * 2.4;
    this.altitudeTarget = HOME_ALTITUDE;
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
          this.trapSpecies = this.trapSpecies === hit ? null : hit;
          speciesSelection.set(this.trapSpecies === null ? null : this.cast[hit].species.fr);
        } else if (this.trapSpecies !== null) {
          this.trapSpecies = null;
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
          this.postSpecies = this.postSpecies === filament ? null : filament;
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

      const hit = this.pick(tap.ndc.x, tap.ndc.y);
      this.focus = sameFocus(hit, this.focus) ? null : hit;
      if (this.focus?.kind === 'chateau') {
        const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
        this.centreTarget.set(chateau.x, 0, chateau.z + 0.8);
        this.altitudeTarget = 13;
      } else if (this.focus?.kind === 'place') {
        // A place is not a pin on a map: touching one flies down to it and
        // calls up what was there.
        this.mapAltitude = HOME_ALTITUDE;
        this.enterTrap(this.places[this.focus.index].camera);
      } else if (this.focus?.kind === 'gate') {
        // Straight through. One touch opens a chapter, and the fall toward the
        // circle is the door.
        const gate = this.gates[this.focus.index];
        this.leaving = gate.id;
        this.leavingFor = 0;
        this.centreTarget.copy(gate.position);
        this.altitudeTarget = MIN_ALTITUDE;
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
    this.updateCast(ctx);

    this.focusStrength = damp(this.focusStrength, this.focus ? 1 : 0, 2.4, ctx.delta);
    this.uniforms.uFocus.value = this.post ?? -1;
    this.uniforms.uPicked.value = this.focus
      ? this.markers.findIndex(m => sameFocus(m.focus, this.focus))
      : -1;
    this.uniforms.uFocusStrength.value = this.focusStrength;

    this.updateCamera(ctx);
    this.updateOverlayAnchors(ctx);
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
    for (let i = this.departed.length - 1; i >= 0; i -= 1) {
      this.departed[i].update(ctx.time, ctx.delta);
      if (this.departed[i].formed > 0) continue;
      this.departed[i].dispose();
      this.departed.splice(i, 1);
    }
  }

  /**
   * Pan and zoom, the way a map behaves: one finger drags the ground, two
   * fingers pinch. The drag is converted through the camera so a point under a
   * finger stays under it, which is what makes it feel like a map rather than
   * like a slider.
   */
  private handleNavigation(ctx: FrameContext): void {
    const active = [...ctx.pointer.touches.values()].filter(t => t.down);

    // Inside a post the map's gestures would make no sense: there is nowhere to
    // pan to. A drag walks around the instrument instead, and a pinch changes
    // how close the visitor stands to it.
    if (this.post !== null || this.trap !== null) {
      const base = this.post !== null ? POST_ALTITUDE : this.stageAltitude;
      if (active.length >= 2) {
        const separation = active[0].ndc.distanceTo(active[1].ndc);
        if (this.pinchPrevious > 0.001 && separation > 0.001) {
          this.altitudeTarget = clamp(
            this.altitudeTarget * (this.pinchPrevious / separation),
            base * 0.55,
            base * (this.post !== null ? 2.4 : 1.25)
          );
        }
        this.pinchPrevious = separation;
      } else {
        this.pinchPrevious = 0;
        const wheel = ctx.pointer.consumeWheel();
        if (wheel !== 0) {
          this.altitudeTarget = clamp(
            this.altitudeTarget * Math.pow(0.86, wheel),
            base * 0.55,
            base * (this.post !== null ? 2.4 : 1.25)
          );
        }
        const drag = ctx.pointer.dragWithInertia;
        if (Math.abs(drag.x) > 1e-6) this.postOrbitTarget -= drag.x * 3.2;
      }
      // Left alone, a post turns slowly on its own.
      this.postOrbitTarget += ctx.delta * ctx.idle * 0.06;
      return;
    }

    if (active.length >= 2) {
      const separation = active[0].ndc.distanceTo(active[1].ndc);
      if (this.pinchPrevious > 0.001 && separation > 0.001) {
        this.altitudeTarget = this.altitudeTarget * (this.pinchPrevious / separation);
        this.focus = null;
      }
      this.pinchPrevious = separation;
    } else {
      this.pinchPrevious = 0;

      // Wheel is the laptop stand-in for a pinch; the panel never sends one.
      const wheel = ctx.pointer.consumeWheel();
      if (wheel !== 0) {
        this.altitudeTarget *= Math.pow(0.82, wheel);
        this.focus = null;
      }

      const drag = ctx.pointer.dragWithInertia;
      if (drag.lengthSq() > 1e-9) {
        // NDC to ground units at the current altitude.
        const halfV = Math.tan(MathUtils.degToRad(this.camera.fov) / 2) * this.altitude;
        this.centreTarget.x -= drag.x * halfV * ctx.aspect;
        this.centreTarget.z += drag.y * halfV;
        this.focus = null;
      }
    }

    this.clampToMap(ctx.aspect);
  }

  /**
   * Keeps the frame inside the imagery.
   *
   * Both limits come from the same reach: the altitude may not rise past the
   * point where the frustum is wider than the map, and the centre may not travel
   * so far that an edge comes into view. When the map is narrower than the frame
   * in one axis — a very tall panel, say — the centre is pinned rather than
   * clamped to an empty range.
   */
  private clampToMap(aspect: number): void {
    const t = Math.tan(MathUtils.degToRad(this.camera.fov) / 2);

    const byWidth = mapExtent.width / (2 * t * REACH.side * aspect);
    const byDepth = mapExtent.depth / (t * (REACH.far + REACH.near));
    this.altitudeTarget = clamp(this.altitudeTarget, MIN_ALTITUDE, Math.min(byWidth, byDepth));

    const side = t * this.altitudeTarget * REACH.side * aspect;
    const far = t * this.altitudeTarget * REACH.far;
    const near = t * this.altitudeTarget * REACH.near;

    this.centreTarget.x =
      mapExtent.width > side * 2
        ? clamp(this.centreTarget.x, mapExtent.minX + side, mapExtent.maxX - side)
        : mapExtent.centerX;
    this.centreTarget.z =
      mapExtent.depth > far + near
        ? clamp(this.centreTarget.z, mapExtent.minZ + far, mapExtent.maxZ - near)
        : mapExtent.centerZ;
  }

  /**
   * Almost overhead, with a few degrees of tilt so the rising motes have
   * somewhere to go and the map does not read as a flat texture.
   */
  private updateCamera(ctx: FrameContext): void {
    // Entering a post is a fall, not a cut: the map's own altitude keeps going
    // down and the tilt comes up with it, so the visitor watches the ground rise
    // instead of arriving somewhere new. One damping, not two — easing a target
    // that is itself being eased turns a two-second fall into a ten-second one.
    // Holding one animal steps the camera in on it without touching the
    // altitude the visitor may have set by hand.
    const closer = this.trapSpecies === null ? 1 : 0.56;
    this.altitude = damp(
      this.altitude,
      this.altitudeTarget * closer,
      this.post === null ? 2.2 : 2.6,
      ctx.delta
    );
    this.centre.lerp(this.centreTarget, 1 - Math.exp(-2.6 * ctx.delta));
    this.postStrength = damp(this.postStrength, this.post === null ? 0 : 1, 2.2, ctx.delta);
    this.stageStrength = damp(
      this.stageStrength,
      this.trap === null ? 0 : 1,
      this.trap === null ? 3.2 : 1.9,
      ctx.delta
    );
    this.postOrbit = damp(this.postOrbit, this.postOrbitTarget, 3.0, ctx.delta);
    this.postSelectStrength = damp(
      this.postSelectStrength,
      this.postSpecies === null ? 0 : 1,
      3,
      ctx.delta
    );

    // A very slow drift, so an untouched panel is never quite still.
    const driftX = Math.sin(ctx.time * 0.045) * this.altitude * 0.012;
    const driftZ = Math.cos(ctx.time * 0.037) * this.altitude * 0.012;

    const eased = this.postStrength * this.postStrength * (3 - 2 * this.postStrength);
    const staged = this.stageStrength * this.stageStrength * (3 - 2 * this.stageStrength);
    const tilt = MathUtils.degToRad(
      MathUtils.lerp(MathUtils.lerp(TILT_DEGREES, POST_TILT_DEGREES, eased), this.stageTilt, staged)
    );
    const back = this.altitude * Math.tan(tilt);
    // The post turns; the map does not, so its offset stays due south of centre.
    const swing = this.postOrbit * Math.max(eased, staged);

    this.camera.position.set(
      this.centre.x +
        Math.sin(swing) * back +
        driftX +
        ctx.pointer.centroid.x * this.altitude * 0.02,
      this.altitude,
      this.centre.z +
        Math.cos(swing) * back +
        driftZ -
        ctx.pointer.centroid.y * this.altitude * 0.02
    );
    // Looking a little above the ground inside a post, so the filaments stand in
    // the frame rather than pointing out of the top of it.
    const held = this.trapSpecies === null ? null : this.cast[this.trapSpecies].creature;
    // The wall has its type on the left, so the company stands a little right
    // of centre; a phone has it below, so there it stands a little high.
    const narrow = ctx.aspect < 0.9;
    const across =
      Math.tan(MathUtils.degToRad(this.camera.fov) / 2) * (this.altitude / Math.cos(tilt));
    const aside = (narrow ? 0 : -0.07 * ctx.aspect) * across * staged;
    this.stageLook = damp(this.stageLook, held ? held.height * 0.5 : 0.62, 2.4, ctx.delta);
    this.camera.lookAt(
      this.centre.x + Math.cos(swing) * aside,
      (narrow ? -0.7 : 0.7) * eased +
        (this.stageLook - (narrow ? 0.24 * across : 0.03 * across)) * staged,
      this.centre.z - Math.sin(swing) * aside
    );

    this.uniforms.uAltitude.value = this.altitude;
    this.uniforms.uStage.value = this.stageStrength;
    this.uniforms.uPost.value = this.post ?? -1;
    this.uniforms.uPostStrength.value = this.postStrength;
    this.uniforms.uPostSpecies.value = this.postSpecies ?? -1;
    this.uniforms.uPostSelect.value = this.postSelectStrength;
  }

  private pick(ndcX: number, ndcY: number): Focus {
    let best: Focus = null;
    // Measured in pixels. Normalised coordinates are not square, and on a phone
    // the same number that is generous down the screen is a hair across it.
    const { x: width, y: height } = this.frame;
    let bestDistance = Math.max(TAP_PIXELS, height * 0.045);
    for (const marker of this.markers) {
      this.probe.copy(marker.position).project(this.camera);
      if (this.probe.z > 1) continue;
      const distance = Math.hypot(
        ((this.probe.x - ndcX) * width) / 2,
        ((this.probe.y - ndcY) * height) / 2
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        best = marker.focus;
      }
    }
    return best;
  }

  /** Screen anchor for the selected marker, and the scale bar length. */
  private updateOverlayAnchors(ctx: FrameContext): void {
    this.camera.updateMatrixWorld();
    this.updatePins(ctx.delta);
    this.updateLabels();
    if (this.trap !== null) {
      this.marker = undefined;
      this.scale = undefined;
      return;
    }
    // Inside a post the marker belongs to the filament being held, not to the
    // recorder the camera is already standing on.
    if (this.post !== null) {
      if (this.postSpecies !== null) {
        this.probe.copy(this.postList[this.post][this.postSpecies].position).project(this.camera);
        this.marker = { x: (this.probe.x + 1) / 2, y: (1 - this.probe.y) / 2 };
      } else {
        this.marker = undefined;
      }
      this.updateScaleBar(ctx);
      return;
    }

    const marker = this.focus ? this.markers.find(m => sameFocus(m.focus, this.focus)) : undefined;
    if (marker) {
      this.probe.copy(marker.position).project(this.camera);
      this.marker = { x: (this.probe.x + 1) / 2, y: (1 - this.probe.y) / 2 };
    } else {
      this.marker = undefined;
    }

    this.updateScaleBar(ctx);
  }

  /**
   * Six of the eight places are down the valley, off the bottom of the opening
   * view — among them the two that saw the most. Their circles wait along the
   * lower edge, in order from west to east, and slide home when the map is
   * dragged to them.
   */
  private updatePins(delta: number): void {
    const narrow = this.frame.x / this.frame.y < 0.9;
    const margin = narrow ? 0.1 : 0.05;
    // A tall panel has its title where a phone has its lower edge.
    const left = this.standing ? 0.33 : narrow ? 0.09 : 0.37;
    const right = this.standing ? 0.95 : narrow ? 0.91 : 0.76;
    const top = this.standing ? 0.165 : narrow ? 0.13 : 0.08;
    const bottom = this.standing ? 0.565 : narrow ? 0.63 : 0.78;
    const row: Place[] = [];
    const wanted = this.places.map(place => {
      this.probe.copy(place.site).project(this.camera);
      const x = (this.probe.x + 1) / 2;
      const y = (1 - this.probe.y) / 2;
      place.beyond = this.probe.z > 1 || y > bottom || y < top || x < 0.02 || x > 0.98;
      if (place.beyond && y > bottom) row.push(place);
      return new Vector2(clamp(x, margin, 1 - margin), clamp(y, top, bottom));
    });
    row.sort((a, b) => a.site.x - b.site.x);
    row.forEach((place, i) => {
      const t = row.length > 1 ? i / (row.length - 1) : 0.5;
      const span = Math.min(1, ((row.length - 1) * (narrow ? 0.164 : 0.078)) / (right - left));
      wanted[this.places.indexOf(place)].set(
        MathUtils.lerp(left, right, 0.5 + (t - 0.5) * span),
        bottom
      );
    });
    this.places.forEach((place, i) => {
      if (place.pin.x < 0) place.pin.copy(wanted[i]);
      const rate = place.beyond ? 7 : 26;
      place.pin.x = damp(place.pin.x, wanted[i].x, rate, delta);
      place.pin.y = damp(place.pin.y, wanted[i].y, rate, delta);
      const at = this.markers[i].position;
      this.probe
        .set(place.pin.x * 2 - 1, 1 - place.pin.y * 2, 0.5)
        .unproject(this.camera)
        .sub(this.camera.position);
      if (this.probe.y < 0)
        at.copy(this.camera.position).addScaledVector(
          this.probe,
          -this.camera.position.y / this.probe.y
        );
      else at.copy(place.site);
      this.pinPositions.setXYZ(i, at.x, 0, at.z);
    });
    this.pinPositions.needsUpdate = true;
  }

  /**
   * Names, written where the things are. On the map each circle says what it
   * is; on a stage each animal says who it is and how many came.
   */
  private updateLabels(): void {
    this.labels.length = 0;
    const put = (text: string, at: Vector3, drop: number, strong: boolean): void => {
      this.probe.copy(at).project(this.camera);
      if (this.probe.z > 1 || Math.abs(this.probe.x) > 1.05 || Math.abs(this.probe.y) > 1.05)
        return;
      this.labels.push({
        text,
        x: (this.probe.x + 1) / 2,
        y: (1 - this.probe.y) / 2 + drop,
        strong,
      });
    };
    if (this.trap !== null) {
      this.cast.forEach(({ species, here, creature }, i) => {
        if (creature.formed < 0.7 || (this.trapSpecies !== null && this.trapSpecies !== i)) return;
        if (this.trapSpecies === null)
          put(`${species.fr} · ${here}`, creature.object.position, 0.022, true);
      });
    } else if (this.post === null && !this.leaving && this.altitude < HOME_ALTITUDE * 1.35) {
      for (const m of this.markers) {
        const place = m.focus?.kind === 'place' ? this.places[m.focus.index] : null;
        put(
          place?.beyond && place.pin.y > 0.5 ? `${m.label} ↓` : m.label,
          m.position,
          0.036,
          m.kind > 1
        );
      }
    }
  }

  /** A round number of metres, at its true length on screen. */
  private updateScaleBar(ctx: FrameContext): void {
    // Measured at the point the camera is looking at, along the distance to it
    // rather than straight down. Overhead the two are the same; leaning in at a
    // post they are not, and a scale bar that quietly assumes a plan view would
    // be reporting a third of the distance it draws.
    const tilt = MathUtils.degToRad(
      MathUtils.lerp(TILT_DEGREES, POST_TILT_DEGREES, this.postStrength)
    );
    const range = this.altitude / Math.cos(tilt);
    // The bar is drawn at its true length, so it has to stay short enough to sit
    // in the masthead: a round step near a twelfth of the screen width.
    const groundHalfWidth = Math.tan(MathUtils.degToRad(this.camera.fov) / 2) * range * ctx.aspect;
    const metresAcross = groundHalfWidth * 2 * METRES_PER_UNIT;
    const wanted = metresAcross / 12;
    const magnitude = 10 ** Math.floor(Math.log10(wanted));
    const step = [1, 2, 5, 10].map(m => m * magnitude).find(m => m >= wanted) ?? magnitude * 10;
    this.scale = { metres: step, fraction: step / metresAcross };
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
    this.cachedReadout.marker = this.marker;
    this.cachedReadout.scale = this.scale;
    return;
  }

  /** Three numbers and a sentence; the theatre carries the rest. */
  private trapReadout(index: number): Readout {
    const camera = passages.cameras[index];
    return {
      eyebrow: 'Piège photo',
      title: camera.code,
      body: 'Touchez un animal.',
      hint: { gesture: 'tap', text: 'Touchez un animal' },
      modes: this.instruments('seen'),
      stats: [
        { label: 'Passages', value: String(camera.total) },
        { label: 'Espèces', value: String(camera.species) },
        { label: 'La nuit', value: `${Math.round(camera.nightShare * 100)} %` },
      ],
      period: '29 mai — 16 août 2025',
      source: `Every1Counts · pièges photo · imagerie ${basemap.attribution}`,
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
      period: '29 mai — 16 août 2025',
      source: `Every1Counts · pièges photo · imagerie ${basemap.attribution}`,
      accent: PALETTE.ember,
    };
  }

  /** Shown for the second it takes to fall through a gate. */
  private gateReadout(index: number): Readout {
    const chapter = CHAPTERS.find(c => c.id === this.gates[index].id);
    return {
      eyebrow: 'Sur le domaine',
      title: chapter?.name,
      hint: null,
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
      source: `Every1Counts & BirdNET · imagerie ${basemap.attribution}`,
    };
  }

  private chateauReadout(): Readout {
    const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
    const nearest = [...atlas.stations]
      .map(s => {
        const p = lonLatToScene(s.lon, s.lat);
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
        {
          label: 'Altitude',
          value: `${Math.round(elevationAtLonLat(CHATEAU.lon, CHATEAU.lat))} m`,
        },
        { label: 'Station la plus proche', value: nearest.station.code.toUpperCase() },
        { label: 'Ses détections', value: nearest.station.heard.toLocaleString('fr-FR') },
        { label: 'Ses espèces', value: String(nearest.station.species) },
      ],
      accent: PALETTE.bone,
      source: `Every1Counts & BirdNET · imagerie ${basemap.attribution}`,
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
      source: `Every1Counts & BirdNET · ${list.length} espèces représentées · imagerie ${basemap.attribution}`,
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
        { label: 'Stations', value: `${species.stations.length} / ${atlas.meta.stationCount}` },
      ],
      spark: normalise(hourly),
      accent: guildCss(species.guild),
      source: `Every1Counts & BirdNET · imagerie ${basemap.attribution}`,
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

function createUniforms(touch: TouchUniforms) {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uAltitude: { value: HOME_ALTITUDE },
    uFocus: { value: -1 },
    uFocusStrength: { value: 0 },
    uPost: { value: -1 },
    uPostStrength: { value: 0 },
    uPostSpecies: { value: -1 },
    uPostSelect: { value: 0 },
    uStations: {
      value: atlas.stations.map(s => {
        const p = lonLatToScene(s.lon, s.lat);
        return new Vector3(p.x, 0, p.z);
      }),
    },
    uGuildColors: { value: guildColorArray() },
    uGold: { value: color(PALETTE.gold) },
    uBone: { value: color(PALETTE.bone) },
    uWine: { value: color(PALETTE.wine) },
    uEmber: { value: color(PALETTE.ember) },
    uTrapTime: { value: 0 },
    uPicked: { value: -1 },
    uNarrow: { value: 0 },
    uStage: { value: 0 },
    uStageAt: { value: new Vector3() },
    uDusk: { value: color(PALETTE.dusk) },
    ...touch,
  };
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

const STATION_FIELD = /* glsl */ `
#define STATION_COUNT 5
uniform vec3 uStations[STATION_COUNT];
uniform float uFocus;
uniform float uFocusStrength;

float stationField(vec2 p, float radius){
  float sum = 0.0;
  for (int i = 0; i < STATION_COUNT; i++){
    sum += 1.0 - smoothstep(0.0, radius, distance(p, uStations[i].xz));
  }
  return sum;
}

/** 1 for the selected marker, dimmed for the rest. Index 5 is the estate. */
float focusFade(float index){
  if (uFocus < -0.5) return 1.0;
  return abs(uFocus - index) < 0.5 ? 1.0 : mix(1.0, 0.28, uFocusStrength);
}
`;

const GROUND_PARS = /* glsl */ `
uniform float uTime;
uniform float uAltitude;
uniform float uStage;
uniform float uPostStrength;
uniform vec3 uStageAt;
uniform vec3 uGold;
uniform vec3 uBone;

${SIMPLEX3}
${STATION_FIELD}
${TOUCH_UNIFORMS}
${RIPPLE_UNIFORMS}
`;

const GROUND_LIGHT = /* glsl */ `
  // Light from the recorders spilling onto the ground, and from fingers.
  float station = stationField(vWorld.xz, 1.7);
  float ripple = rippleField(vWorld, 6.0, 2.6, 1.2);
  ground += (uGold * (station * 0.030 + ripple * 0.07) + uBone * touchGlow(vWorld, 3.0) * 0.035) * (1.0 - uStage);

  // Down among the grass the photograph runs out of detail — a pixel of it is
  // most of a metre — so close to, the brush takes over: short strokes, all
  // leaning one way, at the size of a tuft.
  float near = smoothstep(12.0, 5.0, uAltitude);
  if (near > 0.0) {
    vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * vWorld.xz;
    float stroke = snoise(vec3(q.x * 4.2, q.y * 17.0, 1.7)) * 0.55 + snoise(vec3(q.x * 9.0, q.y * 31.0, 6.1)) * 0.45;
    ground *= 1.0 + near * stroke * 0.42;
    ground += vec3(0.035, 0.028, 0.012) * near * smoothstep(0.35, 0.95, stroke);
  }

  // Inside a listening post the ground is only there to be stood on.
  ground *= 1.0 - 0.8 * uPostStrength;

  // On a stage the estate goes to night but for the clearing.
  float away = distance(vWorld.xz, uStageAt.xz);
  float pool = exp(-away * away / 15.0);
  vec3 lit = ground * (0.09 + 1.25 * pool) + vec3(0.034, 0.026, 0.013) * pool;
  lit *= 1.0 - smoothstep(7.0, 24.0, away) * 0.92;
  ground = mix(ground, lit, uStage);
`;

const MARKER_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uAltitude;
uniform float uStage;
uniform float uPicked;
uniform float uNarrow;
attribute float aWeight;
attribute float aIndex;
attribute float aKind;
varying float vWeight;
varying float vKind;
varying float vPicked;
varying float vAlpha;

${EASING}
${POST_UNIFORMS}
${TOUCH_UNIFORMS}
${POINT_SIZE}

void main(){
  vWeight = aWeight;
  vKind = aKind;
  vPicked = step(abs(uPicked - aIndex), 0.5);
  float others = uPicked < -0.5 ? 1.0 : mix(0.3, 1.0, vPicked);
  vAlpha = easeOutQuart(clamp(uReveal * 1.6 - aIndex * 0.05, 0.0, 1.0)) * others
         * (1.0 - uStage) * (1.0 - uPostStrength);

  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Sized in screen space, not in world units: a map pin keeps its size when you
  // zoom, otherwise it swamps the map at altitude and vanishes up close.
  float screenSize = (0.038 + aWeight * 0.032 + vPicked * 0.02) * uAltitude;
  screenSize *= 1.0 - uNarrow * 0.28 * step(aKind, 1.5);
  gl_PointSize = pointSizeFor(screenSize, mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const MARKER_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uGold;
uniform vec3 uBone;
uniform vec3 uEmber;
varying float vWeight;
varying float vKind;
varying float vPicked;
varying float vAlpha;

float band(float d, float r, float w){ return 1.0 - smoothstep(w * 0.4, w, abs(d - r)); }

void main(){
  // One mark for everything that can be touched: a circle. What differs is
  // only what is written round it.
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  float a = atan(uv.y, uv.x);

  float gate = step(2.5, vKind);
  float house = step(1.5, vKind) * (1.0 - gate);
  float both = 1.0 - step(0.5, vKind);

  float ring = band(d, 0.46, 0.05);
  float core = 1.0 - smoothstep(0.10, 0.19, d);
  float halo = exp(-d * 3.0) * 0.14;

  // A place turns a dial of twenty-four strokes, one an hour: gold for the
  // half a microphone kept, ember for the half a camera did.
  float turn = a + uTime * 0.12;
  float strokes = smoothstep(0.35, 0.8, cos(turn * 24.0)) * band(d, 0.68, 0.10);
  float half0 = smoothstep(-0.25, 0.25, sin(turn));
  vec3 instrument = mix(uEmber, uGold, half0 * both);

  // A gate is a lens: an empty circle with a light running round its rim.
  float runner = pow(0.5 + 0.5 * cos(a - uTime * 0.9 + vWeight * 9.0), 14.0) * band(d, 0.46, 0.09);
  float lens = (1.0 - smoothstep(0.0, 0.46, d)) * 0.16;

  float phase = fract(uTime * 0.32 + vWeight * 3.0);
  float pulse = band(d, 0.46 + phase * 0.5, 0.05) * (1.0 - phase) * 0.5;

  vec3 place = instrument * (ring + strokes * 0.75 + pulse) + mix(uGold, uBone, 0.4) * (core + halo);
  vec3 estate = uBone * (ring + core * 0.8 + pulse * 0.5);
  vec3 door = uBone * (ring * 0.85 + lens + halo * 0.6) + uGold * runner * 1.4;
  vec3 c = place * (1.0 - gate) * (1.0 - house) + estate * house + door * gate;

  c *= vAlpha * (0.72 + vPicked * 0.6);
  if (max(c.r, c.g) < 0.004) discard;
  gl_FragColor = vec4(c, 1.0);
}
`;

const MOTE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uStage;
uniform float uReveal;
uniform float uAltitude;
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
${STATION_FIELD}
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

  vec3 pos = position;
  pos += vec3(cos(angle) * radius, rise * spread * (2.2 + aWeight * 3.4), sin(angle) * radius);
  pos += curlNoise(pos * 0.5 + vec3(0.0, uTime * 0.04, 0.0)) * spread * (0.15 + rise * 0.5);
  pos += touchDisplace(pos, 3.0, 0.5);

  float ripple = rippleField(pos, 6.0, 2.6, 1.2);
  pos.y += ripple * spread * 0.8;

  vec3 guild = uGuildColors[int(aGuild)];
  vColor = guild + vec3(0.3, 0.2, 0.07) * ripple + vec3(0.3) * touchGlow(pos, 3.0);
  vAlpha = sin(life * 3.14159) * (0.10 + aWeight * 0.20) * uReveal * focusFade(aStation)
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

import {
  BufferAttribute,
  BufferGeometry,
  LineSegments,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { ADDITIVE } from '../engine/blending';
import { POINT_SIZE, TOUCH_UNIFORMS } from '../engine/glsl';
import { color, PALETTE } from '../engine/palette';
import { speciesSelection } from '../engine/selection';
import type { FrameContext, Readout } from '../engine/Scene';
import { atlas } from '../data/atlas';
import { basemap, CHATEAU, lonLatToScene, METRES_PER_UNIT } from '../data/basemap';
import { beast, beastSize } from '../data/bestiary';
import { passages } from '../data/passages';
import {
  status,
  type RedbookEntry,
  type StatusSpecies,
  TIER_COLORS,
  TIER_LABELS,
} from '../data/status';
import { ChapterBase, damp, type TouchUniforms } from './ChapterBase';
import { Creature } from './creature';
import { createGround } from './ground';

/** Height of an animal on the estate, in scene units. One unit is thirty metres. */
const STATURE = 8.4;

/** The rest of the national list, ringed far beyond the estate. */
const BOOK_RADIUS = 210;

const TAP_RADIUS = 0.085;

const RESIDENT_SLOTS = 16;

/** Idle seconds before the chapter starts waking its residents itself. */
const SHOWCASE_IDLE = 3.5;
/** Seconds each is awake before the next one stirs. */
const SHOWCASE_HOLD = 7;

interface Resident {
  species: StatusSpecies;
  creature: Creature;
  /** Where it stands: among the posts that recorded it. */
  anchor: Vector3;
  /** Those posts, on the ground. */
  posts: { code: string; position: Vector3 }[];
  tier: number;
}

interface Distant {
  entry: RedbookEntry;
  anchor: Vector3;
  tier: number;
}

/**
 * Chapter VIII — Livre rouge.
 *
 * The protected animals of the estate, standing on the estate.
 *
 * The ground is the ground: the same painted Purcari as Chapter I, the vineyard
 * blocks and the ponds and the château where they are. On it stand the twelve
 * species from both surveys that carry a conservation status, giants in dark
 * bronze, each among the posts that recorded it — the wildcat beside the camera
 * that photographed it, the swan between the four recorders that heard it — and
 * tied to them by a line of light.
 *
 * Bronze is what a protected species is to most people: a name on a monument.
 * Touch one and it wakes. The metal lifts off it from the feet up, a quarter of
 * its marks are flown in from the very posts that found it, and the living
 * animal looks round. Left alone, they wake by themselves, one after another.
 *
 * Far out beyond the estate, on the dark, the rest of Moldova's Red Book waits
 * as a ring of unlit marks — the species the transcription carries that neither
 * instrument found here.
 *
 * The national layer is **partial and the chapter says so on screen**: it is
 * transcribed from the published tables, 39 birds and 14 mammals against the
 * third edition's 62 and 30.
 */
export class StatusScene extends ChapterBase {
  readonly id = 'status' as const;
  readonly look = { exposure: 1.0, bloom: 0.4, grain: 0.022, aberration: 0.7, vignette: 1.0 };

  private readonly uniforms: ReturnType<typeof createUniforms>;
  private readonly residents: Resident[] = [];
  private readonly distant: Distant[] = [];

  private threads!: LineSegments;
  private postMarks!: Points;
  private bookMarks!: Points;

  private selected: number | null = null;
  private selectStrength = 0;
  private flight = 0;

  private readonly labels: NonNullable<Readout['labels']> = [];
  /** Which resident the idle showcase is currently performing. */
  private showcase = -1;
  private showcaseClock = SHOWCASE_HOLD;

  private cachedReadout: Readout;
  private readoutKey = '';
  private readonly probe = new Vector3();

  private readonly estate = new Vector3();
  private narrow = false;
  private clearing = 0;

  constructor() {
    super(44);
    this.interactionPlane.normal.set(0, 1, 0);
    this.interactionPlane.constant = 0;
    this.uniforms = createUniforms(this.touch);

    this.layout();
    this.arrange();
    this.scene.add(
      createGround({ uniforms: this.uniforms, pars: GROUND_PARS, light: GROUND_LIGHT })
    );
    this.threads = this.buildThreads();
    this.postMarks = this.buildPosts();
    this.bookMarks = this.buildBook();
    this.scene.add(this.threads, this.postMarks, this.bookMarks);
    for (const { creature } of this.residents) this.scene.add(creature.object);

    // Low enough to stand among them, high enough to see whose ground it is.
    this.spherical.copy(this.restSpherical);
    this.desired.copy(this.restSpherical);
    this.target.copy(this.estate);
    this.desiredTarget.copy(this.estate);
    this.minPolar = Math.PI * 0.16;
    this.maxPolar = Math.PI * 0.44;
    this.dragSensitivity = 1.9;

    this.cachedReadout = this.overviewReadout();
  }

  // ------------------------------------------------------------------ layout --

  /**
   * Finds each animal its place to stand, for the shape of this screen.
   *
   * Most of the birds were heard at the same two or three recorders, so their
   * real middles coincide and drawing them there draws a heap. What is kept is
   * the order: whoever was found further north stands further back, whoever was
   * found further west stands further left, and the lines of light carry the
   * exact places. The rows narrow toward the visitor because nearer things are
   * larger, and the type and the menu stand on either side of them.
   */
  private arrange(): void {
    const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
    // Five behind, three in front: the back row stands clear above the type.
    const rows = this.narrow ? [3, 3, 3, 3] : [5, 4, 3];
    const deep = this.narrow ? 15 : 17;
    const middle = (posts: Resident['posts']): Vector3 =>
      posts.reduce((sum, post) => sum.add(post.position), new Vector3()).divideScalar(posts.length);
    const found = this.residents.map(resident => ({ resident, at: middle(resident.posts) }));
    found.sort((a, b) => a.at.z - b.at.z || a.at.x - b.at.x);
    let next = 0;
    rows.forEach((size, row) => {
      const line = found.slice(next, next + size).sort((a, b) => a.at.x - b.at.x);
      next += size;
      const gap = this.narrow ? 9.6 : 12.8 - row * 1.3;
      line.forEach(({ resident }, i) => {
        resident.anchor.set(
          chateau.x + (i - (line.length - 1) / 2) * gap,
          0,
          chateau.z + (row - (rows.length - 1) / 2) * deep + (hash(i * 5.1 + row * 2.3) - 0.5) * 3
        );
      });
    });

    this.estate.set(0, 0, 0);
    for (const { anchor, creature } of this.residents) {
      creature.object.position.copy(anchor);
      this.estate.add(anchor);
    }
    this.estate.divideScalar(Math.max(1, this.residents.length));
    this.uniforms.uCentre.value.copy(this.estate);
    this.uniforms.uNarrow.value = this.narrow ? 1 : 0;
    this.residents.forEach(({ anchor, tier }, i) =>
      this.uniforms.uStand.value[i].set(anchor.x, tier, anchor.z)
    );
    if (this.narrow) {
      this.estate.y = -STATURE * 0.6;
      this.restSpherical.set(98, Math.PI * 0.3, 0);
    } else {
      // The type stands at the left, so the company stands a little right.
      this.estate.x -= 3.2;
      this.estate.y = -STATURE * 0.12;
      this.restSpherical.set(64, Math.PI * 0.35, 0);
    }
  }

  resize(width: number, height: number): void {
    super.resize(width, height);
    const narrow = width / height < 0.9;
    if (narrow === this.narrow) return;
    this.narrow = narrow;
    this.arrange();
    this.threads.geometry.dispose();
    (this.threads.material as ShaderMaterial).dispose();
    this.threads.removeFromParent();
    this.threads = this.buildThreads();
    this.scene.add(this.threads);
    this.desired.copy(this.restSpherical);
  }

  private layout(): void {
    const acoustic = new Map(atlas.stations.map(s => [s.code.toUpperCase(), s]));
    const cameras = new Map(passages.cameras.map(c => [c.code.toUpperCase(), c]));

    for (const species of status.species) {
      const posts: { code: string; position: Vector3 }[] = [];
      for (const code of species.stations) {
        const key = code.toUpperCase();
        const place = acoustic.get(key) ?? cameras.get(key);
        if (!place) continue;
        const scene = lonLatToScene(place.lon, place.lat);
        posts.push({ code: key, position: new Vector3(scene.x, 0, scene.z) });
      }
      if (posts.length === 0) continue;

      // Their order of size survives and the distance between them does not: a
      // swan is seven dunlins long, and at true scale one of them is a speck.
      const { height, length } = beastSize(species.scientific);
      const bulk = Math.max(height, length * 0.78);
      const creature = new Creature(species.scientific, {
        size: STATURE * Math.pow(bulk / 0.6, 0.3) * (beast(species.scientific)?.flies ? 0.64 : 1),
        touch: this.touch,
        tint: TIER_COLORS[species.tier],
      });
      creature.setSources(posts.map(post => post.position));

      this.residents.push({
        species,
        creature,
        anchor: new Vector3(),
        posts,
        tier: status.meta.tiers.indexOf(species.tier),
      });
    }

    // The rest of the book, ringed far out on the dark. Worst category nearest
    // the estate, so the ring reads outward as the trouble eases.
    const unfound = status.redbook.filter(e => !e.found);
    unfound.forEach((entry, i) => {
      const angle = (i / unfound.length) * Math.PI * 2 + 0.4;
      const tier = status.meta.tiers.indexOf(entry.category);
      const radius = BOOK_RADIUS + tier * 26;
      this.distant.push({
        entry,
        anchor: new Vector3(
          this.estate.x + Math.cos(angle) * radius,
          14 + hash(i * 3.3) * 24,
          this.estate.z + Math.sin(angle) * radius
        ),
        tier,
      });
    });
  }

  // ------------------------------------------------------------------- build --

  /** A line of light over the ground, from each animal to every post that found it. */
  private buildThreads(): LineSegments {
    const position: number[] = [];
    const along: number[] = [];
    const which: number[] = [];
    const tier: number[] = [];
    const segments = 28;

    this.residents.forEach((resident, index) => {
      for (const post of resident.posts) {
        for (let s = 0; s < segments; s += 1) {
          for (const step of [s, s + 1]) {
            const t = step / segments;
            const dx = post.position.x - resident.anchor.x;
            const dz = post.position.z - resident.anchor.z;
            // An arc as high as it is long, up to a point, so several lines
            // into one post read as several lines.
            position.push(
              resident.anchor.x + dx * t,
              0.15 + Math.sin(t * Math.PI) * Math.min(9, Math.hypot(dx, dz) * 0.22),
              resident.anchor.z + dz * t
            );
            along.push(t);
            which.push(index);
            tier.push(resident.tier);
          }
        }
      }
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
    geometry.setAttribute('aAlong', new BufferAttribute(Float32Array.from(along), 1));
    geometry.setAttribute('aWhich', new BufferAttribute(Float32Array.from(which), 1));
    geometry.setAttribute('aTier', new BufferAttribute(Float32Array.from(tier), 1));

    const lines = new LineSegments(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: THREAD_VERTEX,
        fragmentShader: THREAD_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    lines.frustumCulled = false;
    lines.renderOrder = 1;
    return lines;
  }

  /** The posts themselves, and the château, on the ground. */
  private buildPosts(): Points {
    const position: number[] = [];
    const kind: number[] = [];
    const seen = new Set<string>();

    for (const resident of this.residents) {
      for (const post of resident.posts) {
        if (seen.has(post.code)) continue;
        seen.add(post.code);
        position.push(post.position.x, 0.12, post.position.z);
        kind.push(0);
      }
    }
    const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
    position.push(chateau.x, 0.12, chateau.z);
    kind.push(1);

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
    geometry.setAttribute('aKind', new BufferAttribute(Float32Array.from(kind), 1));

    const cloud = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: POST_VERTEX,
        fragmentShader: POST_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    cloud.frustumCulled = false;
    cloud.renderOrder = 2;
    return cloud;
  }

  /** The rest of the national list, out on the dark. */
  private buildBook(): Points {
    const position: number[] = [];
    const tier: number[] = [];
    for (const mark of this.distant) {
      position.push(mark.anchor.x, mark.anchor.y, mark.anchor.z);
      tier.push(mark.tier);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3));
    geometry.setAttribute('aTier', new BufferAttribute(Float32Array.from(tier), 1));

    const cloud = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: BOOK_VERTEX,
        fragmentShader: BOOK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        ...ADDITIVE,
      })
    );
    cloud.frustumCulled = false;
    cloud.renderOrder = 2;
    return cloud;
  }

  // ------------------------------------------------------------------ update --

  enter(): void {
    super.enter();
    this.uniforms.uReveal.value = 0;
    this.selectStrength = 0;
    this.flight = 0;
    this.readoutKey = '';
    this.desired.copy(this.restSpherical);
    this.desired.radius *= 1.35;

    this.showcase = -1;
    this.showcaseClock = SHOWCASE_HOLD * 0.9;

    const carried = speciesSelection.name;
    for (const { creature } of this.residents) creature.cut(1, 0);
    const index = carried ? this.residents.findIndex(r => r.species.fr === carried) : -1;
    this.selected = index >= 0 ? index : null;
  }

  update(ctx: FrameContext): void {
    this.syncTouchUniforms(ctx);
    this.uniforms.uTime.value = ctx.time;
    this.uniforms.uReveal.value = damp(this.uniforms.uReveal.value, 1, 0.8, ctx.delta);

    for (const tap of ctx.pointer.consumeTaps()) {
      const hit = this.pick(tap.ndc.x, tap.ndc.y);
      this.selected = hit === this.selected ? null : hit;
      const held =
        this.selected !== null && this.selected < this.residents.length
          ? this.residents[this.selected].species.fr
          : null;
      speciesSelection.set(held);
    }

    // Untouched, the chapter wakes its own residents: a wall panel has to make
    // the argument without a visitor's finger.
    if (this.selected === null && ctx.pointer.idleTime > SHOWCASE_IDLE) {
      this.showcaseClock += ctx.delta;
      if (this.showcaseClock >= SHOWCASE_HOLD) {
        this.showcaseClock = 0;
        // Five along rather than one, so the next is across the field from the
        // last. Five and twelve share no factor: everyone gets a turn.
        this.showcase = (this.showcase + 5) % this.residents.length;
      }
    } else if (this.selected !== null) {
      this.showcase = -1;
      this.showcaseClock = SHOWCASE_HOLD * 0.6;
    }

    const wakes = this.uniforms.uWake.value;
    const near = this.narrow ? 40 : 31;
    // Measured from where the camera is going to rest, plus the animal's own room.
    this.clearing = near + 4.5;
    this.residents.forEach(({ creature }, i) => {
      const held = i === this.selected;
      const awake = held || (this.selected === null && i === this.showcase);
      creature.wake = awake ? 1 : 0;
      // Whoever stands between the visitor and the one that was touched goes
      // back to its own evidence until it is let go of.
      const inTheWay =
        this.selected !== null &&
        !held &&
        this.camera.position.distanceTo(creature.object.position) < this.clearing;
      creature.form = inTheWay ? 0 : 1;
      creature.formSeconds = 1.5;
      creature.light = this.selected === null || held ? 1 : 0.35;
      // Held, it stops turning to face the visitor and lets the visitor walk
      // round it instead: a drag turns the camera, and there is a far side.
      if (!held) creature.face(this.camera, ctx.time, ctx.delta, 0.3);
      creature.update(ctx.time, ctx.delta);
      wakes[i] = damp(wakes[i], awake ? 1 : 0, 2.2, ctx.delta);
    });

    this.selectStrength = damp(this.selectStrength, this.selected === null ? 0 : 1, 2.6, ctx.delta);
    this.uniforms.uSelected.value = this.selected ?? -1;
    this.uniforms.uSelectStrength.value = this.selectStrength;

    if (this.selected !== null && this.selected < this.residents.length) {
      const resident = this.residents[this.selected];
      this.desiredTarget.copy(resident.anchor).setY(resident.creature.height * 0.5);
      // Beside the type on the wall, above it on a phone.
      const across = near * Math.tan((this.camera.fov * Math.PI) / 360);
      if (this.narrow) this.desiredTarget.y -= across * 0.22;
      else {
        this.desiredTarget.x -= Math.cos(this.spherical.theta) * across * 0.12;
        this.desiredTarget.z += Math.sin(this.spherical.theta) * across * 0.12;
      }
      this.desired.radius = damp(this.desired.radius, near, 1.6, ctx.delta);
      this.desired.phi = damp(this.desired.phi, Math.PI * 0.43, 1.6, ctx.delta);
      this.recentres = false;
    } else {
      this.desiredTarget.copy(this.estate);
      this.recentres = true;
    }

    this.flight = Math.min(1, this.flight + ctx.delta / 4);
    const landed = 1 - Math.pow(1 - this.flight, 3);
    if (this.selected === null) {
      this.desired.phi = damp(
        this.desired.phi,
        this.restSpherical.phi - (1 - landed) * 0.22,
        1.8,
        ctx.delta
      );
    }

    // A slow drift from side to side. A full turn would carry the company
    // behind the type and show everyone from the back.
    this.idleSpin = this.selected === null ? Math.cos(ctx.time * 0.14) * 0.045 : 0;
    this.updateCameraRig(ctx);
    this.updateLabels(ctx.aspect);
    this.refreshReadout();
  }

  /** The animals first, then the far ring — a near animal always wins a tap. */
  private pick(ndcX: number, ndcY: number): number | null {
    let best: number | null = null;
    let bestDistance = 1.15;
    this.residents.forEach(({ creature }, i) => {
      const distance = creature.hit(ndcX, ndcY, this.camera);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    });
    if (best !== null) return best;

    bestDistance = TAP_RADIUS;
    this.distant.forEach((mark, i) => {
      this.probe.copy(mark.anchor).project(this.camera);
      if (this.probe.z > 1) return;
      const distance = Math.hypot(this.probe.x - ndcX, this.probe.y - ndcY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = this.residents.length + i;
      }
    });
    return best;
  }

  /** Every animal's name at its feet; the held one's is already the title. */
  private updateLabels(aspect: number): void {
    this.labels.length = 0;
    if (this.selected !== null || this.uniforms.uReveal.value < 0.6) return;
    this.residents.forEach(({ species, anchor }, i) => {
      // A phone has room for one name at a time: whoever is awake.
      if (aspect < 0.9 && i !== this.showcase) return;
      this.probe.copy(anchor).project(this.camera);
      if (this.probe.z > 1 || Math.abs(this.probe.x) > 1 || Math.abs(this.probe.y) > 1) return;
      this.labels.push({
        text: species.fr,
        x: (this.probe.x + 1) / 2,
        y: (1 - this.probe.y) / 2 + 0.02,
        strong: true,
      });
    });
  }

  // ----------------------------------------------------------------- readout --

  private refreshReadout(): void {
    const key = this.selected === null ? 'estate' : `sel-${this.selected}`;
    if (key !== this.readoutKey) {
      this.readoutKey = key;
      this.cachedReadout =
        this.selected === null
          ? this.overviewReadout()
          : this.selected < this.residents.length
            ? this.residentReadout(this.selected)
            : this.bookReadout(this.selected - this.residents.length);
    }
    this.cachedReadout.labels = this.labels;
  }

  private frame(): Readout {
    return {
      legend: status.meta.tiers.map(tier => ({
        label: TIER_LABELS[tier],
        color: TIER_COLORS[tier],
      })),
      source: `Cartea Roșie a Republicii Moldova · Liste rouge UICN · Every1Counts & BirdNET · imagerie ${basemap.attribution}`,
    };
  }

  private overviewReadout(): Readout {
    const national = status.meta.national;
    return {
      ...this.frame(),
      eyebrow: 'Chapitre VIII',
      title: 'Livre rouge',
      body: 'Douze animaux protégés, trouvés sur ce domaine. Touchez-en un : il se réveille, fait de ses propres traces.',
      stats: [
        { label: 'Espèces protégées ici', value: String(this.residents.length) },
        { label: 'Du livre national', value: `${national.found} / ${national.listed}` },
        {
          label: 'Postes concernés',
          value: String(new Set(this.residents.flatMap(r => r.posts.map(p => p.code))).size),
        },
        { label: 'Domaine', value: `${CHATEAU.founded}` },
      ],
      accent: PALETTE.gold,
    };
  }

  /** Whose list it is on and how badly, then who it is, then four numbers. */
  private residentReadout(index: number): Readout {
    const { species, posts } = this.residents[index];
    return {
      ...this.frame(),
      eyebrow: `${species.national ? 'Livre rouge de Moldavie' : 'Liste rouge mondiale'} · ${TIER_LABELS[species.tier]}`,
      title: species.fr,
      body: `${species.scientific}.`,
      stats: [
        {
          label: species.survey === 'camera' ? 'Passages' : 'Détections',
          value: String(species.count),
        },
        { label: species.survey === 'camera' ? 'Pièges' : 'Postes', value: String(posts.length) },
        { label: 'Distance au château', value: `${Math.round(this.distanceToChateau(index))} m` },
        { label: 'La nuit', value: `${Math.round(species.nocturnality * 100)} %` },
      ],
      accent: TIER_COLORS[species.tier],
    };
  }

  /** Metres from the château to the nearest post that recorded it. */
  private distanceToChateau(index: number): number {
    const chateau = lonLatToScene(CHATEAU.lon, CHATEAU.lat);
    return Math.min(
      ...this.residents[index].posts.map(
        post =>
          Math.hypot(post.position.x - chateau.x, post.position.z - chateau.z) * METRES_PER_UNIT
      )
    );
  }

  private bookReadout(index: number): Readout {
    const entry = this.distant[index].entry;
    const name = entry.fr ?? entry.scientific;
    return {
      ...this.frame(),
      eyebrow: `${TIER_LABELS[entry.category]} · ${entry.accepted ?? entry.scientific}`,
      title: name,
      body:
        `${entry.ro}, dans le Livre rouge de la République de Moldova. ` +
        `Aire connue en Moldavie : ${entry.whereFr ?? entry.where}. ` +
        'Ni les micros ni les pièges photo ne l’ont trouvée sur le domaine. ' +
        'Le livre transcrit ici compte 39 oiseaux et 14 mammifères, contre 62 et 30 dans la ' +
        'troisième édition — ce cercle est plus court que la liste réelle.',
      stats: [
        { label: 'Catégorie', value: entry.category },
        { label: 'Groupe', value: entry.kind === 'mammal' ? 'Mammifère' : 'Oiseau' },
        { label: 'À Purcari', value: 'non trouvée' },
      ],
      accent: TIER_COLORS[entry.category],
    };
  }

  readout(): Readout {
    return this.cachedReadout;
  }
}

function createUniforms(touch: TouchUniforms) {
  return {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uSelected: { value: -1 },
    uSelectStrength: { value: 0 },
    uNarrow: { value: 0 },
    uStand: { value: Array.from({ length: RESIDENT_SLOTS }, () => new Vector3(9999, 0, 9999)) },
    uWake: { value: Array.from({ length: RESIDENT_SLOTS }, () => 0) },
    uTierColors: { value: status.meta.tiers.map(tier => color(TIER_COLORS[tier])) },
    uGold: { value: color(PALETTE.gold) },
    uBone: { value: color(PALETTE.bone) },
    uMist: { value: color(PALETTE.mist) },
    uCentre: { value: new Vector3() },
    ...touch,
  };
}

function hash(n: number): number {
  const s = Math.sin(n) * 43758.5453;
  return s - Math.floor(s);
}

// ------------------------------------------------------------------ shaders --

const SELECTION = /* glsl */ `
uniform float uSelected;
uniform float uSelectStrength;
float isSelected(float index){
  return uSelected < -0.5 ? 0.0 : step(abs(uSelected - index), 0.5);
}
`;

const GROUND_PARS = /* glsl */ `
uniform vec3 uCentre;
uniform vec3 uStand[16];
uniform float uWake[16];
uniform vec3 uTierColors[TIER_COUNT];
uniform float uTime;
uniform float uSelectStrength;
`.replace('TIER_COUNT', String(status.meta.tiers.length));

const GROUND_LIGHT = /* glsl */ `
  // Away into the dark well before the imagery ends, so the estate is an island
  // of ground under a night sky and never a photograph with a cut edge.
  float away = distance(vWorld.xz, uCentre.xz);
  float edge = 1.0 - smoothstep(24.0, 78.0, away);

  // Night on the estate, and a lamp set down beside each of them. The circle
  // round the feet is the circle from the map: it is what can be touched, and
  // its colour is how close the animal is to being gone.
  vec3 night = mix(vec3(dot(ground, vec3(0.3, 0.6, 0.1))), ground, 0.7) * vec3(0.24, 0.25, 0.36);
  float lamp = 0.0;
  vec3 rings = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    float r = distance(vWorld.xz, uStand[i].xz);
    if (r > 14.0) continue;
    float woke = uWake[i];
    lamp += exp(-r * r / 15.0) * (0.55 + woke * 0.55) * (1.0 - uSelectStrength * (1.0 - woke) * 0.8);
    float swell = 4.7 + 0.10 * sin(uTime * 0.9 + float(i) * 1.7);
    float px = fwidth(r);
    float line = 1.0 - smoothstep(0.05, 0.05 + px * 1.6, abs(r - swell));
    vec3 tint = uTierColors[int(uStand[i].y + 0.5)];
    rings += tint * (line * 0.42 + smoothstep(swell - 1.6, swell, r) * step(r, swell) * 0.07)
           * (1.0 - uSelectStrength * (1.0 - woke) * 0.75);
  }
  ground = (night + ground * vec3(1.05, 0.95, 0.8) * min(lamp, 1.1) + rings) * edge;
`;

const THREAD_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform float uWake[16];
uniform vec3 uTierColors[4];
uniform vec3 uMist;
attribute float aAlong;
attribute float aWhich;
attribute float aTier;
varying vec3 vColor;
varying float vAlpha;
varying float vAlong;
varying float vSelected;

${SELECTION}

void main(){
  vSelected = isSelected(aWhich) * uSelectStrength;
  vAlong = aAlong;
  float birth = uWake[int(aWhich + 0.5)];
  vColor = mix(uMist, uTierColors[int(aTier)], 0.4 + vSelected * 0.5 + birth * 0.3);
  // At rest a slow pulse runs down toward the post — the link is a direction.
  // While the animal is being born the thread reverses and hurries: the
  // evidence is streaming up it, and the line carries the same traffic.
  float pulse = exp(-pow(fract(aAlong - uTime * 0.16) - 0.5, 2.0) * 30.0) * (1.0 - birth);
  float rush = exp(-pow(fract(aAlong + uTime * 0.55) - 0.5, 2.0) * 22.0) * birth;
  vAlpha = uReveal * (0.1 + pulse * 0.3 + rush * 0.55 + vSelected * 0.5 + birth * 0.12)
         * mix(1.0, 0.25, uSelectStrength * (1.0 - vSelected));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const THREAD_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vAlong;
void main(){
  float taper = 0.35 + 0.65 * sin(vAlong * 3.14159);
  float a = vAlpha * taper;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor * a, a);
}
`;

const POST_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform vec3 uGold;
uniform vec3 uBone;
attribute float aKind;
varying vec3 vColor;
varying float vAlpha;

${TOUCH_UNIFORMS}
${POINT_SIZE}

void main(){
  vColor = mix(uGold, uBone, aKind);
  float beat = 0.75 + 0.25 * sin(uTime * 1.3 + aKind * 2.0);
  vAlpha = uReveal * (0.5 + aKind * 0.35) * beat;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = pointSizeFor(mix(1.1, 1.7, aKind), mv.z);
  gl_Position = projectionMatrix * mv;
  // A flat sprite standing in the ground would be buried to the waist, so its
  // depth is taken a little nearer the visitor than its place is.
  vec4 nearer = projectionMatrix * vec4(mv.xy, mv.z + 2.5, 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}
`;

const POST_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  // A ring on the ground, not a blob: this is a place, not a reading.
  float ring = 1.0 - smoothstep(0.06, 0.16, abs(d - 0.66));
  float core = (1.0 - smoothstep(0.0, 0.3, d)) * 0.6;
  float a = (ring + core) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, a);
}
`;

const BOOK_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uReveal;
uniform vec3 uTierColors[4];
attribute float aTier;
varying vec3 vColor;
varying float vAlpha;

${TOUCH_UNIFORMS}
${POINT_SIZE}

void main(){
  vColor = uTierColors[int(aTier)];
  vAlpha = uReveal * (0.3 + 0.14 * sin(uTime * 0.5 + position.x * 0.2));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = pointSizeFor(0.42, mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const BOOK_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  float core = 1.0 - smoothstep(0.0, 0.6, d);
  float a = core * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, a);
}
`;

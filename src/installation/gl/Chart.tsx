/**
 * «Карта»: the same ground a second time, as a model on a table. Every zone is made of its
 * own stuff, and one that is asked about stands up out of the rest. It comes in from the
 * edges while the living valley draws back to the château, and that is all there is between
 * the two scenes.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CanvasTexture,
  Color,
  Group,
  MathUtils,
  Mesh,
  PlaneGeometry,
  Points,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  Vector4,
  type BufferGeometry,
  type PerspectiveCamera,
} from 'three';
import photoUrl from '../assets/valley.jpg';
import { door, insist } from '../arrive';
import type { Archive } from '../data';
import { MODEL } from '../layouts';
import { EARSHOT, PLINTH, STATIONS, ZONES } from '../zones';
import { INK } from '../theme';
import type { World } from '../world';
import type { FieldControls } from './ParticleField';
import { sowBeads } from './beads';
import { beadMaterial, groundMaterial, heightMaterials } from './ground';
import { buildRelief } from './relief';
import { buildBase, layTiles } from './slab';
import { valleyLeft } from './routes';
import { tableMaterial } from './table';
import { RAISED, buildVials } from './vials';
import { SUNWARD, drawWindow } from './window';

/** Width a road is drawn at, metres, by what it is. */
const ROAD: Record<string, number> = { primary: 26, secondary: 24, tertiary: 20, residential: 13 };

/** The roads and tracks of the place, white on black. */
function drawRoads(archive: Archive, width: number): Texture {
  const { projection: p, landscape } = archive;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * p.extent.depth) / p.extent.width);
  const x = canvas.getContext('2d');
  if (x) {
    const each = width / p.extent.width;
    x.fillStyle = '#000';
    x.fillRect(0, 0, canvas.width, canvas.height);
    x.lineCap = 'round';
    x.lineJoin = 'round';
    for (const road of landscape?.roads ?? []) {
      const wide = ROAD[road.kind ?? ''] ?? 8;
      x.strokeStyle = `rgba(255,255,255,${wide > 10 ? 1 : 0.62})`;
      x.lineWidth = Math.max(1.2, p.metresToUnits(wide) * each);
      x.beginPath();
      road.pts.forEach(([lat, lng], i) => {
        const [a, b] = p.project(lat, lng);
        const [u, v] = [canvas.width / 2 + a * each, canvas.height / 2 + b * each];
        if (i) x.lineTo(u, v);
        else x.moveTo(u, v);
      });
      x.stroke();
    }
  }
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.anisotropy = 8;
  return map;
}

export function Chart({
  archive,
  world,
  controls,
  fine,
}: {
  archive: Archive;
  world: World;
  controls: React.MutableRefObject<FieldControls>;
  /** Everything as densely as it can stand. */
  fine: boolean;
}) {
  const set = useMemo(() => {
    const p = archive.projection;
    const half = new Vector3(p.extent.width / 2, p.extent.depth / 2, PLINTH);
    const key = SUNWARD;
    const photo = new Texture();
    const uniforms = {
      uTime: { value: 0 },
      /** Middle of what is left of the living valley, and how far it still reaches. */
      uLeft: { value: new Vector3(MODEL.x, MODEL.z, 0) },
      uLift: { value: ZONES.map(() => 0) },
      uAsked: { value: 0 },
      uKey: { value: key },
      uHalf: { value: half },
      /** Metres to a unit of height, and the height of the lowest ground above the sea. */
      uRise: { value: new Vector3(1 / (p.scale * 3), archive.landscape?.terrain?.min ?? 0, 0) },
      uKm: { value: p.metresToUnits(1000) },
      uEar: { value: p.metresToUnits(EARSHOT) },
      /** The picture from orbit, the roads, and the light worked out for all of it. */
      uPhoto: { value: photo },
      uRoads: { value: drawRoads(archive, fine ? 2048 : 1024) },
      uLight: { value: null as Texture | null },
      uKnown: { value: 0 },
      /** The sun through the window, as it falls on the table. */
      uPanes: { value: drawWindow(fine ? 1024 : 512, [key.x, key.z]) },
      /** The lamp in the visitor's hand: where, and how bright. */
      uHand: { value: new Vector4(0, 6, 0, 0) },
      /** Pixels to a unit at a distance of one. */
      uLens: { value: 1000 },
      uStations: {
        value: Array.from({ length: STATIONS }, (_, i) => {
          const s = archive.stations[i];
          if (!s) return new Vector4(0, 0, -1, 0);
          const [x, z] = p.project(s.lat, s.lng);
          return new Vector4(x, z, s.status === 'active' ? 0 : s.status === 'moved' ? 1 : 2, 0);
        }),
      },
      /** Where the tubes of the stations stand and how much of each is there, and how high it is filled. */
      uStands: {
        value: Array.from({ length: STATIONS }, (_, i) => {
          const s = archive.stations[i];
          if (!s) return new Vector4(0, 0, 0, 0);
          const [x, z] = p.project(s.lat, s.lng);
          return new Vector4(x, p.groundAt(x, z), z, 0);
        }),
      },
      uFull: { value: Array.from({ length: STATIONS }, () => 0) },
      /** How much of the desk under the map there is. */
      uDesk: { value: 0 },
      uLost: { value: new Color(INK.doubt) },
      uMoved: { value: new Color(INK.amber) },
    };
    const width = fine ? 1536 : 896;
    const wear = { ground: groundMaterial(uniforms), beads: beadMaterial(uniforms) };
    const desk = new Mesh(
      new PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
      tableMaterial(uniforms)
    );
    desk.position.y = -PLINTH - 0.02;
    desk.renderOrder = -50;
    const vials = buildVials(archive, uniforms);
    vials.full.forEach((full, i) => {
      uniforms.uFull.value[i] = full;
    });
    const plain = heightMaterials(uniforms, width);
    const relief = buildRelief(half, key, width, photo);
    uniforms.uLight.value = relief.light;
    const group = new Group();
    group.userData.lit = false;
    group.add(desk, vials.mesh);
    const lay = (geometry: BufferGeometry) => {
      for (const [material, into] of [
        [wear.ground, group],
        [plain.ground, relief.heights],
      ] as const) {
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        into.add(mesh);
      }
    };
    const stand = (geometry: BufferGeometry) => {
      for (const [material, into] of [
        [wear.beads, group],
        [plain.beads, relief.heights],
      ] as const) {
        const points = new Points(geometry, material);
        points.frustumCulled = false;
        into.add(points);
      }
    };
    const land = archive.landscape?.terrain;
    const tiles = land ? layTiles(archive) : null;
    const beads = land ? sowBeads(archive, fine) : null;
    if (tiles) lay(buildBase(archive));
    let laid = !tiles;
    /** Goes on laying for so many milliseconds; false when there is nothing more to lay. */
    const build = (ms: number) => {
      const until = performance.now() + ms;
      while (!laid && performance.now() < until) {
        const tile = tiles?.next();
        if (tile && !tile.done) {
          if (tile.value) lay(tile.value);
          continue;
        }
        const ball = beads?.next();
        if (!ball || ball.done) laid = true;
        else if (ball.value) stand(ball.value);
      }
      return !laid;
    };
    group.visible = false;
    return {
      group,
      uniforms,
      desk,
      vials,
      wear,
      plain,
      relief,
      photo,
      build,
      seen: false,
      lit: false,
    };
  }, [archive, fine]);

  useEffect(() => {
    let gone = false;
    const { photo } = set;
    const come = () => {
      if (!gone) set.seen = true;
    };
    door
      .passed()
      .then(() => insist(() => new TextureLoader().loadAsync(photoUrl)))
      .then(t => {
        photo.image = t.image;
        photo.colorSpace = SRGBColorSpace;
        photo.flipY = false;
        photo.anisotropy = 8;
        photo.needsUpdate = true;
        come();
      }, come);
    return () => {
      gone = true;
    };
  }, [set]);

  // Between the frames, while the visitor is still at the door or at the château.
  useEffect(() => {
    let timer = 0;
    const more = () => {
      if (set.build(5)) timer = window.setTimeout(more, 24);
    };
    timer = window.setTimeout(more, 1200);
    return () => window.clearTimeout(timer);
  }, [set]);

  useEffect(
    () => () => {
      set.group.traverse(o => (o as Mesh).geometry?.dispose());
      for (const m of [set.wear, set.plain]) {
        m.ground.dispose();
        m.beads.dispose();
      }
      set.desk.material.dispose();
      set.vials.mesh.material.dispose();
      set.relief.dispose();
      set.photo.dispose();
      set.uniforms.uRoads.value.dispose();
      set.uniforms.uPanes.value.dispose();
    },
    [set]
  );

  const canvas = useThree(s => s.gl.domElement);
  useEffect(() => {
    const again = () => {
      set.relief.again();
      set.lit = false;
    };
    canvas.addEventListener('webglcontextrestored', again);
    return () => canvas.removeEventListener('webglcontextrestored', again);
  }, [canvas, set]);

  useFrame(({ gl, camera, size, viewport }, delta) => {
    set.group.visible = world.chart > 0.001;
    // Whoever is here before it is laid waits for the rest of it once.
    if (set.group.visible) set.build(Infinity);
    const { uniforms: u } = set;
    // The light is worked out as soon as there is something for it to fall on.
    if (!set.lit && set.seen && !set.build(0)) set.lit = !set.relief.step(gl);
    const shown = set.group.visible;
    if (set.lit) u.uKnown.value = shown ? Math.min(1, u.uKnown.value + delta * 1.5) : 1;
    if (!shown) return;
    const lens = (camera as PerspectiveCamera).projectionMatrix.elements[5];
    u.uLens.value = (size.height * viewport.dpr * lens) / 2;
    const c = controls.current;
    u.uTime.value = world.time;
    const left = valleyLeft(world);
    u.uDesk.value = MathUtils.smoothstep(world.chart, 0.35, 0.95);
    u.uLeft.value.z = world.chart >= 1 ? 0 : Math.max(0.001, left);
    const ease = 1 - Math.exp(-delta * 6);
    // The lamp follows the hand over the hills.
    const { pointer, pointerStrength } = c;
    const hand = u.uHand.value;
    const near = 1 - Math.exp(-delta * 9);
    hand.x += (pointer.x - hand.x) * near;
    hand.z += (pointer.z - hand.z) * near;
    hand.y += (archive.projection.groundAt(hand.x, hand.z) + 2.6 - hand.y) * near;
    hand.w += (pointerStrength - hand.w) * near;
    const asked = c.zone >= 0 ? c.zone : c.zoneOver;
    ZONES.forEach((_z, i) => {
      const goal = i === asked ? (c.zone >= 0 ? 1 : 0.55) : 0;
      u.uLift.value[i] += (goal - u.uLift.value[i]) * ease;
    });
    u.uAsked.value += ((c.zone >= 0 ? 1 : asked >= 0 ? 0.45 : 0) - u.uAsked.value) * ease;
    archive.stations.forEach((s, i) => {
      const goal = c.ears[i] ?? (s.total ? 1 : 0);
      const at = u.uStations.value[i];
      at.w += (goal - at.w) * ease;
      // A tube is set down when the ground under it has come into its place.
      const stand = u.uStands.value[i];
      const clear = Math.hypot(stand.x - u.uLeft.value.x, stand.z - u.uLeft.value.y) - left;
      stand.w = world.chart >= 1 ? 1 : u.uDesk.value * MathUtils.smoothstep(clear, 0, 9);
      c.raised[i] = u.uLift.value[set.vials.zones[i]] * RAISED;
    });
  });

  return <primitive object={set.group} />;
}

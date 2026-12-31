/**
 * «Карта»: the same ground a second time, as a table of inlaid stone. Zones are stones,
 * parcels are tiles in gold, and a zone that is asked about stands up out of the rest.
 * It comes in from the edges while the living valley draws back to the château, and
 * that is all there is between the two scenes.
 */

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  ShaderMaterial,
  Vector3,
  Vector4,
  type BufferGeometry,
} from 'three';
import type { Archive } from '../data';
import { MODEL } from '../layouts';
import { EARSHOT, PLINTH, ZONES } from '../zones';
import { INK } from '../theme';
import type { World } from '../world';
import type { FieldControls } from './ParticleField';
import { WIRE, buildBase, layTiles } from './slab';
import { valleyLeft } from './routes';

const NOISE = /* glsl */ `
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p){
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; }
    return s;
  }`;

const STATIONS = 10;

export function Chart({
  archive,
  world,
  controls,
}: {
  archive: Archive;
  world: World;
  controls: React.MutableRefObject<FieldControls>;
}) {
  const set = useMemo(() => {
    const p = archive.projection;
    const uniforms = {
      uTime: { value: 0 },
      /** Middle of what is left of the living valley, and how far it still reaches. */
      uLeft: { value: new Vector3(MODEL.x, MODEL.z, 0) },
      uLift: { value: ZONES.map(() => 0) },
      uAsked: { value: 0 },
      uKey: { value: new Vector3(-0.66, 0.5, -0.56).normalize() },
      uHalf: { value: new Vector3(p.extent.width / 2, p.extent.depth / 2, PLINTH) },
      /** Metres to a unit of height, and the height of the lowest ground above the sea. */
      uRise: { value: new Vector3(1 / (p.scale * 3), archive.landscape?.terrain?.min ?? 0, 0) },
      uKm: { value: p.metresToUnits(1000) },
      uEar: { value: p.metresToUnits(EARSHOT) },
      uStations: {
        value: Array.from({ length: STATIONS }, (_, i) => {
          const s = archive.stations[i];
          if (!s) return new Vector4(0, 0, -1, 0);
          const [x, z] = p.project(s.lat, s.lng);
          return new Vector4(x, z, s.status === 'active' ? 0 : s.status === 'moved' ? 1 : 2, 0);
        }),
      },
      uLost: { value: new Color(INK.doubt) },
      uMoved: { value: new Color(INK.amber) },
    };
    const material = new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      alphaToCoverage: true,
      vertexShader: /* glsl */ `
        attribute vec4 aSpot, aGrain;
        uniform vec3 uLeft;
        uniform float uLift[6];
        varying vec3 vAt, vN, vW;
        varying vec4 vSpot, vGrain;
        varying float vUp, vCome;
        void main(){
          vAt = position; vN = normal; vSpot = aSpot; vGrain = aGrain;
          vec3 p = position;
          vUp = 0.0; vCome = 1.0;
          if (aSpot.w > -0.5) {
            // A tile comes down into its place as soon as the valley has left it; one too
            // wide for that is unrolled after it.
            bool wide = fract(aSpot.w) > 0.25;
            vec2 mid = wide ? p.xz : aSpot.xy;
            float late = wide ? 0.12 : aSpot.z * 0.25;
            float come = clamp((distance(mid, uLeft.xy) - uLeft.z) / 15.0 + 0.25 - late, 0.0, 1.0);
            vCome = come;
            float set = 1.0 - (1.0 - come) * (1.0 - come);
            p.xz = mix(mid, p.xz, step(0.001, come) * (0.35 + 0.65 * set));
            p.y += (1.0 - set) * (wide ? 3.0 : 9.0);
            vUp = uLift[int(aSpot.w + 0.1)];
            // Its sides stay on the ground, so that it stands and does not hang.
            float foot = step(0.5, aGrain.z) * step(aGrain.z, 1.5) * aGrain.w;
            p.y += vUp * (1.25 + (wide ? 0.0 : 0.6) * sin(aSpot.z * 40.0)) * (1.0 - foot);
          }
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLeft, uKey, uHalf, uRise, uLost, uMoved;
        uniform float uTime, uAsked, uKm, uEar;
        uniform vec4 uStations[${STATIONS}];
        varying vec3 vAt, vN, vW;
        varying vec4 vSpot, vGrain;
        varying float vUp, vCome;
        ${NOISE}
        const vec3 GOLD = vec3(1.0, 0.66, 0.27);
        // A line of a width in pixels, wherever it runs.
        float line(float x, float w){ return 1.0 - smoothstep(w - 0.6, w + 0.6, abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-5)); }
        void main(){
          float away = distance(vAt.xz, uLeft.xy) - uLeft.z;
          bool table = vSpot.w < -0.5;
          if (uLeft.z > 0.0 && (table ? away : vCome - 0.002) < 0.0) discard;
          float part = vGrain.z;
          // The wire is never thinner than the eye can follow, and fades at its edge.
          float cover = 1.0;
          if (part > 1.5 && part < 2.5) {
            float px = max(fwidth(vGrain.w), 1e-5);
            cover = clamp((max(${WIRE.toFixed(2)}, px * 1.1) - vGrain.w) / px + 0.5, 0.0, 1.0);
            if (cover < 0.04) discard;
          }
          vec2 q = vAt.xz;
          vec3 n = vN;
          vec3 toEye = normalize(cameraPosition - vW);
          float metres = vAt.y * uRise.x + uRise.y;
          float slope = length(vN.xz);
          vec3 stone;
          float polish = 1.0, metal = 0.0;
          vec3 own = vec3(0.0);
          float seed = vSpot.z;
          if (table) {
            float grain = noise(q * 9.0) * 0.5 + noise(q * 23.0) * 0.5;
            stone = vec3(0.017, 0.018, 0.024) * (0.7 + 0.7 * grain) + vec3(0.02, 0.018, 0.022) * smoothstep(0.62, 0.8, fbm(q * 0.6));
            polish = 0.55;
            if (part < 0.5) {
              // Its contours: every ten metres, and every fifty heavier. On the flood plain
              // a contour is a puddle and says nothing.
              float steep = smoothstep(0.012, 0.05, slope);
              float ten = metres / 10.0, fifty = metres / 50.0;
              float fine = line(ten, 0.55) * 0.5;
              float bold = line(fifty, 1.1);
              metal = max(fine, bold) * steep;
              float frame = min(uHalf.x - abs(q.x), uHalf.y - abs(q.y));
              metal = max(metal, step(frame, 0.3));
            } else {
              float down = vAt.y + uHalf.z;
              // Its cut side is layered, as the loess and limestone under the vines are.
              float bed = fbm(vec2((q.x + q.y) * 0.12, vAt.y * 0.9));
              stone = mix(vec3(0.07, 0.06, 0.066), vec3(0.42, 0.33, 0.26), smoothstep(0.3, 0.75, bed));
              stone *= 0.7 + 0.6 * noise(vec2((q.x + q.y) * 0.5, vAt.y * 7.0));
              // A kilometre let into the southern edge, in quarters.
              if (vN.z > 0.5) {
                float x = q.x + uHalf.x - 3.0;
                float bar = step(0.0, x) * step(x, uKm) * step(abs(down - 2.0), 0.16);
                float quarter = mod(floor(x / uKm * 4.0), 2.0);
                float ends = step(min(min(abs(x), abs(x - uKm)), abs(x - uKm * 0.5)), 0.09) * step(abs(down - 2.0), 0.5);
                metal = max(ends, bar * (1.0 - quarter * 0.8));
              }
              metal = max(metal, step(down, 0.22));
            }
          } else {
            vec2 along = vGrain.xy, across = vec2(-along.y, along.x);
            vec2 r = part > 1.5 && part < 2.5 ? q : vec2(dot(q, along), dot(q, across));
            float zone = floor(vSpot.w + 0.1);
            vec2 o = q + seed * 41.0;
            if (zone < 0.5) {
              // Amethyst, cut in rows as the vines are planted.
              float f = fbm(o * 0.7 + fbm(o * 1.3) * 1.6);
              stone = mix(vec3(0.05, 0.012, 0.09), vec3(0.27, 0.095, 0.36), smoothstep(0.28, 0.7, f));
              stone = mix(stone, vec3(0.6, 0.46, 0.68), (1.0 - smoothstep(0.0, 0.035, abs(f - 0.52))) * 0.3);
              float w = r.y / 0.44, fw = fwidth(w);
              float row = smoothstep(0.5, 0.12, abs(fract(w) - 0.5));
              stone *= mix(1.0, 0.5 + 0.75 * row, (1.0 - smoothstep(0.35, 0.9, fw)) * (part < 0.5 ? 1.0 : 0.0));
            } else if (zone < 1.5) {
              // Tiger's eye: silk laid across, and a gleam that walks over it with the eye.
              float bend = fbm(r * vec2(0.07, 0.11) + seed * 17.0) * 7.0;
              float silk = noise(vec2(r.x * 0.7, (r.y + bend) * 7.0)) * 0.6 + noise(vec2(r.x * 1.6, (r.y + bend) * 17.0)) * 0.4;
              float band = 0.5 + 0.5 * sin((r.y + bend) * 1.15 + 2.4 * noise(r * 0.24));
              float eye = 0.5 + 0.5 * sin((r.y + bend) * 0.42 + dot(toEye.xz, along) * 5.0 + 1.0);
              stone = mix(vec3(0.06, 0.02, 0.007), vec3(0.27, 0.125, 0.028), smoothstep(0.1, 0.95, band * 0.62 + silk * 0.42));
              stone += vec3(0.2, 0.115, 0.032) * pow(max(eye, 0.0), 5.0) * (0.35 + 0.65 * silk);
            } else if (zone < 2.5) {
              // Serpentine: a net of pale threads over olive green.
              vec2 u = o * 0.55 + vec2(fbm(o * 0.9), fbm(o * 0.9 + 5.0)) * 1.5;
              float f = fbm(u);
              float net = min(abs(noise(u * 2.1) - 0.5), abs(noise(u * 3.3 + 4.0) - 0.5));
              stone = mix(vec3(0.05, 0.068, 0.022), vec3(0.24, 0.27, 0.1), smoothstep(0.25, 0.75, f));
              stone = mix(stone, vec3(0.5, 0.52, 0.32), (1.0 - smoothstep(0.0, 0.05, net)) * 0.5);
              stone *= 0.85 + 0.3 * noise(o * 9.0);
            } else if (zone < 3.5) {
              // Malachite: rings that grew round their own middles until they met.
              vec2 u = o * 0.3 + fbm(o * 0.5) * 0.7;
              vec2 cell = floor(u);
              float near = 9.0, whose = 0.0;
              for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
                vec2 k = cell + vec2(x, y);
                float h = hash(k);
                float d = distance(u, k + vec2(h, hash(k + 7.7)));
                if (d < near) { near = d; whose = h; }
              }
              float ring = 0.5 + 0.5 * sin(near * (34.0 + 20.0 * whose) + whose * 9.0 + noise(o * 2.0) * 1.2);
              float broad = 0.5 + 0.5 * sin(near * 9.0 + whose * 5.0);
              stone = mix(vec3(0.0, 0.04, 0.026), vec3(0.015, 0.25, 0.14), smoothstep(0.05, 0.95, ring * 0.55 + broad * 0.45));
              stone = mix(stone, vec3(0.12, 0.45, 0.3), smoothstep(0.86, 1.0, ring) * broad * 0.5);
            } else if (zone < 4.5) {
              // Lapis, with its pyrites; the light runs down the river.
              float f = fbm(o * 1.2);
              stone = mix(vec3(0.006, 0.018, 0.13), vec3(0.03, 0.12, 0.52), smoothstep(0.2, 0.75, f));
              stone += GOLD * smoothstep(0.86, 0.95, noise(o * 7.0)) * 0.5;
              own = vec3(0.05, 0.17, 0.5) * pow(max(0.5 + 0.5 * sin(f * 14.0 + q.x * 1.1 - q.y * 0.5 - uTime * 1.1), 0.0), 6.0) * 0.55;
            } else if (part < 2.5) {
              // Travertine, in layers: the ground the village stands on.
              float f = fbm(vec2(o.x * 0.25, o.y * 1.6) + fbm(o * 0.4) * 1.2);
              stone = mix(vec3(0.2, 0.135, 0.095), vec3(0.4, 0.3, 0.215), smoothstep(0.25, 0.75, f));
              stone *= 1.0 - 0.5 * smoothstep(0.66, 0.78, noise(vec2(o.x * 2.0, o.y * 7.0)));
            } else {
              // Alabaster, and in some of the houses a lamp.
              stone = mix(vec3(0.62, 0.52, 0.38), vec3(0.86, 0.78, 0.64), noise(o * 2.0));
              if (abs(vN.y) < 0.5) own = vec3(1.0, 0.5, 0.16) * step(0.45, seed) * smoothstep(0.1, 0.9, 1.0 - vGrain.w) * 0.5;
            }
            // Parcels differ, as stones do; one that is a whole countryside cannot.
            if (fract(vSpot.w) < 0.25) stone *= 0.78 + 0.44 * fract(seed * 7.3);
            if (part > 0.5 && part < 1.5) stone *= 0.75;
            if (part < 0.5) {
              // The contours go on under the polish, and every fifth is a wire of gold.
              float steep = smoothstep(0.012, 0.05, slope);
              stone *= 1.0 - 0.35 * line(metres / 10.0, 0.5) * steep;
              metal = line(metres / 50.0, 0.6) * steep * 0.55;
            }
            if (part > 1.5 && part < 2.5) {
              metal = 1.0;
              float round = 1.0 - min(vGrain.w * ${(2 / WIRE).toFixed(2)}, 2.0);
              n = normalize(vec3(vGrain.x * round, 1.0, vGrain.y * round));
            }
          }
          // A hill three times too steep still wants a low light and a heavy hand.
          vec3 m = normalize(vec3(n.x * 2.3, n.y, n.z * 2.3));
          float bump = noise(q * 3.1) - 0.5;
          vec3 g = normalize(m + vec3(bump, 0.0, noise(q * 3.1 + 9.0) - 0.5) * 0.05);
          float sun = max(dot(m, uKey), 0.0);
          vec3 half2 = normalize(uKey + toEye);
          float edge = pow(max(1.0 - max(dot(g, toEye), 0.0), 0.0), 5.0);
          vec3 back = reflect(-toEye, g);
          vec3 sky = mix(vec3(0.05, 0.045, 0.085), vec3(0.2, 0.26, 0.5), smoothstep(-0.1, 0.9, back.y));
          vec3 lamp = vec3(1.0, 0.82, 0.6);
          vec3 c = stone * (lamp * sun * 2.5 + vec3(0.3, 0.36, 0.62) * (0.35 + 0.3 * m.y));
          c += polish * lamp * (pow(max(dot(g, half2), 0.0), 220.0) * 0.45 + pow(max(dot(g, half2), 0.0), 22.0) * 0.045);
          c += polish * sky * (0.05 + 0.5 * edge);
          c += own;
          if (metal > 0.0) {
            float shine = pow(max(dot(g, half2), 0.0), 26.0);
            vec3 gold = GOLD * (0.1 + 0.42 * sun + 1.7 * shine) + GOLD * sky * 0.9;
            c = mix(c, gold, metal);
          }
          // What is not asked about steps back into the dusk.
          float mine = table ? 0.0 : smoothstep(0.0, 0.5, vUp);
          float quiet = uAsked * (1.0 - mine);
          c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.8, 0.85, 1.0), quiet * 0.55) * (1.0 - 0.62 * quiet);
          c *= 1.0 + 0.45 * mine * uAsked;
          // A station is a ring as wide as it hears.
          if (part < 2.5 && (!table || part < 0.5)) {
            for (int i = 0; i < ${STATIONS}; i++) {
              vec4 s = uStations[i];
              if (s.z < -0.5) continue;
              float d = distance(q, s.xy);
              if (d > uEar * 1.2) continue;
              vec3 hue = s.z < 0.5 ? vec3(1.0, 0.9, 0.72) : s.z < 1.5 ? uMoved : uLost;
              float ring = 1.0 - smoothstep(0.6, 1.6, abs(d - uEar) / max(fwidth(d), 0.03));
              float wave = pow(max(0.5 + 0.5 * sin(d * 5.2 - uTime * 2.2 + float(i)), 0.0), 8.0) * (1.0 - d / uEar) * step(d, uEar);
              c = mix(c, hue * 1.05, ring * (0.35 + 0.6 * s.w));
              c += hue * (wave * 0.16 + 0.05 * step(d, uEar)) * (0.25 + s.w);
            }
          }
          if (uLeft.z > 0.0) c += GOLD * exp(-max(away, 0.0) * 0.9) * 1.6;
          gl_FragColor = vec4(c, cover);
        }`,
    });
    const group = new Group();
    group.userData.lit = false;
    const lay = (geometry: BufferGeometry) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      group.add(mesh);
    };
    const tiles = archive.landscape?.terrain ? layTiles(archive) : null;
    if (tiles) lay(buildBase(archive));
    /** Goes on laying for so many milliseconds; false when there is nothing more to lay. */
    const build = (ms: number) => {
      if (!tiles) return false;
      const until = performance.now() + ms;
      do {
        const { value, done } = tiles.next();
        if (done) return false;
        if (value) lay(value);
      } while (performance.now() < until);
      return true;
    };
    group.visible = false;
    return { group, uniforms, material, build };
  }, [archive]);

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
      set.material.dispose();
    },
    [set]
  );

  useFrame((_, delta) => {
    set.group.visible = world.chart > 0.001;
    if (!set.group.visible) return;
    // Whoever is here before it is laid waits for the rest of it once.
    set.build(Infinity);
    const { uniforms: u } = set;
    const c = controls.current;
    u.uTime.value = world.time;
    const left = valleyLeft(world);
    u.uLeft.value.z = world.chart >= 1 ? 0 : Math.max(0.001, left);
    const ease = 1 - Math.exp(-delta * 6);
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
    });
  });

  return <primitive object={set.group} />;
}

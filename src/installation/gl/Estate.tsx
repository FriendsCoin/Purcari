/**
 * The château across its pond — the piece opens and closes here.
 *
 * Walls, woods, lawn and reeds carry light that was path-traced offline, in two
 * exposures. What is alive is done here: the hour, lamps coming on, leaves and
 * reeds stirring, mist, the pond, and a lantern in the visitor's hand.
 */

import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Texture,
  type Vector4,
} from 'three';
import { ESTATE_SCALE, estateGround, shoreline } from '../estateModel';
import { skyAt, type Sky, type World } from '../world';
import { BULBS, GAIN, UNIT, shapes, wearPictures } from './baked';
import { sizeToTarget } from './points';
import { HAZE, hazeUniforms } from './haze';
import { buildPond } from './pond';

/** The hour the skylight exposure was rendered at. */
const BAKED_HOUR = 21.05;

/** Roughly what a surface receives from the whole sky, sun or moon included. */
function skylight(s: Sky, out: Color): Color {
  const a = s.ambient * 0.6;
  const b = s.ambient * 0.4;
  const k = s.power * 0.05;
  return out.setRGB(
    s.mid.r * a + s.horizon.r * b + s.light.r * k,
    s.mid.g * a + s.horizon.g * b + s.light.g * k,
    s.mid.b * a + s.horizon.b * b + s.light.b * k
  );
}

const LANTERN = /* glsl */ `
  uniform vec3 uHand, uLantern;
  vec3 lantern(vec3 w){ vec3 d = w - uHand; d.y *= 0.7; return uLantern * exp(-dot(d, d) * 0.028); }
`;

const PLANTS_VERTEX = /* glsl */ `
  attribute float aAcross, aSway, aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vW;
  varying vec2 vStir;
  void main(){
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    #ifdef CARDS
      // Each plant turns on its own foot to face whoever is looking, mirror included.
      vec2 to = normalize(cameraPosition.xz - w.xz);
      w.xz += vec2(to.y, -to.x) * aAcross * modelMatrix[0][0];
      float gust = 0.55 + 0.45 * sin(uTime * 0.37 + w.x * 0.06);
      w.x += (sin(uTime * 1.15 + aSeed + w.x * 0.35) + 0.4 * sin(uTime * 2.7 + aSeed * 2.0 + w.x))
           * aSway * aSway * 0.075 * gust;
      vStir = vec2(aSway * gust, aSeed);
    #else
      vStir = vec2(0.0);
    #endif
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const PLANTS_FRAGMENT = /* glsl */ `
  uniform sampler2D uSky, uLamps;
  uniform vec3 uDay, uWarm, uFogRange;
  uniform vec2 uTexel;
  uniform float uTime;
  ${HAZE}
  ${LANTERN}
  varying vec2 vUv;
  varying vec3 vW;
  varying vec2 vStir;
  void main(){
    vec2 at = vUv;
    // Leaves shiver a texel or two, each patch of a crown on its own beat.
    at += uTexel * vStir.x * vec2(
      sin(vUv.y * 1300.0 + uTime * 2.3 + vStir.y) + sin(vUv.x * 2100.0 - uTime * 3.1),
      0.7 * sin(vUv.x * 1700.0 + uTime * 1.9 + vStir.y)) * 0.9;
    vec4 cool = texture2D(uSky, at);
    if (cool.a < 0.02) discard;
    vec3 warm = texture2D(uLamps, at).rgb;
    vec3 c = cool.rgb * (uDay + lantern(vW)) + warm * uWarm;
    float d = distance(cameraPosition, vW);
    c = mix(c, haze(vW - cameraPosition), smoothstep(uFogRange.x, uFogRange.y, d) * uFogRange.z);
    gl_FragColor = vec4(c * cool.a, cool.a);
  }`;

const FACADE_VERTEX = /* glsl */ `
  attribute float aRoom;
  attribute vec3 aFace;
  centroid varying vec2 vUv;
  varying vec2 vMiddle;
  varying vec3 vW;
  varying float vRoom, vFacing;
  void main(){
    vUv = uv;
    vMiddle = uv;
    vRoom = aRoom;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vFacing = dot(normalize(aFace), normalize(cameraPosition - vW));
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FACADE_FRAGMENT = /* glsl */ `
  uniform sampler2D uSky, uLamps;
  uniform vec3 uDay, uWarm, uPanes;
  uniform float uTime, uSwitch;
  ${HAZE}
  ${LANTERN}
  // Where a pixel is only grazed by a wall, its middle lies outside that wall's picture.
  centroid varying vec2 vUv;
  varying vec2 vMiddle;
  varying vec3 vW;
  varying float vRoom, vFacing;
  void main(){
    // A roof seen along its own plane has no depth to speak of and comes through the wall
    // in front as a dashed line.
    if (vFacing < 0.012) discard;
    // And a ledge seen along its top must not be averaged with its neighbours in the picture.
    float keep = min(1.0, 2.0 * vFacing);
    vec2 gx = dFdx(vMiddle) * keep, gy = dFdy(vMiddle) * keep;
    vec3 cool = textureGrad(uSky, vUv, gx, gy).rgb;
    vec3 warm = textureGrad(uLamps, vUv, gx, gy).rgb;
    vec3 c = cool * (uDay + lantern(vW)) + warm * uWarm;
    if (vRoom > 0.002) {
      // Rooms light one after another, and someone walks past a window now and then.
      float on = smoothstep(vRoom * 0.75, vRoom * 0.75 + 0.2, uSwitch);
      float someone = 1.0 - 0.35 * smoothstep(0.93, 1.0, sin(uTime * (0.11 + vRoom * 0.13) + vRoom * 40.0));
      c = warm * uPanes * on * someone + haze(reflect(normalize(vW - cameraPosition), vec3(0.0, 0.0, 1.0))) * 0.09;
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

/** Where a line of sight meets the garden, or the façade above it. */
function reach(from: Vector3, dir: Vector3, out: Vector3) {
  for (let t = 14; t < 74; t += 1.1) {
    out.copy(from).addScaledVector(dir, t);
    const x = out.x / ESTATE_SCALE;
    const z = out.z / ESTATE_SCALE;
    const lift = (z > shoreline(x) ? 0.4 : estateGround(x, z) + 1) * ESTATE_SCALE;
    if (out.y < lift || z < 2) {
      out.y = Math.max(out.y, lift);
      return;
    }
  }
}

function halos() {
  const g = new BufferGeometry();
  // The last one is the lantern in the garden.
  const all = [...BULBS, [0, 3, 24, 1.5]];
  const at = new BufferAttribute(new Float32Array(all.flatMap(b => b.slice(0, 3))), 3);
  g.setAttribute('position', at);
  g.setAttribute('aSize', new BufferAttribute(new Float32Array(all.map(b => b[3])), 1));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uScale: { value: 500 }, uPower: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uScale, uTime, uPower;
      varying float vGlow;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        // Pulled toward the eye, so a bulb is never cut by the wall it hangs on.
        mv.xyz *= 1.0 - 0.9 / length(mv.xyz);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * 1.9 * uScale / -mv.z;
        vGlow = uPower * (0.94 + 0.06 * sin(uTime * 7.0 + position.x * 3.1) * sin(uTime * 11.3 + position.x));
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main(){
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float halo = pow(max(1.0 - r, 0.0), 2.6) * 0.34 + exp(-r * r * 160.0) * 3.2;
        gl_FragColor = vec4(vec3(1.0, 0.56, 0.24) * halo * vGlow, 1.0);
      }`,
  });
  const points = new Points(g, material);
  points.frustumCulled = false;
  sizeToTarget(points, material.uniforms.uScale);
  return points;
}

/** Night air lying on the water: a few wide sheets of drifting noise. */
function mist(world: World) {
  const g = new Group();
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...hazeUniforms(world),
      uTime: { value: 0 },
      uAmount: { value: 0 },
      uWarm: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main(){
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAmount, uWarm;
      ${HAZE}
      varying vec2 vUv;
      varying vec3 vW;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main(){
        vec2 p = vec2(vW.x * 0.09 + vW.z * 0.4 + uTime * 0.045, vW.y * 0.7 - uTime * 0.02);
        float n = noise(p) * 0.55 + noise(p * 2.3 + uTime * 0.03) * 0.3 + noise(p * 5.1) * 0.15;
        float a = smoothstep(0.34, 0.78, n) * pow(max(1.0 - vUv.y, 0.0), 1.6) * smoothstep(0.0, 0.05, vUv.y);
        a *= smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x) * uAmount;
        vec3 c = haze(vW - cameraPosition) * 0.8 + vec3(1.0, 0.55, 0.25) * uWarm * exp(-(vW.x + 6.0) * (vW.x + 6.0) * 0.0025);
        gl_FragColor = vec4(c, a);
      }`,
  });
  for (const [z, h] of [
    [43, 5.5],
    [55, 4],
    [70, 3.2],
  ]) {
    const sheet = new Mesh(new PlaneGeometry(260, h), material);
    sheet.position.set(0, h / 2 - 0.15, z);
    sheet.frustumCulled = false;
    sheet.renderOrder = 6;
    g.add(sheet);
  }
  return { group: g, material };
}

export function Estate({
  world,
  mirror,
  detail,
  ripples,
  pointer,
}: {
  world: World;
  /** Reflection resolution. */
  mirror: number;
  /** Share of full texture size to keep in memory. */
  detail: number;
  ripples: React.MutableRefObject<Vector4[]>;
  /** The visitor's hand, −1…1 across the frame. */
  pointer: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const hand = useMemo(() => new Vector3(0, 3, 24), []);
  const gl = useThree(three => three.gl);
  const set = useMemo(() => {
    const root = new Group();
    root.scale.setScalar(ESTATE_SCALE);
    const day = { value: new Color() };
    const time = { value: 0 };
    const lit = {
      uTime: time,
      uHand: { value: hand },
      uLantern: { value: new Color() },
      ...hazeUniforms(world),
    };
    const plant = (cards: boolean) =>
      new ShaderMaterial({
        defines: cards ? { CARDS: '' } : {},
        vertexShader: PLANTS_VERTEX,
        fragmentShader: PLANTS_FRAGMENT,
        transparent: cards,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: {
          ...lit,
          uSky: { value: null as Texture | null },
          uLamps: { value: null as Texture | null },
          uDay: { value: new Color() },
          uWarm: { value: new Color() },
          uTexel: { value: new Vector2(1 / 4096, 1 / 4096) },
          uFogRange: { value: new Vector3(90, 250, 0.42) },
        },
      });
    const lawn = new Mesh(new BufferGeometry(), plant(false));
    const cards = new Mesh(new BufferGeometry(), plant(true));
    // Sorted back to front once, at the bake; blended after everything solid.
    cards.renderOrder = 2;
    const facade = new Mesh(
      new BufferGeometry(),
      new ShaderMaterial({
        vertexShader: FACADE_VERTEX,
        fragmentShader: FACADE_FRAGMENT,
        uniforms: {
          ...lit,
          uSky: { value: null as Texture | null },
          uLamps: { value: null as Texture | null },
          uDay: { value: new Color() },
          uWarm: { value: new Color() },
          uPanes: { value: new Color() },
          uSwitch: { value: 0 },
        },
      })
    );
    const sign = new Mesh(
      new PlaneGeometry(6.6, 4.4),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uMap: { value: null as Texture | null }, uLight: { value: new Color() } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform vec3 uLight;
          varying vec2 vUv;
          void main(){
            float wire = texture2D(uMap, vUv).a;
            // The letters stand off the wall and throw a shadow on it.
            float shade = texture2D(uMap, vUv + vec2(-0.018, 0.024)).a * 0.45;
            float a = max(wire, shade * (1.0 - wire));
            gl_FragColor = vec4(uLight * wire / max(a, 1e-3), a);
          }`,
      })
    );
    sign.position.set(7.5, 10.05, -2.75);
    sign.renderOrder = 1;
    for (const m of [lawn, cards, facade]) {
      m.scale.setScalar(UNIT);
      m.frustumCulled = false;
    }
    const bulbs = halos();
    bulbs.renderOrder = 5;
    const fog = mist(world);
    const pond = buildPond(mirror);
    const dressed = new Group();
    dressed.add(lawn, facade, sign, cards, bulbs, fog.group);
    dressed.visible = false;
    root.add(dressed, pond);

    const base = skylight(skyAt(BAKED_HOUR), new Color());
    return {
      root,
      dressed,
      lawn,
      cards,
      facade,
      sign,
      bulbs,
      fog,
      pond,
      day,
      time,
      lit,
      base,
      dawn: 0,
    };
  }, [world, mirror, hand]);

  useEffect(() => {
    let live = true;
    const built = shapes().then(
      made => {
        if (!live) return;
        set.lawn.geometry = made.lawn;
        set.cards.geometry = made.cards;
        set.facade.geometry = made.facade;
      },
      () => undefined
    );
    const undress = wearPictures(detail, async p => {
      await built;
      // Sent one to a frame: together they would stop the birds in the air.
      for (const picture of Object.values(p)) {
        if (!live) return;
        gl.initTexture(picture);
        await new Promise(requestAnimationFrame);
      }
      if (!live) return;
      for (const m of [set.lawn, set.cards]) {
        m.material.uniforms.uSky.value = p.plantsSky;
        m.material.uniforms.uLamps.value = p.plantsLamps;
      }
      const { width, height } = p.plantsSky.image as { width: number; height: number };
      // Leaves shiver as far on a coarse picture as they will on a fine one.
      const wide = Math.max(width, 2048);
      set.cards.material.uniforms.uTexel.value.set(1 / wide, width / height / wide);
      set.facade.material.uniforms.uSky.value = p.facadeSky;
      set.facade.material.uniforms.uLamps.value = p.facadeLamps;
      set.sign.material.uniforms.uMap.value = p.sign;
      set.dressed.visible = true;
    });
    return () => {
      live = false;
      undress();
      set.root.traverse(o => {
        const m = o as Mesh;
        m.geometry?.dispose();
        (m.material as ShaderMaterial | undefined)?.dispose?.();
      });
      set.pond.dispose();
    };
  }, [set, detail, gl]);

  const walk = useMemo(
    () => ({ x: 0, y: 0, moved: -99, dir: new Vector3(), goal: new Vector3(0, 3, 24) }),
    []
  );

  useFrame(({ camera }, delta) => {
    const on = world.stage === 'estate';
    set.root.visible = on;
    if (!on) return;
    // The picture arrives like eyes getting used to the dusk, then the lamps.
    if (set.dressed.visible) set.dawn = Math.min(1, set.dawn + Math.min(delta, 0.1) / 3.2);
    const seen = Math.min(1, set.dawn * 1.8);
    const lamps = Math.max(0, set.dawn * 1.6 - 0.6);
    Object.assign(world.house, { seen, lamps });

    const now = skylight(world.sky, set.day.value);
    now.setRGB(now.r / set.base.r, now.g / set.base.g, now.b / set.base.b);
    // Eyes adapt: midday is not two hundred times dusk.
    const l = (now.r + now.g + now.b) / 3;
    now.multiplyScalar(seen * Math.pow(Math.max(l, 1e-3), -0.35));

    // The lantern follows the hand; left alone, somebody walks the garden with it.
    const { x, y } = pointer.current;
    if (Math.abs(x - walk.x) + Math.abs(y - walk.y) > 0.004) walk.moved = world.time;
    walk.x = x;
    walk.y = y;
    const led = walk.moved > 0 && world.time - walk.moved < 6;
    if (led) {
      walk.dir.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      reach(camera.position, walk.dir, walk.goal);
    } else {
      const s = world.time * 0.045;
      const gx = 34 * Math.sin(s) - 4;
      const gz = 23.5 + 5 * Math.sin(s * 2.3);
      walk.goal.set(gx, estateGround(gx, gz) + 1.3, gz).multiplyScalar(ESTATE_SCALE);
    }
    hand.lerp(walk.goal, 1 - Math.exp(-delta * (led ? 7 : 0.9)));
    const at = set.bulbs.geometry.getAttribute('position') as BufferAttribute;
    at.setXYZ(at.count - 1, hand.x / ESTATE_SCALE, hand.y / ESTATE_SCALE, hand.z / ESTATE_SCALE);
    at.needsUpdate = true;

    const night = world.night * lamps;
    set.time.value = world.time;
    const { lawn, cards, facade, sign } = set;
    for (const m of [lawn, cards]) {
      m.material.uniforms.uDay.value.copy(now).multiplyScalar(GAIN.plantsCool * 5.2);
      m.material.uniforms.uWarm.value.setScalar(GAIN.plantsWarm * night * 3);
    }
    facade.material.uniforms.uDay.value.copy(now).multiplyScalar(GAIN.facadeCool * 4.4);
    facade.material.uniforms.uWarm.value.setScalar(GAIN.facadeWarm * night * 1.6);
    facade.material.uniforms.uPanes.value.setRGB(3.4, 2.7, 1.9).multiplyScalar(world.night);
    facade.material.uniforms.uSwitch.value = lamps * 1.2;
    set.lit.uLantern.value.setRGB(1, 0.62, 0.3).multiplyScalar(0.5 * world.night);
    sign.material.uniforms.uLight.value.setRGB(1.0, 0.86, 0.72).multiplyScalar(0.05 + night * 2.2);
    set.bulbs.material.uniforms.uPower.value = night;
    set.bulbs.material.uniforms.uTime.value = world.time;
    set.fog.material.uniforms.uTime.value = world.time;
    set.fog.material.uniforms.uAmount.value = seen * (0.16 + 0.2 * world.night);
    set.fog.material.uniforms.uWarm.value = night * 0.1;
    const u = (set.pond.material as ShaderMaterial).uniforms;
    u.uTime.value = world.time;
    u.uRipples.value = ripples.current;
  });

  return <primitive object={set.root} />;
}

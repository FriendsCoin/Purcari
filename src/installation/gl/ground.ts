/**
 * What the map is made of. The pieces of ground and the balls that stand on them share
 * their light: a lamp low over the table from the west, whose shadows `relief.ts` has worked
 * out, the night sky above, the lamps of the stations, and one in the visitor's hand.
 */

import { DoubleSide, ShaderMaterial, type IUniform } from 'three';
import { WIRE } from './slab';

export const STATIONS = 10;
/** Height of the space the map is measured in from above, scene units. */
const SPAN = 26;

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

/** How a piece, and whatever stands on it, comes into its place and is lifted out of it. */
const SETTLE = /* glsl */ `
  uniform vec3 uLeft;
  uniform float uLift[6];
  // spot: middle of the piece, a number of its own, and its zone, with a half if it is wide.
  vec3 settle(vec3 p, vec4 spot, float foot, out float come, out float up){
    // A piece comes down as soon as the valley has left its place; one too wide for that
    // is unrolled after it.
    bool wide = fract(spot.w) > 0.25;
    vec2 mid = wide ? p.xz : spot.xy;
    float late = wide ? 0.12 : spot.z * 0.25;
    // By the time nothing is left of the valley, the last piece lies in its place.
    come = clamp((distance(mid, uLeft.xy) - uLeft.z * 1.12 + 17.0) / 15.0 + 0.25 - late, 0.0, 1.0);
    if (uLeft.z > 0.0 && distance(mid, uLeft.xy) < uLeft.z - 3.0) come = 0.0;
    float set = 1.0 - (1.0 - come) * (1.0 - come);
    p.xz = mix(mid, p.xz, step(0.001, come) * (0.35 + 0.65 * set));
    p.y += (1.0 - set) * (wide ? 3.0 : 9.0);
    up = uLift[int(spot.w + 0.1)];
    p.y += up * (1.25 + (wide ? 0.0 : 0.6) * sin(spot.z * 40.0)) * (1.0 - foot);
    return p;
  }`;

/** The picture of the place from orbit: what is green in it, and how light against its own. */
const PHOTO = /* glsl */ `
  uniform sampler2D uPhoto;
  uniform vec3 uHalf;
  vec2 onMap(vec2 q){ return q / (2.0 * uHalf.xy) + 0.5; }
  float greenAt(vec3 c){ return smoothstep(1.05, 1.9, c.g / (c.r + 0.004)); }
  // Thorn and gardens stand where the picture is green, and only there.
  float grown(float kind, vec2 q){
    if (kind < 1.5) return 1.0;
    vec3 c = textureLod(uPhoto, onMap(q), 0.0).rgb;
    return smoothstep(0.25, 0.75, greenAt(c)) * smoothstep(0.2, 0.06, c.g);
  }`;

const LIGHT = /* glsl */ `
  uniform sampler2D uLight;
  uniform vec3 uKey;
  uniform vec4 uHand;
  uniform float uTime, uAsked, uEar, uKnown;
  uniform vec4 uStations[${STATIONS}];
  uniform vec3 uLost, uMoved;
  const vec3 GOLD = vec3(1.0, 0.66, 0.27);
  const vec3 LAMP = vec3(1.0, 0.76, 0.5) * 3.1;
  vec2 lightAt(vec2 q){ return mix(vec2(1.0, 0.8), texture2D(uLight, onMap(q)).rg, uKnown); }
  vec3 hueOf(float s){ return s < 0.5 ? vec3(1.0, 0.84, 0.58) : s < 1.5 ? uMoved : uLost; }
  // The night above, from the horizon up.
  vec3 above(float y){ return mix(vec3(0.075, 0.06, 0.12), vec3(0.16, 0.21, 0.42), smoothstep(-0.2, 0.9, y)); }
  // Everything that falls on a thing at a place: the lamp, the night, and the small lights.
  vec3 fallsOn(vec3 at, vec3 n, vec2 seen){
    // A cloud goes over now and then.
    float cloud = smoothstep(0.35, 0.75, noise(at.xz * 0.035 + vec2(uTime * 0.012, 0.0)));
    vec3 c = LAMP * max(dot(n, uKey), 0.0) * seen.x * (1.0 - 0.38 * cloud);
    c += above(n.y) * 1.15 * seen.y;
    // What the lit ground gives back.
    c += vec3(0.2, 0.12, 0.06) * seen.y * (0.6 - 0.4 * n.y);
    for (int i = 0; i < ${STATIONS}; i++) {
      vec4 s = uStations[i];
      if (s.z < -0.5 || s.w < 0.01) continue;
      vec3 to = vec3(s.x, at.y + 1.6, s.y) - at;
      float far = dot(to, to);
      if (far > 90.0) continue;
      c += hueOf(s.z) * s.w * max(dot(n, to) / sqrt(far), 0.0) * 6.0 / (1.0 + far) * smoothstep(90.0, 30.0, far) * (0.4 + 0.6 * seen.y);
    }
    vec3 hand = uHand.xyz - at;
    float far = dot(hand, hand);
    c += vec3(1.0, 0.7, 0.4) * uHand.w * max(dot(n, hand) / sqrt(far), 0.0) * 16.0 / (6.0 + far) * (0.3 + 0.7 * seen.y);
    return c;
  }
  float glint(vec3 at, vec3 n, vec3 eye, vec2 seen, float hard){
    float s = pow(max(dot(n, normalize(uKey + eye)), 0.0), hard) * seen.x;
    vec3 hand = uHand.xyz - at;
    s += pow(max(dot(n, normalize(normalize(hand) + eye)), 0.0), hard) * uHand.w * 5.0 / (6.0 + dot(hand, hand));
    return s;
  }
  // What is not asked about steps back into the dusk.
  vec3 answer(vec3 c, float mine){
    float quiet = uAsked * (1.0 - mine);
    c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.72, 0.8, 1.0), quiet * 0.6) * (1.0 - 0.66 * quiet);
    return c * (1.0 + 0.4 * mine * uAsked);
  }
  // A station is a ring as wide as it hears.
  vec3 heardIn(vec3 c, vec2 q){
    for (int i = 0; i < ${STATIONS}; i++) {
      vec4 s = uStations[i];
      if (s.z < -0.5) continue;
      float d = distance(q, s.xy);
      if (d > uEar * 1.2) continue;
      vec3 hue = hueOf(s.z);
      float ring = 1.0 - smoothstep(0.5, 1.5, abs(d - uEar) / max(fwidth(d), 0.02));
      float wave = pow(max(0.5 + 0.5 * sin(d * 5.2 - uTime * 2.2 + float(i)), 0.0), 8.0) * (1.0 - d / uEar) * step(d, uEar);
      c = mix(c, hue * 1.1, ring * (0.3 + 0.6 * s.w));
      c += hue * wave * 0.13 * (0.25 + s.w);
    }
    return c;
  }`;

type Uniforms = Record<string, IUniform>;

/** The pieces of ground, the table under them and the houses on them. */
export const groundMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    alphaToCoverage: true,
    vertexShader: /* glsl */ `
      attribute vec4 aSpot, aGrain;
      ${SETTLE}
      varying vec3 vAt, vN, vW;
      varying vec4 vSpot, vGrain;
      varying float vUp, vCome;
      void main(){
        vAt = position; vN = normal; vSpot = aSpot; vGrain = aGrain;
        vec3 p = position;
        vUp = 0.0; vCome = 1.0;
        // Its sides stay on the ground, so that it stands and does not hang.
        if (aSpot.w > -0.5) p = settle(p, aSpot, step(0.5, aGrain.z) * step(aGrain.z, 1.5) * aGrain.w, vCome, vUp);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLeft, uRise;
      uniform float uKm;
      uniform sampler2D uRoads;
      varying vec3 vAt, vN, vW;
      varying vec4 vSpot, vGrain;
      varying float vUp, vCome;
      ${NOISE}
      ${PHOTO}
      ${LIGHT}
      // A line of a width in pixels, wherever it runs.
      float line(float x, float w){ return 1.0 - smoothstep(w - 0.6, w + 0.6, abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-5)); }
      void main(){
        float away = distance(vAt.xz, uLeft.xy) - uLeft.z;
        bool table = vSpot.w < -0.5;
        if (uLeft.z > 0.0 && (table ? away : min(vCome - 0.002, away + 3.0)) < 0.0) discard;
        float part = vGrain.z;
        bool top = part < 0.5, side = part > 0.5 && part < 1.5, rim = part > 1.5 && part < 2.5;
        float mine = table ? 0.0 : smoothstep(0.0, 0.5, vUp);
        // The thread round a piece is there when it is asked about, never thinner than the
        // eye can follow, and fades at its edge.
        float cover = 1.0;
        if (rim) {
          float px = max(fwidth(vGrain.w), 1e-5);
          cover = clamp((max(${WIRE.toFixed(2)}, px * 0.9) - vGrain.w) / px + 0.5, 0.0, 1.0) * mine;
          if (cover < 0.04) discard;
        }
        vec2 q = vAt.xz;
        vec3 toEye = normalize(cameraPosition - vW);
        float metres = vAt.y * uRise.x + uRise.y;
        float slope = length(vN.xz);
        // A hill three times too steep still wants a heavy hand.
        vec3 n = normalize(vec3(vN.x * 1.5, vN.y, vN.z * 1.5));
        vec2 seen = lightAt(q);
        vec3 stuff, own = vec3(0.0);
        float gloss = 0.0, metal = 0.0;
        float seed = vSpot.z;
        vec2 u = onMap(q);
        vec3 photo = texture2D(uPhoto, u).rgb;
        vec3 round = textureLod(uPhoto, u, 6.0).rgb;
        const vec3 EYE = vec3(0.25, 0.6, 0.15);
        // How light the place is in the picture, against what lies round it.
        float tone = clamp(dot(photo, EYE) / max(dot(round, EYE), 0.004), 0.3, 2.4);
        float green = greenAt(photo);
        if (table) {
          float grain = noise(q * 9.0) * 0.5 + noise(q * 23.0) * 0.5;
          stuff = vec3(0.03, 0.024, 0.022) * (0.7 + 0.7 * grain);
          if (!top) {
            float down = vAt.y + uHalf.z;
            float along = q.x + q.y;
            // Its cut side is layered as the ground under the vines is: black earth, loess,
            // and limestone full of shells.
            float bend = (fbm(vec2(along * 0.06, 3.0)) - 0.5) * 2.0;
            float deep = down + bend;
            float below = vGrain.w * down / max(1.0 - vGrain.w, 0.001);
            float crumb = noise(vec2(along * 5.0, down * 5.0)) * 0.6 + noise(vec2(along * 13.0, down * 13.0)) * 0.4;
            // Loess has hardly any beds: it stands in walls, fluted by the rain, and here and
            // there is a band of older soil in it.
            float flute = noise(vec2(along * 1.9, down * 0.16)) * 0.6 + noise(vec2(along * 4.6, down * 0.3)) * 0.4;
            vec3 loess = mix(vec3(0.33, 0.215, 0.12), vec3(0.42, 0.29, 0.17), noise(vec2(along * 0.1, deep * 0.7)));
            float old = smoothstep(0.34, 0.08, abs(deep - 5.6 - fbm(vec2(along * 0.09, 9.0)))) * smoothstep(0.25, 0.6, noise(vec2(along * 0.06, 21.0)));
            loess = mix(loess, vec3(0.2, 0.1, 0.055), old * 0.75);
            loess *= (0.72 + 0.4 * flute) * (0.82 + 0.36 * crumb);
            // The limestone under it lies in thin uneven beds and is full of shells.
            float course = deep * 2.3 + fbm(vec2(along * 0.22, 1.0)) * 2.6;
            float bedded = noise(vec2(along * 0.35, floor(course) * 3.7));
            vec3 lime = mix(vec3(0.42, 0.37, 0.29), vec3(0.62, 0.56, 0.46), bedded) * (0.7 + 0.5 * crumb);
            lime *= 0.62 + 0.38 * smoothstep(0.0, 0.22, fract(course));
            lime = mix(lime, vec3(0.86, 0.8, 0.68), 0.55 * smoothstep(0.7, 0.85, noise(vec2(along * 3.4, deep * 8.0))));
            stuff = mix(lime, loess, smoothstep(2.35, 2.75, deep + crumb * 0.5));
            // The black earth goes with the ground above, not with the beds, and its roots go down.
            float roots = noise(vec2(along * 2.4, 7.0)) * 0.9 + crumb * 0.5;
            stuff = mix(stuff, vec3(0.05, 0.033, 0.026) * (0.6 + 0.8 * crumb), smoothstep(0.25, -0.15, below - 0.75 - roots * 0.8));
            seen = vec2(1.0, 0.35 + 0.65 * smoothstep(-1.0, 4.0, down));
            // A kilometre let into the southern edge, in quarters.
            if (vN.z > 0.5) {
              float x = q.x + uHalf.x - 3.0;
              float bar = step(0.0, x) * step(x, uKm) * step(abs(down - 2.0), 0.16);
              float quarter = mod(floor(x / uKm * 4.0), 2.0);
              float ends = step(min(min(abs(x), abs(x - uKm)), abs(x - uKm * 0.5)), 0.09) * step(abs(down - 2.0), 0.5);
              metal = max(ends, bar * (1.0 - quarter * 0.8));
            }
          }
        } else {
          vec2 along = vGrain.xy, across = vec2(-along.y, along.x);
          vec2 r = rim ? q : vec2(dot(q, along), dot(q, across));
          float zone = floor(vSpot.w + 0.1);
          float fleck = noise(q * 13.0) * 0.6 + noise(q * 29.0) * 0.4;
          if (zone < 0.5) {
            // Bare earth under the vines, warm and dark, so that they stand out on it.
            stuff = mix(vec3(0.05, 0.026, 0.02), vec3(0.15, 0.078, 0.052), smoothstep(0.6, 1.5, tone)) * (0.75 + 0.5 * fleck);
          } else if (zone < 1.5) {
            // Straw and ploughland: the fields are where the picture has them.
            float light = smoothstep(0.55, 1.6, tone);
            stuff = mix(vec3(0.17, 0.092, 0.042), vec3(0.62, 0.42, 0.2), light);
            stuff = mix(stuff, mix(vec3(0.1, 0.105, 0.04), vec3(0.36, 0.36, 0.15), light), green * 0.72);
            // Worked in one direction, and the nap of it takes the light so.
            float w = r.y / 0.2, fw = fwidth(w);
            float furrow = mix(0.5 + 0.5 * sin(w * 6.2831853), 0.5, smoothstep(0.25, 0.7, fw));
            stuff *= 0.86 + 0.2 * furrow + 0.18 * (noise(vec2(r.x * 0.5, r.y * 6.0)) - 0.5);
            n = normalize(n + vec3(across.x, 0.0, across.y) * (furrow - 0.5) * 0.3);
          } else if (zone < 2.5) {
            // Grass gone silver, darker where the thorn is.
            stuff = mix(vec3(0.15, 0.155, 0.085), vec3(0.43, 0.41, 0.26), smoothstep(0.6, 1.6, tone));
            stuff *= 0.7 + 0.6 * fleck;
            n = normalize(n + vec3(noise(q * 5.0) - 0.5, 0.0, noise(q * 5.0 + 9.0) - 0.5) * 0.35);
          } else if (zone < 3.5) {
            stuff = vec3(0.016, 0.034, 0.022) * (0.6 + 0.8 * fleck);
          } else if (zone < 4.5) {
            // Water: nearly nothing of its own, and all of the sky.
            vec2 flow = q * 1.7 + vec2(uTime * 0.05, uTime * 0.09);
            n = normalize(vec3((noise(flow * 2.0) - 0.5) * 0.16, 1.0, (noise(flow * 2.0 + 5.0) - 0.5) * 0.16));
            stuff = vec3(0.006, 0.016, 0.034);
            gloss = 1.0;
          } else if (part < 2.5) {
            // Yards and lanes of the village, as light as they are.
            stuff = mix(vec3(0.14, 0.1, 0.07), vec3(0.6, 0.49, 0.36), smoothstep(0.6, 2.0, tone));
            stuff = mix(stuff, vec3(0.09, 0.1, 0.045), green * 0.6) * (0.8 + 0.4 * fleck);
          } else {
            // Houses of limewash and tile, and in some windows a lamp.
            float kind = fract(seed * 7.3);
            n = vN;
            if (vN.y < 0.3) {
              stuff = mix(vec3(0.6, 0.52, 0.42), vec3(0.72, 0.68, 0.6), kind);
              vec2 at = vec2(dot(q, vec2(-vN.z, vN.x)) / 0.17, vGrain.w);
              float near = 1.0 - smoothstep(0.25, 0.7, fwidth(at.x));
              vec2 pane = abs(vec2(fract(at.x) - 0.5, at.y - 0.42));
              float glass = mix(0.24, step(pane.x, 0.22) * step(pane.y, 0.17), near);
              float lit = mix(0.42, step(0.58, hash(vec2(floor(at.x), seed * 91.0))), near);
              stuff = mix(stuff, vec3(0.05, 0.05, 0.07), glass);
              own = vec3(1.0, 0.5, 0.16) * glass * lit * 2.6;
            } else {
              stuff = mix(vec3(0.3, 0.1, 0.055), vec3(0.4, 0.2, 0.12), kind);
              if (kind > 0.8) stuff = vec3(0.3, 0.28, 0.27);
              stuff *= 0.85 + 0.3 * fleck;
            }
            seen = vec2(max(seen.x, 0.35), 0.9);
          }
          if (side) { stuff *= 0.55; seen.y *= 0.7; }
          if (top && zone != 4.0) {
            // Height, in lines as fine as a graver leaves: every ten metres, every fifty heavier.
            float steep = smoothstep(0.012, 0.05, slope);
            stuff *= 1.0 - (0.2 * line(metres / 10.0, 0.35) + 0.25 * line(metres / 50.0, 0.7)) * steep;
            float road = texture2D(uRoads, u).r;
            stuff = mix(stuff, vec3(0.7, 0.56, 0.4), smoothstep(0.2, 0.7, road) * min(1.0, road * 1.15));
          }
          if (rim) { metal = 1.0; }
        }
        vec3 c = stuff * fallsOn(vAt, n, seen) + own;
        if (gloss > 0.0) {
          float edge = pow(max(1.0 - max(dot(n, toEye), 0.0), 0.0), 5.0);
          vec3 back = reflect(-toEye, n);
          c += above(back.y) * (0.5 + 0.8 * edge) * (0.5 + 0.5 * seen.y);
          c += LAMP * glint(vAt, n, toEye, seen, 90.0) * 0.55;
          // The current, seen by its light.
          c += vec3(0.3, 0.4, 0.7) * pow(max(noise(vec2(q.x * 2.2 + q.y * 0.6, q.y * 0.8 - uTime * 0.35)), 0.0), 6.0) * 0.5;
        }
        if (metal > 0.0) c = mix(c, GOLD * (0.35 + 0.8 * seen.x) + GOLD * mine * 0.9, metal);
        c = answer(c, mine);
        if (!rim && (!table || top) && part < 2.5) c = heardIn(c, q);
        if (uLeft.z > 0.0) c += GOLD * exp(-abs(away) * 1.1) * 0.9;
        gl_FragColor = vec4(c, cover);
      }`,
  });

/** The balls: each one a point, made round here. */
export const beadMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    uniforms,
    alphaToCoverage: true,
    vertexShader: /* glsl */ `
      attribute vec4 aSpot;
      attribute vec3 aBead;
      uniform float uLens;
      ${SETTLE}
      ${PHOTO}
      varying vec3 vAt, vBead;
      varying float vUp, vCome, vHue, vFar;
      void main(){
        vHue = 0.72 + 0.56 * aSpot.z;
        vBead = aBead; vAt = position;
        vec3 p = settle(position, aSpot, 0.0, vCome, vUp);
        float r = aBead.x * grown(aBead.y, position.xz) * smoothstep(0.0, 0.6, vCome);
        // A crown stands on a trunk, a vine on its foot.
        p.y += r * (aBead.y > 0.5 && aBead.y < 1.5 ? 1.0 : 0.8);
        vAt.y = p.y;
        vec4 eye = viewMatrix * modelMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * eye;
        // Seen from afar a ball is a grain, and a grain has no glint of its own.
        vFar = smoothstep(7.0, 2.5, 2.0 * r * uLens / -eye.z);
        gl_PointSize = r < 0.03 ? 0.0 : 2.0 * r * uLens / -eye.z;
        if (r < 0.03) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        vBead.x = r;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vAt, vBead;
      varying float vUp, vCome, vHue, vFar;
      ${NOISE}
      ${PHOTO}
      ${LIGHT}
      void main(){
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        d.y = -d.y;
        bool vine = vBead.y < 0.5, crown = vBead.y > 0.5 && vBead.y < 1.5;
        float long2 = dot(d, d);
        // Leaves break the edge of whatever is not a grape.
        float ragged = vine ? 0.0 : (noise(d * 3.4 + vBead.z * 61.0) - 0.5) * 0.36;
        float away = sqrt(long2) + ragged;
        float cover = clamp((1.0 - away) / max(fwidth(away), 1e-4) + 0.5, 0.0, 1.0);
        if (cover < 0.05 || vCome < 0.002) discard;
        vec3 v = vec3(d, sqrt(max(1.0 - min(long2, 1.0), 0.0)));
        vec3 n = normalize((vec4(v, 0.0) * viewMatrix).xyz);
        vec2 seen = lightAt(vAt.xz);
        vec3 toEye = normalize(cameraPosition - vAt);
        // Its foot stands in the dark of its neighbours.
        seen *= vec2(1.0, 0.3 + 0.7 * smoothstep(-0.7, 0.7, n.y));
        seen.x *= smoothstep(-0.75, 0.05, n.y);
        vec3 stuff;
        float shine;
        if (vine) {
          stuff = mix(vec3(0.085, 0.007, 0.02), vec3(0.22, 0.018, 0.042), vBead.z) * vHue;
          shine = 0.55 * (1.0 - 0.75 * vFar);
        } else {
          float leaf = noise(d * 5.0 + vBead.z * 37.0);
          n = normalize(n + (vec3(leaf, noise(d * 5.0 + 11.0 + vBead.z * 37.0), noise(d * 5.0 + 23.0)) - 0.5) * 0.9);
          stuff = crown
            ? mix(vec3(0.02, 0.045, 0.024), vec3(0.1, 0.135, 0.05), vBead.z * vBead.z * 0.7 + leaf * 0.45)
            : mix(vec3(0.06, 0.075, 0.035), vec3(0.2, 0.2, 0.1), vBead.z * 0.6 + leaf * 0.5);
          shine = 0.05;
        }
        float mine = smoothstep(0.0, 0.5, vUp);
        vec3 c = stuff * fallsOn(vAt, n, seen);
        // Light goes through a grape and comes out on the far side.
        if (vine) c += vec3(1.0, 0.05, 0.09) * pow(max(dot(-uKey, n), 0.0), 1.5) * 0.3 * seen.y;
        c += LAMP * glint(vAt, n, toEye, seen, vine ? 60.0 : 12.0) * shine * 0.42;
        gl_FragColor = vec4(answer(c, mine), cover);
      }`,
  });

/** The same two from straight above, as nothing but their height. */
export function heightMaterials(uniforms: Uniforms, width: number) {
  const depth = /* glsl */ `1.0 - 2.0 * (y + uHalf.z) / ${SPAN.toFixed(1)}`;
  const ground = new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform vec3 uHalf;
      varying float vY;
      void main(){ float y = position.y; vY = y; gl_Position = vec4(position.xz / uHalf.xy, ${depth}, 1.0); }`,
    fragmentShader: /* glsl */ `varying float vY; void main(){ gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }`,
  });
  const beads = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aBead;
      ${PHOTO}
      varying vec2 vBall;
      void main(){
        float r = aBead.x * grown(aBead.y, position.xz);
        float y = position.y + r * (aBead.y > 0.5 && aBead.y < 1.5 ? 1.0 : 0.8);
        vBall = vec2(y, r);
        gl_Position = vec4(position.xz / uHalf.xy, ${depth}, 1.0);
        gl_PointSize = r * ${width.toFixed(1)} / uHalf.x;
        if (r < 0.03) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHalf;
      varying vec2 vBall;
      void main(){
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float long2 = dot(d, d);
        if (long2 > 1.0) discard;
        float y = vBall.x + vBall.y * sqrt(1.0 - long2);
        gl_FragDepth = 0.5 * (${depth}) + 0.5;
        gl_FragColor = vec4(y, 0.0, 0.0, 1.0);
      }`,
  });
  return { ground, beads };
}

/** The desk the model stands on, with a lamp over it and the shadow the model throws. */
export const deskMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uKey, uHalf;
      uniform float uDesk;
      varying vec3 vW;
      ${NOISE}
      float box(vec2 q){ vec2 d = abs(q) - uHalf.xy; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
      void main(){
        vec2 q = vW.xz;
        float r = length(q * vec2(1.0, 0.9));
        float away = box(q);
        // The further the edge that throws it, the softer the shadow.
        vec2 way = uKey.xz / uKey.y;
        float dark = 0.0;
        for (int i = 0; i < 9; i++) {
          float h = float(i) * 1.15;
          float soft = 0.25 + h * 0.42;
          dark = max(dark, smoothstep(soft, -soft, box(q + way * h)));
        }
        float touch = exp(-max(away, 0.0) * 0.2);
        // Slate, split and rubbed: dark, cold and quiet, so that all the warmth is on the model.
        float cleft = fbm(q * vec2(0.09, 0.13) + 3.0);
        float grit = noise(q * 3.1) * 0.5 + noise(q * 9.0) * 0.5;
        vec3 slate = mix(vec3(0.017, 0.018, 0.028), vec3(0.036, 0.037, 0.053), 0.3 + cleft * 0.25 + grit * 0.35);
        float pool = exp(-dot(q - vec2(-20.0, 8.0), q - vec2(-20.0, 8.0)) / 6200.0);
        vec3 c = slate * (vec3(0.86, 0.8, 0.82) * 3.6 * pool * (1.0 - dark * 0.93) + vec3(0.24, 0.25, 0.55) * (1.0 - 0.72 * touch));
        // The lamp on its polish.
        vec3 eye = normalize(cameraPosition - vW);
        vec3 bump = normalize(vec3((noise(q * 0.7) - 0.5) * 0.06, 1.0, (noise(q * 0.7 + 7.0) - 0.5) * 0.06));
        float sheen = pow(max(dot(normalize(uKey + eye), bump), 0.0), 34.0);
        c += vec3(1.0, 0.74, 0.5) * sheen * (0.012 + 0.03 * cleft) * pool * (1.0 - dark);
        gl_FragColor = vec4(c, uDesk * smoothstep(330.0, 120.0, r));
      }`,
  });

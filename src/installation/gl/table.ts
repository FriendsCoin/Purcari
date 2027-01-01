/**
 * The table the map lies on: oak, late in the afternoon, with the window of `window.ts` on
 * it, the shadow of a glass that stands out of the picture, and the block in its polish.
 */

import { ShaderMaterial } from 'three';
import { NOISE, type Uniforms } from './ground';
import { DAY, SUNLIGHT } from './window';

/** Oak, oiled and a hundred years old, and what stands in its polish. */
export const tableMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uKey, uHalf;
      uniform float uDesk, uTime;
      varying vec3 vW;
      ${NOISE}
      ${DAY}
      ${SUNLIGHT}
      float box(vec2 q){ vec2 d = abs(q) - uHalf.xy; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }

      // A board: its colour, and in w how far its surface gives way.
      vec4 oak(vec2 q){
        q = mat2(0.9976, 0.0698, -0.0698, 0.9976) * q;
        const float WIDE = 30.0;
        float n = floor(q.y / WIDE), own = hash(vec2(n, 3.0));
        float y = q.y - (n + 0.5) * WIDE, x = q.x + own * 900.0;
        float px = fwidth(q.y);
        // Cut through the rings of the trunk: where the board comes near its heart they
        // run out into arches.
        float heart = (own - 0.5) * 18.0 + 9.0 * (noise(vec2(x * 0.011, own * 31.0)) - 0.5);
        float deep = 3.0 + 17.0 * noise(vec2(x * 0.008, own * 17.0 + 5.0));
        float rings = length(vec2(y - heart, deep)) * 1.15 + 1.1 * noise(vec2(x * 0.045, y * 0.3 + own * 9.0)) + 0.35 * noise(vec2(x * 0.2, y * 1.3));
        float ring = fract(rings), year = hash(vec2(floor(rings), n));
        float late = smoothstep(0.05, 0.85, ring) * smoothstep(1.0, 0.88, ring);
        late = mix(late, 0.45, smoothstep(0.15, 0.55, fwidth(rings)));
        late *= 0.35 + 0.65 * year;
        float fine1 = smoothstep(0.5, 0.15, px * 6.5);
        float fibre = noise(vec2(x * 0.13, y * 2.6)) * 0.55 + mix(0.5, noise(vec2(x * 0.28, y * 6.5)), fine1) * 0.45;
        float pore = smoothstep(0.62, 0.88, noise(vec2(x * 0.5, y * 7.5 + own * 50.0))) * smoothstep(0.45, 0.12, px * 7.5) * (1.0 - 0.6 * late);
        // Flecks across the grain, where the saw has met a ray of the wood.
        float fleck = smoothstep(0.74, 0.9, noise(vec2(x * 0.5 + y * 0.2, y * 0.8 + own * 70.0))) * smoothstep(0.45, 0.7, noise(q * 0.03 + 9.0));
        vec3 c = mix(vec3(0.235, 0.137, 0.07), vec3(0.122, 0.064, 0.032), late * 0.8);
        c *= (0.66 + 0.62 * fibre) * (0.8 + 0.4 * hash(vec2(n, 11.0)));
        c *= 1.0 - 0.45 * pore;
        c = mix(c, c * 1.35 + vec3(0.012, 0.008, 0.004), fleck * 0.5);
        // Years of hands and glasses.
        c *= 0.78 + 0.42 * fbm(q * 0.03 + 40.0);
        float joint = (0.5 * WIDE - abs(y)) / max(px, 0.16);
        float gap = smoothstep(1.5, 0.3, joint);
        c *= (1.0 - 0.85 * gap) * (1.0 - 0.25 * smoothstep(1.2, 0.0, 0.5 * WIDE - abs(y)));
        return vec4(c, 0.5 * late + 0.5 * fibre - gap);
      }

      // A glass of red stands at the window, out of the picture. The sun throws it across
      // the table, long as shadows are by then: a dark rim, and inside it what the wine has
      // made of the light.
      vec3 glass(vec2 q, out float shade){
        float per = length(uKey.xz) / uKey.y;
        vec2 down = -normalize(uKey.xz);
        vec2 from = q - vec2(-143.0, -38.0);
        float along = dot(from, down), v = dot(from, vec2(-down.y, down.x));
        shade = 0.0;
        if (along < -12.0 || along > 90.0 || abs(v) > 16.0) return vec3(0.0);
        // Along its shadow, in heights of the glass.
        float h = along / per;
        float t = clamp((h - 17.0) / 22.0, 0.0, 1.0);
        float bowl = 13.2 * pow(t, 0.5) * (1.0 - 0.42 * pow(t, 1.8)) * step(17.0, h);
        float stem = 0.62 + 2.4 * smoothstep(5.0, 0.0, h) + 1.0 * smoothstep(14.0, 17.0, h) * step(h, 17.6);
        float r = max(bowl, stem * step(h, 18.0));
        // Further from what throws it the edge is softer.
        float soft = 0.22 + 0.016 * max(h, 0.0);
        float in1 = smoothstep(soft, -soft, abs(v) - r) * smoothstep(-0.4, 0.4, h);
        // The mouth of it is a ring, and is seen as one.
        vec2 mouth = vec2((h - 39.0) / 1.3, v / 7.9);
        float end = smoothstep(1.0 + soft * 0.4, 1.0 - soft * 0.2, length(mouth));
        in1 *= max(step(h, 39.0), end);
        float held = in1 * smoothstep(17.2, 18.4, h);
        float rim = in1 * smoothstep(-1.5 - soft, -0.25, abs(v) - r);
        float ring = smoothstep(0.34, 0.1, abs(length(mouth) - 0.95)) * step(abs(v), 9.0);
        float level = 28.6 - 0.012 * v * v;
        float wine = held * smoothstep(level + soft, level - soft, h);
        float skin = held * smoothstep(0.8, 0.0, abs(h - level));
        float foot = length(vec2(along / 7.6, v / 7.6));
        shade = max(max(in1 * (1.0 - held) * 0.74, rim * 0.72), max(held * 0.3, ring * 0.6));
        shade = max(shade, smoothstep(1.03, 0.95, foot) * (0.2 + 0.4 * smoothstep(0.8, 0.97, foot)));
        shade = max(shade, max(wine * 0.985, skin * 0.8));
        // Folds of light, gathered by the bowl into a bright curve that never quite stands.
        vec2 p = vec2(h * 0.3, v * 0.24);
        p += 0.55 * vec2(noise(p * 1.1 + uTime * 0.1), noise(p * 1.1 + 7.0 - uTime * 0.08));
        float fold = pow(max(1.0 - abs(2.0 * noise(p * 1.25) - 1.0), 0.0), 6.0) + 0.5 * pow(max(1.0 - abs(2.0 * noise(p * 2.4 + 3.0) - 1.0), 0.0), 8.0);
        float deep = smoothstep(0.0, 1.0, (r - abs(v)) / 7.0);
        float bent = (h - 25.6 + v * v * 0.07) / 0.6, inner = (h - 23.0 + v * v * 0.045) / 2.6;
        float curve = exp(-bent * bent) * smoothstep(8.8, 1.0, abs(v));
        float heart = exp(-inner * inner - v * v * 0.03);
        vec3 c = wine * (vec3(0.09, 0.0022, 0.006) * (0.5 + 0.8 * deep) + vec3(0.34, 0.016, 0.02) * (fold * 0.55 + heart) + vec3(0.9, 0.2, 0.075) * curve);
        c += held * (1.0 - wine) * vec3(0.6, 0.47, 0.32) * 0.3 * fold * deep;
        return c * (1.0 - rim * 0.6);
      }

      void main(){
        vec2 q = vW.xz;
        float away = box(q);
        vec4 board = oak(q);
        // The further the edge that throws it, the softer the shadow.
        vec2 way = uKey.xz / uKey.y;
        float dark = 0.0;
        for (int i = 0; i < 9; i++) {
          float h = float(i) * 1.15;
          float soft = 0.25 + h * 0.3;
          dark = max(dark, smoothstep(soft, -soft, box(q + way * h)));
        }
        float touch = exp(-max(away, 0.0) * 0.16);
        float sun = sunAt(vW) * (1.0 - dark * 0.97);
        float shade;
        vec3 wine = glass(q, shade);
        // The window is to the left, and the room goes dark away from it.
        float room = exp(-max(q.x + 90.0, 0.0) * 0.0042) * (0.55 + 0.45 * smoothstep(-190.0, -20.0, q.y));
        vec3 c = board.rgb * (SUN * uKey.y * 1.25 * sun * (1.0 - shade) + DUSK * 1.5 * room * (1.0 - 0.75 * touch));
        c += board.rgb * wine * sun * 7.0;
        // What the lit side of the model gives back to the wood next to it.
        c += board.rgb * vec3(0.5, 0.3, 0.14) * 0.3 * touch * smoothstep(0.0, 6.0, -uHalf.x - q.x + 6.0);

        // The polish: the block stands in it upside down, the sharper the nearer.
        vec3 eye = normalize(cameraPosition - vW);
        vec3 n = normalize(vec3((noise(q * 0.5) - 0.5) * 0.02, 1.0, (noise(q * 0.5 + 7.0) - 0.5) * 0.02 + (board.w - 0.5) * 0.012));
        vec3 back = reflect(-eye, n);
        float edge = 0.045 + 0.955 * pow(max(1.0 - max(dot(eye, n), 0.0), 0.0), 5.0);
        vec3 stood = vec3(0.075, 0.07, 0.085) * (1.0 + 2.0 * smoothstep(-0.2, -0.9, back.x));
        vec2 gap = vec2((-uHalf.x * sign(back.x) - q.x) / back.x, (-uHalf.y * sign(back.z) - q.y) / back.z);
        for (int i = 0; i < 2; i++) {
          float t = i == 0 ? gap.x : gap.y;
          if (t < 0.0 || t > 60.0) continue;
          vec3 hit = vW + back * t;
          float side = i == 0 ? abs(hit.z) - uHalf.y : abs(hit.x) - uHalf.x;
          float blur = 0.15 + t * 0.09;
          float on = smoothstep(blur, -blur, side) * smoothstep(8.2 + blur, 8.2 - blur, back.y * t);
          float deep = back.y * t;
          vec3 cut = mix(vec3(0.5, 0.44, 0.35), vec3(0.36, 0.24, 0.135), smoothstep(2.1, 2.9, deep));
          cut = mix(cut, vec3(0.04, 0.028, 0.022), smoothstep(6.2, 7.6, deep));
          float lit = i == 0 && back.x > 0.0 ? 0.95 : 0.16;
          stood = mix(stood, cut * (SUN * lit * sunAt(hit) + DUSK), on);
        }
        c += stood * edge * (0.75 + 0.5 * board.w) * 2.4;
        // Far from the window there is only the dark of the room.
        float far = length(q - vec2(-20.0, 0.0));
        c = mix(vec3(0.012, 0.009, 0.01), c, smoothstep(620.0, 210.0, far));
        // And in a flight by the sky there is no edge to it, only the dark it goes into.
        gl_FragColor = vec4(c, uDesk * (1.0 - smoothstep(380.0, 900.0, far)));
      }`,
  });

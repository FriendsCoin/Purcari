/**
 * One record, drawn as what it was: something heard is a bird on the wing,
 * something photographed is the pair of eyes that looked back at the flash.
 * Both collapse to points of light once they are too small to have a shape.
 */

import { CORDON } from '../bunches';
import { PETAL } from '../layouts';
import { LEAN } from './corolla';
import { SYNODIC } from '../moon';
import { CHANTS, PLUCK } from './harp';
import { DAY, SUNWARD } from './window';

const SIMPLEX_3D = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}

float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
`;

const PLACE = /* glsl */ `
attribute vec3 aTo, aColorFrom, aColorTo, aScatter;
attribute float aSizeFrom, aSizeTo;
attribute vec3 aWhen; // minute, day, whether it was dark
attribute vec3 aAxis;
attribute vec4 aTag; // seed, index, whether in doubt, size on the wing
attribute vec4 aWho;

uniform float uMorph, uArc, uTime, uScale, uDrift, uCreature, uPush;
uniform float uPicked, uSpread, uAloft;
// What is chosen, and how far the choice has taken hold.
uniform vec2 uDayPoint, uDayCursor, uSpecies, uStation, uKind, uSweep;
uniform vec2 uWindow;
uniform vec4 uMoonHeld; // the moon in the hand: phase, how firmly, how wide, when it was full
uniform float uPetal[24]; // how long each hour's petal stands against its full length
${PLUCK}
${LEAN}
uniform float uSpin, uWhirl, uAspect;
uniform vec4 uBaton; // where the hand is among the singers, and whether
uniform vec3 uGaze; // the pointer on the screen, and whether
uniform vec2 uSung[8];
uniform vec3 uPointer, uVia;
uniform float uCross, uMirror;
uniform float uWing; // birds have wings of their own here, and fly on them
uniform vec4 uHang[STATIONS]; // each station's bunch: how far it leans, where it hangs
uniform float uRipe;
uniform float uBeads; // here they are beads in a tube, and the sun falls on them
uniform float uRaised[STATIONS];

${SIMPLEX_3D}

float eased(float m, float seed){
  const float SPREAD = 0.55;
  float t = clamp(m * (1.0 + SPREAD) - seed * SPREAD, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

vec3 stream(vec3 p, float t){
  vec3 q = p * 0.034 + vec3(t * 0.05, t * 0.02, -t * 0.035);
  return vec3(snoise(q), 0.55 * snoise(q + 31.4), snoise(q + 67.1));
}

// The flock everybody joins on the way over: a long body, thick in the middle, that bends
// and rolls over on itself as flocks do. The same sum is done in ParticleField.
vec3 crossing(float seed, float t, float over){
  float along = seed * 2.0 - 1.0;
  float out1 = pow(fract(seed * 57.31), 0.6), round1 = fract(seed * 911.7) * 6.2831853;
  float full = 1.0 - along * along * 0.8;
  float wave = along * 2.7 + t * 0.55;
  vec2 across = vec2(cos(round1) * 14.0, sin(round1) * 21.0) * out1 * full + vec2(sin(wave) * 7.0, cos(wave * 0.8) * 9.0);
  float over1 = along * 1.5 + t * 0.2;
  across = mat2(cos(over1), sin(over1), -sin(over1), cos(over1)) * across;
  float turn = (t * 0.12 + 0.4) * over;
  vec2 flat1 = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(along * 40.0, across.y);
  return vec3(flat1.x, across.x, flat1.y);
}

// Where a record is at this moment and how it looks there.
vec3 pos, going, flow, next;
float e, mid, over, roll, alpha, size, hot;

void place(){
  going = vec3(0.0);
  roll = 0.0;
  alpha = 1.0;
  hot = 0.0;
  float aMinute = aWhen.x, aDay = aWhen.y;
  float aSpecies = aWho.x, aStation = aWho.y, aKind = aWho.z, aSeen = aWho.w;
  float aSeed = aTag.x, aIndex = aTag.y;
  e = eased(uMorph, aSeed);
  mid = sin(e * 3.14159265);
  pos = mix(position, aTo, e) + aScatter * mid * uArc;

  // Between stages the whole archive crosses the sky the camera is looking at.
  over = uCross * smoothstep(0.0, 0.36, e) * (1.0 - smoothstep(0.64, 1.0, e));
  if (over > 0.0) pos = mix(pos, uVia + crossing(aSeed, uTime, over) * uSpread, over);

  // On a string, a grain goes where the string goes.
  if (aAxis.x > 0.0 && aAxis.z == 0.0) {
    vec2 swing = pluck(aSpecies, pos.y - aAxis.y, aAxis.x, uTime);
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    pos += right * (swing.x + swing.y * (aSeed - 0.5) * 0.5) * uWhirl;
  }

  // On a petal, it goes out with the petal.
  if (aAxis.x < 0.0 && aAxis.z == 0.0) {
    vec2 shut = petalAt(aAxis.y, ${PETAL.shut.toFixed(4)});
    // A petal folded to one species takes its grains in with it.
    vec2 open = petalAt(aAxis.y * uPetal[int(-aAxis.x - 0.5)], leanOf(-aAxis.x - 1.0, uSweep));
    pos += vec3(normalize(pos.xz) * (open.x - shut.x), open.y - shut.y).xzy * uWhirl;
  }

  // Columns turn slowly about themselves. Under the hand they open, and a voice
  // goes up its singer as a ring.
  float stands = step(1e-4, abs(aAxis.z)) * uWhirl;
  float lifted = 0.0, voiced = 0.0;
  if (stands > 0.0) {
    vec2 arm = pos.xz - aAxis.xy;
    float by = uSpin * aAxis.z;
    float c = cos(by), s = sin(by);
    arm = mat2(c, s, -s, c) * arm;
    vec2 gap = aAxis.xy - uBaton.xz;
    lifted = exp(-dot(gap, gap) / 11.0) * uBaton.w;
    for (int i = 0; i < ${CHANTS}; i++) {
      float age = max(uTime - uChant[i].y, 0.0);
      float front = pos.y - age * 9.0;
      if (abs(aSpecies - uChant[i].x) < 0.5) voiced = max(voiced, max(swell(aSpecies, age - pos.y / 9.0), 0.5 * exp(-front * front * 0.4 - age * 0.6)));
    }
    arm *= 1.0 + (0.4 * lifted + 1.1 * voiced) * stands;
    pos.xz = aAxis.xy + arm;
    going = vec3(-arm.y, 0.0, arm.x) * aAxis.z * stands;
  }

  // A spark on a berry swings with its bunch.
  if (uRipe > 0.0) {
    vec4 hang = uHang[int(aStation + 0.5)];
    float on = uRipe * step(length(pos.xz - hang.zw), 8.5) * step(pos.y, ${CORDON.height.toFixed(1)});
    pos.xz += hang.xy * (${CORDON.height.toFixed(1)} - pos.y) * on;
  }

  pos.y += uRaised[int(aStation + 0.5)] * uBeads;

  // Birds ride a shared current, so neighbours turn together; animals sit still.
  // Where they fly by themselves nothing carries them.
  float still = max(aSeen * uCreature, (1.0 - aSeen) * uWing);
  flow = next = vec3(0.0);
  if (uDrift * (1.0 - still) > 1e-3) {
    flow = stream(pos, uTime) * uDrift * (1.0 - still);
    next = stream(pos, uTime + 0.35) * uDrift * (1.0 - still);
  }
  pos += flow;

  vec3 away = pos - uPointer;
  float d2 = dot(away, away);
  pos += normalize(away + 1e-4) * uPush * exp(-d2 / (25.0 * max(uPush, 1.0))) * (1.0 - still);

  // The dark bands that run through a murmuration: each bird rolls as its neighbour did.
  float flock = smoothstep(1.0, 4.0, uDrift) * uCreature * (1.0 - still);
  if (flock > 0.0) {
    float phase = dot(pos, vec3(0.13, 0.17, 0.09)) + 2.2 * snoise(pos * 0.025 + uTime * 0.05) - uTime * 1.8;
    roll = pow(max(0.5 + 0.5 * sin(phase), 0.0), 5.0) * flock;
  }

  size = mix(aSizeFrom, aSizeTo, e);
  // Whatever a record is where it comes from and where it goes, in between it is a bird.
  size = max(size, aTag.w * uAloft * (1.0 - aSeen) * smoothstep(0.0, 0.5, mid));

  // Eyes do not fly. They shut here and open again over there.
  alpha *= 1.0 - aSeen * uCreature * uCross * smoothstep(0.0, 0.1, uMorph) * (1.0 - smoothstep(0.86, 1.0, uMorph));

  float within = uWindow.x <= uWindow.y
    ? step(uWindow.x, aMinute) * step(aMinute, uWindow.y)
    : max(step(uWindow.x, aMinute), step(aMinute, uWindow.y));
  alpha *= mix(0.05, 1.0, within);

  if (uDayCursor.y > 0.0) {
    // On the way over everyone is seen. Down on the water a day waits for its turn.
    float down = uDayCursor.y * smoothstep(0.8, 0.99, e);
    alpha *= 1.0 - down * smoothstep(uDayCursor.x, uDayCursor.x + 1.0, aDay);
    hot = max(hot, down * exp(-max(uDayCursor.x - aDay, 0.0) * 0.9));
  }
  hot = max(hot, 0.8 * uDayPoint.y * step(abs(aDay - uDayPoint.x), 0.5));
  if (uSpecies.y > 0.0) {
    float hit = step(abs(aSpecies - uSpecies.x), 0.5);
    alpha *= mix(1.0, mix(0.06, 1.0, hit), uSpecies.y);
    size *= mix(1.0, mix(0.8, 1.8, hit), uSpecies.y);
  }
  if (uMoonHeld.y > 0.0) {
    // Of a moon in the hand only what was recorded in the dark under such a moon is left.
    float under = fract(0.5 + (aDay + aMinute / 1440.0 - uMoonHeld.w) / ${SYNODIC.toFixed(6)});
    float hit = aWhen.z * step(abs(fract(under - uMoonHeld.x + 0.5) - 0.5), uMoonHeld.z);
    alpha *= mix(1.0, mix(0.05, 1.0, hit), uMoonHeld.y);
    size *= mix(1.0, mix(0.8, 2.0, hit), uMoonHeld.y);
    hot = max(hot, 0.45 * hit * uMoonHeld.y);
  }
  alpha *= mix(1.0, mix(0.07, 1.0, step(abs(aStation - uStation.x), 0.5)), uStation.y);
  alpha *= mix(1.0, mix(0.04, 1.0, step(abs(aKind - uKind.x), 0.5)), uKind.y);
  if (uSweep.y > 0.0) {
    float gap = abs(aMinute - uSweep.x);
    gap = min(gap, 1440.0 - gap);
    float hit = exp(-gap * gap / 1500.0);
    hot = max(hot, hit * 0.4 * uSweep.y);
    alpha *= mix(1.0, 0.62 + 0.4 * hit, uSweep.y);
    size *= 1.0 + hit * 0.25 * uSweep.y;
  }
  // Whoever is singing lights up: a single record, or a whole species in the choir.
  for (int i = 0; i < 8; i++){
    if (abs(aIndex - uSung[i].x) < 0.5) hot = max(hot, exp(-max(uTime - uSung[i].y, 0.0) * 2.2) * 1.6);
  }
  for (int i = 0; i < ${CHANTS}; i++){
    if (abs(aSpecies - uChant[i].x) < 0.5) hot = max(hot, 0.5 * exp(-max(uTime - uChant[i].y, 0.0) * 1.2));
  }
  hot = max(hot, max(voiced * 1.3, lifted * 0.35) * stands);
  // Close by, on the way over, one that lit up would be a white hole in the flock.
  hot *= 1.0 - 0.8 * over;
  // While someone conducts, the rest of the choir holds back.
  alpha *= mix(1.0, 0.55 + 0.6 * max(lifted, voiced), uBaton.w * stands);
  // Passing before the glass they let what is written on it be read.
  if (stands > 0.0) {
    vec2 near = normalize(pos.xz - aAxis.xy + 1e-4), eye = normalize(cameraPosition.xz - aAxis.xy);
    alpha *= 1.0 - 0.72 * stands * smoothstep(0.55, 0.92, dot(near, eye));
  }
  // Whoever is not asked about shrinks to a crumb, and the others can be seen past it.
  size *= mix(1.0, 0.3 + 0.7 * smoothstep(0.1, 0.7, alpha), uBeads);
  hot = max(hot, 0.75 * uBeads * uSpecies.y * step(abs(aSpecies - uSpecies.x), 0.5));
  size *= 1.0 + hot * 0.45 + roll * 0.18;

  if (uPicked >= 0.0 && abs(aIndex - uPicked) < 0.5) {
    hot = 1.0;
    alpha = 1.4;
    size *= 2.2;
  }
}

/** How much of a wingspan can be made out at this size on the screen. */
float winged(float px){ return smoothstep(0.0, 0.6, uWing) * smoothstep(2.2, 4.6, px); }
`;

export const PARTICLE_VERTEX = /* glsl */ `
${PLACE}
varying vec3 vColor;
varying float vAlpha, vShape, vSeen, vSeed, vTurn, vBank, vHot;
varying vec3 vLook;

void main(){
  place();
  float aSeen = aWho.w, aSeed = aTag.x;
  vColor = mix(aColorFrom, aColorTo, e);
  vAlpha = alpha;
  vHot = hot;
  vSeen = aSeen;
  vSeed = aSeed;

  vec4 mv = viewMatrix * modelMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  // Bank into the turn: the sprite leans the way its neighbours are going.
  vec3 heading = (viewMatrix * vec4(next - flow + going * 0.8, 0.0)).xyz;
  vTurn = clamp(heading.x * 1.6, -0.55, 0.55) + (aSeed - 0.5) * 0.4 + roll * 0.25;
  vBank = roll;

  // The hand is a torch: eyes turn to it, and shine back the nearer it is.
  vec2 to = (uGaze.xy - gl_Position.xy / gl_Position.w) * vec2(uAspect, 1.0);
  float apart = length(to);
  float watch = uGaze.z * aSeen * uCreature * (1.0 - uMirror);
  vLook = vec3(to / (0.16 + apart), smoothstep(0.3, 0.05, apart)) * watch;
  vAlpha *= mix(1.0, 0.7 + 3.2 * exp(-apart * apart * 8.0), watch);
  size *= 1.0 + 0.9 * vLook.z;

  float px = size * uScale / max(-mv.z, 0.1);
  // A grain of no size is not a grain: its record is shown by something else here.
  vAlpha *= smoothstep(0.0, 0.05, size);
  vShape = uCreature * smoothstep(5.0, 10.0, px) * (1.0 - mid * 0.6 * step(0.5, aSeen));
  // Real wings are drawn elsewhere; the water never shows any, only that something
  // light went over.
  float bird = 1.0 - aSeen;
  vShape *= 1.0 - max(uWing, 0.8 * uMirror) * bird;
  vAlpha *= 1.0 - (uMirror > 0.5 ? 0.45 * uCreature : winged(px)) * bird;
  gl_PointSize = clamp(px * mix(1.0, 1.7, vShape * (1.0 - aSeen)), mix(1.6, 1.0, uBeads), 220.0);
}
`;

/**
 * One bird that can be any of them. Its vertices say only which part they belong to and
 * where on it they are; how long, how wide and how pointed is read from the table of the
 * species (`plumage.ts`). It looks along +z with its wings out along x.
 */
export const BIRD_VERTEX = /* glsl */ `
${PLACE}
uniform highp sampler2D uPlumage;
uniform float uDay;
attribute vec3 aWing; // across or along, down or round, and the part
attribute vec4 aGo; // which way it points, and how far it leans into the turn
varying vec3 vColor, vAt, vPart;
varying float vHot, vKind;

vec4 trait(int row){ return texelFetch(uPlumage, ivec2(int(aWho.x + 0.5), row), 0); }

void main(){
  place();
  float seed = aTag.x;
  vec4 centre = viewMatrix * modelMatrix * vec4(pos, 1.0);
  float px = size * uScale / max(-centre.z, 0.1);
  // Over the valley the nearest would be as big as a grove, and a flock is its shape.
  float huge = pow(max(px / (uScale * 0.0072), 1.0), -0.6 * uDay);
  size *= huge;
  px *= huge;
  // Whoever has been filtered out folds up and is gone.
  float shown = winged(px) * (1.0 - aWho.w) * (1.0 - uMirror) * smoothstep(0.1, 0.5, alpha);
  if (shown < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }

  vec4 wing = trait(0), tail = trait(1), body = trait(2), way = trait(3);

  // On its way between acts it looks where it is being taken.
  vec3 ahead = mix(aTo - position + aScatter * cos(e * 3.14159) * uArc, aGo.xyz * 4.0, smoothstep(0.7, 1.0, e));
  ahead += over * vec3(-(pos.z - uVia.z), 2.0, pos.x - uVia.x);
  vec3 fore = normalize(ahead + vec3(1e-4, 0.0, 0.0));
  float bank = aGo.w * smoothstep(0.7, 1.0, e);

  // Bouts of beating with a glide between them, long for a buzzard and none for a duck;
  // small birds shut their wings instead. Climbing, everybody works.
  float bout = mix(0.35 * sin(uTime * 0.9 + seed * 40.0), 0.6 * sin(uTime * 3.4 + seed * 40.0), way.z);
  float work = smoothstep(-0.1, 0.45, fore.y * 1.6 + bout + 0.36 - way.y * 0.62);
  float fold = way.z * (1.0 - work);
  float beat = uTime * way.x * (0.9 + 0.2 * seed) + seed * 60.0;
  float reach = mix(0.07, mix(0.5, 0.78, smoothstep(5.0, 15.0, way.x)), work);

  vec3 q = vec3(0.0);
  float a = aWing.x, b = aWing.y, part = aWing.z;
  if (part < 0.5) {
    float s = abs(a);
    float blunt = sqrt(max(1.0 - pow(s, 3.5), 0.0));
    float keen = pow(max(1.0 - s, 0.0), 0.62);
    float wide = wing.x * mix(blunt, keen, wing.y) * (1.0 + 0.14 * smoothstep(0.0, 0.3, s));
    float back = max(s - 0.42, 0.0) / 0.58;
    float lead = 0.13 + wing.z * (0.16 * smoothstep(0.0, 0.42, s) - 0.85 * pow(back, 1.5));
    // Stretched flat on the way down; on the way up the hand folds and trails behind.
    float upstroke = max(cos(beat), 0.0) * work;
    float arm = 0.12 + reach * sin(beat);
    float hand = arm * 0.85 + 0.03 - 0.75 * upstroke + reach * 0.3 * max(-cos(beat), 0.0);
    float out1 = min(s, 0.45) * (1.0 - 0.45 * fold);
    float out2 = max(s - 0.45, 0.0) * (1.0 - 0.3 * upstroke) * (1.0 - 0.75 * fold);
    q = vec3(
      sign(a) * (cos(arm) * out1 + cos(hand) * out2),
      sin(arm) * out1 + sin(hand) * out2,
      lead - b * wide - out2 * 0.5 * upstroke - fold * s * 0.55
    );
  } else if (part < 1.5) {
    // Rings from the point of the bill to the rump.
    float head = 0.22 + body.x;
    float r = body.y, g = body.z;
    vec2 at = a < 0.5 ? vec2(head + r + body.w, 0.006)
      : a < 1.5 ? vec2(head + r * 0.8, r * 0.55)
      : a < 2.5 ? vec2(head - r * 0.1, r)
      : a < 3.5 ? vec2(max(head - r * 1.5, 0.17), mix(g * 0.85, r * 0.7, smoothstep(0.03, 0.2, body.x)))
      : a < 4.5 ? vec2(0.08, g)
      : a < 5.5 ? vec2(-0.12, g * 0.82) : vec2(-0.3, g * 0.3);
    q = vec3(cos(b * 6.2831853) * at.y, sin(b * 6.2831853) * at.y * 0.92, at.x);
  } else if (part < 2.5) {
    float u = abs(a);
    float len = tail.x * (tail.y > 0.0 ? 1.0 - tail.y * 0.62 * (1.0 - pow(u, 1.6)) : max(1.0 + tail.y * 0.6 * pow(u, 0.7), 0.12));
    // Spread to glide and to turn.
    float fan = tail.z * (1.0 + 0.35 * (1.0 - work) * (1.0 - way.z) + 0.3 * abs(bank));
    q = vec3(a * mix(0.04, fan, b), 0.012, -0.24 - b * len);
  } else {
    q = vec3(a * 0.02, -0.02, -0.24 - b * tail.w * step(0.01, tail.w));
  }
  // The body gives way under the stroke, and a bird that has shut its wings drops.
  q.y -= 0.09 * reach * sin(beat) + 0.3 * way.z * cos(uTime * 3.4 + seed * 40.0);

  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), fore) + vec3(1e-4, 0.0, 0.0));
  vec3 top = cross(fore, side);
  float c = cos(bank), s = sin(bank);
  vec3 right = side * c - top * s;
  vec3 up = top * c + side * s;
  vec4 w = modelMatrix * vec4(pos + (right * q.x + up * q.y + fore * q.z) * size * 0.84 * shown, 1.0);

  vColor = mix(aColorFrom, aColorTo, e);
  // Rolled over, it shows the pale side of its wings: that is how a wave is seen.
  vHot = hot + 0.5 * smoothstep(0.85, 1.6, abs(aGo.w)) * (1.0 - uDay) * smoothstep(0.7, 1.0, e);
  vPart = aWing;
  vKind = aWho.x;
  vAt = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const BIRD_FRAGMENT = /* glsl */ `
uniform highp sampler2D uPlumage;
uniform float uDay;
uniform vec3 uSun, uGlow, uMid, uHorizon;
varying vec3 vColor, vAt, vPart;
varying float vHot, vKind;

vec4 ink(int row){ return texelFetch(uPlumage, ivec2(int(vKind + 0.5), row), 0); }

/** Whether a mark is worn here: see PLACE in plumage.ts. */
float worn(float where){
  float a = abs(vPart.x), b = vPart.y, part = vPart.z;
  if (part < 0.5) {
    if (abs(where - 4.0) < 0.5) return smoothstep(0.3, 0.38, b) * (1.0 - smoothstep(0.56, 0.64, b)) * smoothstep(0.1, 0.18, a) * (1.0 - smoothstep(0.74, 0.86, a));
    if (abs(where - 6.0) < 0.5) {
      // Seen from afar the stripes run together.
      float t = b * 2.6 + a * 0.5;
      float line = smoothstep(0.3, 0.6, abs(fract(t) - 0.5) * 2.0);
      return mix(line, 0.45, smoothstep(0.15, 0.5, fwidth(t))) * smoothstep(0.08, 0.16, a) * 0.6;
    }
    return 0.0;
  }
  if (part < 1.5) {
    if (abs(where - 1.0) < 0.5) return step(0.8, a) * (1.0 - smoothstep(2.6, 3.0, a));
    if (abs(where - 2.0) < 0.5) return smoothstep(4.9, 5.2, a);
    if (abs(where - 3.0) < 0.5) return smoothstep(0.1, -0.15, sin(b * 6.2831853)) * step(0.9, a) * (1.0 - smoothstep(4.0, 4.5, a));
    if (abs(where - 8.0) < 0.5) return 1.0 - step(0.9, a);
    return 0.0;
  }
  if (part < 2.5) {
    if (abs(where - 2.0) < 0.5) return 1.0 - smoothstep(0.3, 0.42, b);
    if (abs(where - 5.0) < 0.5) return smoothstep(0.55, 0.7, a);
    if (abs(where - 7.0) < 0.5) return 1.0;
    return 0.0;
  }
  return abs(where - 8.0) < 0.5 ? 1.0 : 0.0;
}

void main(){
  vec3 look = normalize(vAt - cameraPosition);
  vec3 n = cross(dFdx(vAt), dFdy(vAt));
  n /= max(length(n), 1e-12);
  // The side that is turned to the eye.
  n *= -sign(dot(n, look));

  float part = vPart.z, across = abs(vPart.x), down = vPart.y;
  bool above = part > 0.5 && part < 1.5 ? sin(down * 6.2831853) > 0.05 : gl_FrontFacing;
  vec4 back = ink(4), belly = ink(5), tip = ink(6), one = ink(7), two = ink(8);
  if (part < 0.5) {
    // The spread fingers of a soaring wing, once they are big enough to be seen.
    float finger = texelFetch(uPlumage, ivec2(int(vKind + 0.5), 0), 0).a;
    if (finger > 0.6 && across > 0.8 && fwidth(down) < 0.12 && fract(down * 5.0 + 0.2) > 0.68) discard;
  }
  // Under the wing the light comes through it and brings the colour of its back along.
  vec3 coat = above ? back.rgb : part > 0.5 && part < 1.5 ? belly.rgb : mix(belly.rgb, back.rgb, 0.45);
  if (part < 0.5) {
    float outer = smoothstep(back.a - 0.05, back.a + 0.05, across);
    coat = mix(coat, tip.rgb, outer * (above ? 1.0 : 0.75));
    coat = mix(coat, tip.rgb, 0.5 * smoothstep(0.66, 0.9, down));
  } else if (part > 1.5) coat = mix(coat, tip.rgb, part > 2.5 ? 1.0 : 0.4);
  else if (across < 0.9) coat = tip.rgb;
  coat = mix(coat, one.rgb, worn(one.a));
  coat = mix(coat, two.rgb, worn(two.a));
  // Brighter than life by night, when it is its own lamp, and plainer by day; and a
  // breath of the hour it was heard at.
  float grey = dot(coat, vec3(0.3, 0.59, 0.11));
  coat = max(mix(vec3(grey) * mix(vec3(1.0), vec3(1.08, 1.0, 0.86), uDay), coat, mix(1.2, 0.66, uDay)), 0.0);
  coat = mix(coat, vColor, 0.16);

  float sky = 0.5 + 0.5 * n.y;
  // By dusk each one carries its own light, brighter where the wing is laid open to the
  // eye, which is what makes a turning flock flicker.
  float open = abs(dot(n, look));
  vec3 own = coat * (0.09 + 0.6 * open * open + 0.34 * sky);
  // Lamplight from the ground under it and the dusk on its back; and white feathers are
  // held down, or a flock of doves is a cloud of torn paper.
  own *= mix(vec3(1.16, 0.86, 0.6), vec3(0.84, 0.9, 1.12), smoothstep(0.1, 0.9, sky));
  own /= 0.8 + 0.75 * dot(own, vec3(0.3, 0.59, 0.11));
  // By day it is darker than the sky, and the low sun comes through the feathers.
  float thin = part < 0.5 ? smoothstep(0.12, 0.7, across) : part > 1.5 ? 0.6 : 0.0;
  float through = pow(max(dot(look, uSun), 0.0), 5.0) * thin;
  float sunny = max(dot(n, uSun), 0.0);
  vec3 dark = coat * (0.035 + 0.12 * sky) + uMid * coat * 0.1 * sky + uGlow * coat * (0.55 * sunny + 0.8 * through);
  vec3 c = mix(own, dark, uDay);
  // Whoever is singing: white by night, and by day as if the sun had found it.
  c = mix(c, mix(vec3(1.0, 0.97, 0.9), vec3(1.0, 0.5, 0.1), uDay), min(vHot, 1.0) * 0.6) * (1.0 + vHot * mix(1.0, 0.1, uDay));
  // The air between: the far side of a flock is paler than the near one, or all of them
  // would seem to fly on one sheet of glass.
  float air = mix(0.52, 0.2, uDay) * (1.0 - exp(-pow(max(distance(vAt, cameraPosition) - 42.0, 0.0) / 72.0, 1.3)));
  c = mix(c, mix(uHorizon, uMid, smoothstep(0.0, 0.34, look.y)), air * (1.0 - 0.6 * min(vHot, 1.0)));
  // Nothing is blended with it: the empty alpha tells the shutter that this is a bird.
  gl_FragColor = vec4(c, 0.0);
}
`;

export const PARTICLE_FRAGMENT = /* glsl */ `
uniform float uTime, uDay, uCreature, uBeads;
${DAY}
varying vec3 vColor;
varying float vAlpha, vShape, vSeen, vSeed, vTurn, vBank, vHot;
varying vec3 vLook;

float bird(vec2 p){
  float c = cos(vTurn), s = sin(vTurn);
  p = mat2(c, -s, s, c) * p;
  // Wingbeats with a glide between them.
  float beat = uTime * (7.0 + vSeed * 5.0) + vSeed * 60.0;
  float flap = sin(beat) * smoothstep(-0.25, 0.45, sin(uTime * 0.7 + vSeed * 40.0)) * 0.55 + 0.12;
  // Rolled over, it stops beating and shows the whole of its wings.
  flap = mix(flap, 0.2, vBank);
  float x = abs(p.x);
  float y = p.y + 0.08;
  float wing = flap * x * 1.5 - (0.35 + flap) * x * x;
  float thick = mix(0.13, 0.015, smoothstep(0.0, 0.92, x)) * (1.0 + 0.35 * vBank * (1.0 - x));
  float w = smoothstep(thick + 0.05, thick - 0.03, abs(y - wing)) * smoothstep(0.98, 0.86, x);
  float body = smoothstep(0.17, 0.09, length(p * vec2(1.7, 0.95) + vec2(0.0, 0.08)));
  return max(w, body);
}

float eyes(vec2 p){
  float blink = step(0.035, fract(uTime * (0.09 + vSeed * 0.08) + vSeed * 9.0));
  // Whoever the hand is close to does not dare to.
  blink = max(blink, step(0.3, vLook.z));
  // The head turns: the pair moves over and draws together.
  p -= vLook.xy * vec2(0.26, 0.2);
  float wide = 0.34 * (1.0 - 0.3 * abs(vLook.x));
  float l = length(p - vec2(-wide, 0.0));
  float r = length(p - vec2(wide, 0.0));
  float dotted = exp(-l * l * 60.0) + exp(-r * r * 60.0);
  float halo = 0.22 * (exp(-l * l * 9.0) + exp(-r * r * 9.0));
  return (dotted * 1.5 + halo) * mix(0.12, 1.0, blink);
}

void main(){
  vec2 p = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
  float d = length(p);
  if (d > 1.0) discard;
  float k = 1.0 - d;
  float glow = pow(k, 2.4) * 0.42 + pow(k, 9.0) * 0.8;
  float form = vSeen > 0.5 ? eyes(p) : bird(p);
  // By daylight a bird is a silhouette, not a spark: too far off to have wings, it is
  // still a speck and not a mist.
  float day = uDay * uCreature * (1.0 - vSeen);
  float a = mix(mix(glow, smoothstep(0.08, 0.6, k), day), form, vShape);

  vec3 c = mix(vColor, vec3(1.0, 0.97, 0.9), vHot * 0.45) * (1.0 + vHot * 1.1);
  float ink = day * (0.86 + 0.1 * vShape) * (1.0 - vHot * 0.7);
  vec3 lit = mix(c * mix(1.0, 0.72, vShape * (1.0 - vSeen)), c * c * 0.2, ink);
  float cover = a * clamp(vAlpha, 0.0, 1.0);
  // A bird hides the one behind it; points of light add up.
  float solid = 0.75 * vShape * (1.0 - vSeen);
  gl_FragColor = vec4(lit * a * vAlpha, cover * mix(solid, 0.95, ink));
  if (uBeads > 0.0) {
    vec3 v = vec3(p, sqrt(max(1.0 - d * d, 0.0)));
    vec3 n = (vec4(v, 0.0) * viewMatrix).xyz;
    const vec3 KEY = vec3(${SUNWARD.toArray()
      .map(v => v.toFixed(4))
      .join(', ')});
    vec3 stuff = vColor * vColor * 0.62 * (0.8 + 0.4 * vSeed);
    float sun = smoothstep(-0.25, 1.0, dot(n, KEY));
    vec3 bead = stuff * (SUN * sun * 0.62 + DUSK * (1.1 + 0.7 * n.y) + vec3(0.1, 0.06, 0.03));
    // Glass beads: what goes in on the one side comes out warm on the other.
    bead += vColor * stuff * pow(max(dot(n, -KEY), 0.0), 2.0) * 0.5;
    bead += SUN * pow(max(dot(reflect(vec3(0.0, 0.0, -1.0), v), (viewMatrix * vec4(KEY, 0.0)).xyz), 0.0), 24.0) * 0.16;
    bead = mix(bead, vColor * 2.4, clamp(vHot, 0.0, 1.0) * 0.8);
    bead *= 0.16 + 0.84 * smoothstep(0.1, 0.7, vAlpha);
    float there = smoothstep(0.0, 0.05, vAlpha);
    gl_FragColor = mix(gl_FragColor, vec4(bead, 1.0) * there, uBeads);
  }
}
`;

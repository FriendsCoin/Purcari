/** Where something is looking, in radians. */
export interface Gaze {
  /** Clockwise from north, as a compass counts. */
  yaw: number;
  /** Up from the horizon. */
  pitch: number;
  /** Clockwise tip of the head. */
  roll: number;
}

const RAD = Math.PI / 180;

/**
 * Turns a phone's three orientation angles into where its back is pointing.
 *
 * The angles are a recipe, not three directions: turn by alpha, then tip by
 * beta, then roll by gamma. Held upright — which is how anyone aims a phone —
 * beta is ninety degrees, the first and last turn share an axis, and alpha
 * alone jumps by tens of degrees while the hand moves by three. So the recipe
 * is followed through to the direction it ends at, and the direction is what
 * gets read.
 *
 * `screen` is how far the page is turned in the frame of the phone, in degrees.
 */
export function gazeFrom(alpha: number, beta: number, gamma: number, screen = 0): Gaze {
  const cA = Math.cos(alpha * RAD);
  const sA = Math.sin(alpha * RAD);
  const cB = Math.cos(beta * RAD);
  const sB = Math.sin(beta * RAD);
  const cG = Math.cos(gamma * RAD);
  const sG = Math.sin(gamma * RAD);
  const cS = Math.cos(screen * RAD);
  const sS = Math.sin(screen * RAD);

  // East, north, up. `f` looks out of the back of the phone; `u` is the top of
  // the picture on it.
  const f = [-(cG * sA * sB + cA * sG), -(sA * sG - cA * cG * sB), -(cB * cG)];
  const u = [
    sS * (cA * cG - sA * sB * sG) - cS * cB * sA,
    sS * (cG * sA + cA * sB * sG) + cS * cA * cB,
    -sS * cB * sG + cS * sB,
  ];

  const pitch = Math.asin(Math.max(-1, Math.min(1, f[2])));
  // Looking straight up or down, the line of sight has no heading left in it,
  // and the top of the phone has all of it. Hand over between the two.
  const steep = Math.max(0, Math.min(1, (Math.abs(pitch) - 1.1) / 0.25));
  const flat = Math.hypot(f[0], f[1]) || 1;
  const tilt = -Math.sin(pitch);
  const yaw = Math.atan2(
    (f[0] / flat) * (1 - steep) + u[0] * tilt * steep,
    (f[1] / flat) * (1 - steep) + u[1] * tilt * steep
  );

  const right = [Math.cos(yaw), -Math.sin(yaw), 0];
  const level = [
    right[1] * f[2] - right[2] * f[1],
    right[2] * f[0] - right[0] * f[2],
    right[0] * f[1] - right[1] * f[0],
  ];
  const roll = Math.atan2(
    u[0] * right[0] + u[1] * right[1],
    u[0] * level[0] + u[1] * level[1] + u[2] * level[2]
  );
  return { yaw, pitch, roll };
}

/** The short way round from one bearing to another. */
export function turnTo(from: number, to: number): number {
  let off = (to - from) % (Math.PI * 2);
  if (off > Math.PI) off -= Math.PI * 2;
  if (off < -Math.PI) off += Math.PI * 2;
  return off;
}

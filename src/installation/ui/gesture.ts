/** What a phone can do that a mouse cannot. */

import { MathUtils } from 'three';

/**
 * A quick stroke up or down the screen turns the page: 1 is the next scene, -1 the one
 * before, 0 is no stroke but a drag, which belongs to the camera.
 */
export function flick(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (ms > 420 || Math.abs(dy) < 56 || Math.abs(dy) < Math.abs(dx) * 1.5) return 0;
  return dy < 0 ? 1 : -1;
}

/** Turns away from how the phone is usually held that count as all the way, degrees. */
const FULL = 20;

interface Asks {
  requestPermission?: () => Promise<string>;
}

/** The phone as a window: which way it is tipped, -1…1 to the right and up. */
export class Tilt {
  x = 0;
  y = 0;
  private usual: [number, number] | null = null;
  private goal: [number, number] = [0, 0];
  private stop: (() => void) | null = null;

  /**
   * Some phones say nothing until their owner has allowed it; `ask` says that now is a
   * good moment for the question. Others have the question too, but speak without it.
   */
  listen(ask: boolean): void {
    const Sensor = globalThis.DeviceOrientationEvent as unknown as Asks | undefined;
    if (!Sensor || !globalThis.matchMedia?.('(pointer: coarse)').matches) return;
    const start = () => {
      this.stop?.();
      const hear = (e: DeviceOrientationEvent) =>
        this.hear(e.beta, e.gamma, globalThis.screen?.orientation?.angle ?? 0);
      globalThis.addEventListener('deviceorientation', hear);
      this.stop = () => globalThis.removeEventListener('deviceorientation', hear);
    };
    start();
    if (ask)
      Sensor.requestPermission?.().then(
        answer => answer === 'granted' && start(),
        () => undefined
      );
  }

  /** `beta` is the tip towards its owner, `gamma` to the side, `angle` how the screen is turned. */
  hear(beta: number | null, gamma: number | null, angle: number): void {
    if (beta === null || gamma === null) return;
    // Past upright the angles swap over; nobody looks at a phone like that for long.
    if (Math.abs(beta) > 100 || Math.abs(gamma) > 80) return;
    const [x, y] =
      angle === 90
        ? [beta, -gamma]
        : angle === 270 || angle === -90
          ? [-beta, gamma]
          : [gamma, beta];
    this.usual ??= [x, y];
    // However it is held becomes the rest position after a while.
    this.usual[0] += (x - this.usual[0]) * 0.004;
    this.usual[1] += (y - this.usual[1]) * 0.004;
    this.goal = [
      MathUtils.clamp((x - this.usual[0]) / FULL, -1, 1),
      MathUtils.clamp((y - this.usual[1]) / FULL, -1, 1),
    ];
  }

  /** Once a frame; how far it has gone to the side since the last one. */
  follow(delta: number): number {
    const k = 1 - Math.exp(-delta * 7);
    const was = this.x;
    this.x += (this.goal[0] - this.x) * k;
    this.y += (this.goal[1] - this.y) * k;
    return this.x - was;
  }

  dispose(): void {
    this.stop?.();
    this.stop = null;
  }
}

/** A tick under the finger, where the phone has one. */
export const tick = (ms: number): void => {
  try {
    globalThis.navigator?.vibrate?.(ms);
  } catch {
    // Not allowed here, and nothing is lost.
  }
};

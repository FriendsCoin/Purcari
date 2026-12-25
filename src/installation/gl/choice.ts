import { Vector2 } from 'three';

/**
 * Something chosen, and how far the choice has taken hold. What was chosen stays known
 * while its effect fades, so nothing in the scene switches on or off in a single frame.
 * It is a uniform as it stands: x is the choice or -1, y runs from 0 to 1.
 */
export class Choice extends Vector2 {
  constructor() {
    super(-1, 0);
  }

  /** `glides` is for a choice that moves by itself, such as the hand of a clock. */
  follow(goal: number, delta: number, glides = false): this {
    // Another choice waits until this one has let go, unless they are the same thing moving.
    if (goal >= 0 && (glides || this.y < 0.05)) this.x = goal;
    const held = goal >= 0 && this.x === goal;
    const rate = held ? 7 : goal >= 0 ? 16 : 5;
    this.y += ((held ? 1 : 0) - this.y) * (1 - Math.exp(-delta * rate));
    if (!held && this.y < 0.004) this.set(-1, 0);
    return this;
  }
}

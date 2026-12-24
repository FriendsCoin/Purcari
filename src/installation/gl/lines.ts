import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  LineSegments,
} from 'three';

type P3 = [number, number, number];

/** Line soup with a colour per segment. */
export class Lines {
  private p: number[] = [];
  private c: number[] = [];
  private k = new Color();

  add(a: P3, b: P3, hex: string, level = 1) {
    this.p.push(...a, ...b);
    this.k.set(hex).multiplyScalar(level);
    for (let i = 0; i < 2; i += 1) this.c.push(this.k.r, this.k.g, this.k.b);
  }

  path(at: (t: number) => P3, steps: number, hex: string, level = 1) {
    for (let i = 0; i < steps; i += 1) this.add(at(i / steps), at((i + 1) / steps), hex, level);
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    return new LineSegments(
      g,
      new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
      })
    );
  }
}

export const circle =
  (r: number, y = 0, cx = 0, cz = 0) =>
  (t: number): P3 => [cx + Math.cos(t * Math.PI * 2) * r, y, cz + Math.sin(t * Math.PI * 2) * r];

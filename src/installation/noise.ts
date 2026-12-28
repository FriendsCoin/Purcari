/**
 * The shader's simplex noise, in JavaScript. Flocks drift on the GPU; to know
 * which bird is under the cursor the CPU has to work out the same drift.
 */

const mod289 = (x: number) => x - Math.floor(x / 289) * 289;
const permute = (x: number) => mod289((x * 34 + 1) * x);

export function snoise(x: number, y: number, z: number): number {
  const s = (x + y + z) / 3;
  const ix = Math.floor(x + s),
    iy = Math.floor(y + s),
    iz = Math.floor(z + s);
  const t = (ix + iy + iz) / 6;
  const x0 = x - ix + t,
    y0 = y - iy + t,
    z0 = z - iz + t;
  const gx = x0 >= y0 ? 1 : 0,
    gy = y0 >= z0 ? 1 : 0,
    gz = z0 >= x0 ? 1 : 0;
  const lx = 1 - gx,
    ly = 1 - gy,
    lz = 1 - gz;
  const i1 = [Math.min(gx, lz), Math.min(gy, lx), Math.min(gz, ly)];
  const i2 = [Math.max(gx, lz), Math.max(gy, lx), Math.max(gz, ly)];
  const mx = mod289(ix),
    my = mod289(iy),
    mz = mod289(iz);
  const corners = [[0, 0, 0], i1, i2, [1, 1, 1]];
  let sum = 0;
  corners.forEach(([ox, oy, oz], k) => {
    const dx = x0 - ox + k / 6,
      dy = y0 - oy + k / 6,
      dz = z0 - oz + k / 6;
    const m = Math.max(0.6 - dx * dx - dy * dy - dz * dz, 0);
    if (m === 0) return;
    const p = permute(permute(permute(mz + oz) + my + oy) + mx + ox);
    const j = p - 49 * Math.floor(p / 49);
    const a = Math.floor(j / 7),
      b = Math.floor(j - 7 * a);
    let hx = (a * 2) / 7 - 13 / 14,
      hy = (b * 2) / 7 - 13 / 14;
    const h = 1 - Math.abs(hx) - Math.abs(hy);
    if (h < 0) {
      const sx = Math.floor(hx) * 2 + 1,
        sy = Math.floor(hy) * 2 + 1;
      hx -= sx;
      hy -= sy;
    }
    const norm = 1.79284291400159 - 0.85373472095314 * (hx * hx + hy * hy + h * h);
    sum += m ** 4 * norm * (hx * dx + hy * dy + h * dz);
  });
  return 42 * sum;
}

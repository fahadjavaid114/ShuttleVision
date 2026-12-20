import type { Point } from "./model";
// Inverse perspective projection from the normalized court back to video pixels.
export function screen([a, b, c, d]: Point[], [u, v]: Point): Point {
  const dx = b[0] - c[0],
    dy = b[1] - c[1],
    ex = d[0] - c[0],
    ey = d[1] - c[1];
  const sx = a[0] - b[0] + c[0] - d[0],
    sy = a[1] - b[1] + c[1] - d[1];
  const det = dx * ey - ex * dy;
  const g = (sx * ey - ex * sy) / det,
    h = (dx * sy - sx * dy) / det;
  const coordinate = (i: number) =>
    (a[i] * (1 - u - v) + b[i] * (g + 1) * u + d[i] * (h + 1) * v) /
    (1 + g * u + h * v);
  return [coordinate(0), coordinate(1)];
}

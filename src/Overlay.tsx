import { identity, type Match, type Point } from "./model";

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
    (g * u + h * v);
  return [coordinate(0), coordinate(1)];
}
export function Overlay({ m, t }: { m: Match; t: number }) {
  const index = m.frames.findLastIndex((f) => f.t <= t);
  const last = m.frames[index];
  if (!last || t - last.t > 0.35) return null;
  return (
    <div className="absolute inset-0 pointer-events-none">
      {last.players.map((pt, s) => {
        if (!pt) return null;
        const id = identity(m, t, s);
        const [x, y] = screen(m.corners, pt);
        const color = id ? "#73d9ff" : "#c1f868";
        return (
          <div key={id}>
            {m.frames.slice(Math.max(0, index - 9), index).map((f, i) => {
              const prev = f.players[s];
              if (!prev || identity(m, f.t, s) !== id) return null;
              const [a, b] = screen(m.corners, prev);
              return (
                <span
                  key={i}
                  className="absolute rounded-full size-2"
                  style={{
                    left: a * 100 + "%",
                    top: b * 100 + "%",
                    background: color,
                    opacity: (i + 1) / 12,
                  }}
                />
              );
            })}
            <b
              className="dot"
              style={{
                left: x * 100 + "%",
                top: y * 100 + "%",
                background: color,
              }}
            >
              P{id + 1}
            </b>
          </div>
        );
      })}
    </div>
  );
}

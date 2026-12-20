import { identity, type Match } from "./model";

import { screen } from "./geometry";
export function Overlay({ m, t }: { m: Match; t: number }) {
  const position = (point: [number, number]) =>
    m.corners.length === 4 ? screen(m.corners, point) : point;
  const index = m.frames.findLastIndex((f) => f.t <= t);
  const last = m.frames[index];
  if (!last || t - last.t > 0.35) return null;
  return (
    <div className="absolute inset-0 pointer-events-none">
      {last.players.map((pt, s) => {
        if (!pt) return null;
        const id = identity(m, t, s);
        const [x, y] = position(pt);
        const color = id ? "#73d9ff" : "#c1f868";
        return (
          <div key={id}>
            {m.frames.slice(Math.max(0, index - 9), index).map((f, i) => {
              const prev = f.players[s];
              if (!prev || identity(m, f.t, s) !== id) return null;
              const [a, b] = position(prev);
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

import { identity, type Match, type Point } from "./model";
import { type Side } from "./model";
const colors = ["#c1f868", "#73d9ff"];
export const heatScale = [
  { color: "#54df82", label: "Less time" },
  { color: "#ffda45", label: "Moderate time" },
  { color: "#ff514e", label: "Most time" },
];
function intensity(n: number, peak: number) {
  return heatScale[n / peak > 2 / 3 ? 2 : n / peak > 1 / 3 ? 1 : 0].color;
}

export function ShotMap({ shots, side }: { shots: Point[]; side: Side }) {
  const counts = Array<number>(9).fill(0);
  const offset = side === 0 ? 0.5 : 0;
  for (const [x, y] of shots) {
    const col = Math.max(0, Math.min(2, Math.floor((y - offset) * 6)));
    const row = Math.min(2, Math.floor((1 - x) * 3));
    counts[row * 3 + col]++;
  }
  const peak = Math.max(...counts, 1);
  const start = side === 0 ? 300 : 50;
  return (
    <>
      <div className="mt-5 border-t border-[#354045] pt-4">
        <h3>Where Player {side + 1} sent the shuttle</h3>
        <p>
          {shots.length
            ? shots.length +
              " estimated shot" +
              (shots.length === 1 ? "" : "s") +
              " mapped on the opponent’s side."
            : "Couldn’t follow enough of the shuttle’s path to place any shots."}
        </p>
      </div>
      {shots.length > 0 && (
        <>
          <svg
            viewBox="0 0 600 300"
            role="img"
            aria-label={"Player " + (side + 1) + " estimated shot destinations"}
          >
            <rect width="600" height="300" fill="#103f38" />
            <rect
              x="50"
              y="24"
              width="500"
              height="252"
              fill="#196551"
              stroke="#bee5d5"
            />
            <text
              x={side === 0 ? 175 : 425}
              y="156"
              textAnchor="middle"
              fill="#bee5d5"
              fontSize="19"
            >
              Player {side + 1}
            </text>
            {counts.map((n, i) => (
              <g
                transform={`translate(${start + ((i % 3) * 250) / 3},${24 + Math.floor(i / 3) * 84})`}
                key={i}
              >
                <rect
                  width={250 / 3}
                  height="84"
                  fill={n ? intensity(n, peak) : "none"}
                  stroke="#bee5d5"
                  strokeWidth="1"
                />
                <text
                  x="42"
                  y="50"
                  textAnchor="middle"
                  fontSize="24"
                  fontWeight="700"
                  fill={n ? "#0c1113" : "#9cc7b9"}
                >
                  {n || "–"}
                </text>
              </g>
            ))}
            <path d="M300 8V292" stroke="#e9fcf7" strokeWidth="4" />
          </svg>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {heatScale.map(({ color }, i) => (
              <span key={color} className="inline-flex items-center gap-2">
                <i
                  className="size-3 rounded-sm"
                  style={{ backgroundColor: color }}
                />
                {["Fewer shots", "Moderate", "Most shots"][i]}
              </span>
            ))}
          </div>
          <small className="block mt-2">
            Each number counts shots near the receiver. A dash means none
            detected. These are estimated receiving areas, not exact landing
            points.
          </small>
        </>
      )}
    </>
  );
}
export function Court({
  match,
  time,
  heat,
}: {
  match: Match;
  time: number;
  heat?: Point[];
}) {
  const index = match.frames.findLastIndex((f) => f.t <= time);
  const frame = match.frames[index];
  const current = frame && time - frame.t < 0.35;
  const x = (p: Point) => 50 + p[1] * 500;
  const y = (p: Point) => 24 + (1 - p[0]) * 252;
  const bins = new Map<number, number>();
  for (const p of heat ?? []) {
    const cell =
      Math.min(24, Math.floor(p[1] * 25)) +
      25 * Math.min(12, Math.floor((1 - p[0]) * 13));
    bins.set(cell, (bins.get(cell) ?? 0) + 1);
  }
  const peak = Math.max(1, ...bins.values());
  return (
    <svg
      viewBox="0 0 600 300"
      className="w-full h-full"
      aria-label="Court with far baseline on left"
    >
      <rect width="600" height="300" fill="#103f38" />
      <rect x="50" y="24" width="500" height="252" fill="#196551" />
      <g stroke="#bee5d5" fill="none" strokeWidth="1.4">
        <path d="M50 24H550V276H50Z M226 24V276 M374 24V276 M50 150H226 M374 150H550" />
        <path d="M300 8V292" strokeWidth="4" />
      </g>
      {heat
        ? Array.from(bins).map(([cell, n]) => (
            <rect
              key={cell}
              x={50 + (cell % 25) * 20}
              y={24 + (Math.floor(cell / 25) * 252) / 13}
              width="20"
              height={252 / 13}
              fill={intensity(n, peak)}
            >
              <title>About {(n / 6).toFixed(1)} seconds here</title>
            </rect>
          ))
        : current && (
            <>
              {[0, 1].map((s) => {
                const p = frame.players[s];
                if (!p) return null;
                const id = identity(match, time, s);
                const trail = match.frames
                  .slice(Math.max(0, index - 18), index + 1)
                  .flatMap((f) => (f.players[s] ? [f.players[s]!] : []));
                return (
                  <g key={s} fill={colors[id]}>
                    <polyline
                      points={trail.map((v) => x(v) + "," + y(v)).join(" ")}
                      fill="none"
                      stroke={colors[id]}
                      strokeWidth="4"
                      opacity=".5"
                    />
                    <circle cx={x(p)} cy={y(p)} r="24" opacity=".18" />
                    <circle cx={x(p)} cy={y(p)} r="14" />
                    <text
                      x={x(p)}
                      y={y(p) + 4}
                      fill="#102523"
                      fontSize="11"
                      fontWeight="800"
                      textAnchor="middle"
                    >
                      P{id + 1}
                    </text>
                  </g>
                );
              })}
              {frame.shuttle && (
                <circle
                  cx={x(frame.shuttle)}
                  cy={y(frame.shuttle)}
                  r="5"
                  fill="white"
                />
              )}
            </>
          )}
    </svg>
  );
}

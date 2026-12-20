export type Point = [number, number];
export type Side = 0 | 1;
export type Frame = {
  t: number;
  players: (Point | null)[];
  shuttle?: Point | null;
};
export type Rally = {
  start: number;
  end: number;
  winner?: Side;
  estimated?: boolean;
};
export const types = [
  "Unknown",
  "Serve",
  "Clear",
  "Drop",
  "Smash",
  "Drive",
  "Lift",
  "Net shot",
  "Block",
  "Push",
];
export type Shot = { t: number; side: Side; type: string };
export type Match = {
  analyzed?: boolean;
  shirts?: string[];
  descriptions?: string[];
  shuttleMarks?: { t: number; point: Point }[];
  engine?: "YOLO" | "EfficientDet";
  rallies: Rally[];
  shots: Shot[];
  frames: Frame[];
  corners: Point[];
  switches: number[];
};
export function blank(): Match {
  return { rallies: [], shots: [], frames: [], corners: [], switches: [] };
}
export function clock(t: number) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
export function identity(m: Match, t: number, side: number) {
  return ((side + m.switches.filter((s) => s <= t).length) % 2) as Side;
}
export function at(m: Match, t: number) {
  const i = m.rallies.findIndex((r) => t >= r.start && t < r.end);
  return i;
}
export function samples(m: Match, a: number, b: number) {
  return m.frames.filter((f) => f.t >= a && f.t < b);
}
export function measure(m: Match, frames: Frame[], id: Side) {
  let distance = 0,
    seconds = 0;
  const positions: Point[] = [];
  let prev: Frame | undefined;
  let anchor: Point | undefined;
  for (const f of frames) {
    const side = identity(m, f.t, id);
    const p = f.players[side];
    const q = prev?.players[side];
    if (p) positions.push(p);
    if (prev && p && q && identity(m, prev.t, id) === side) {
      const dt = f.t - prev.t;
      const d = Math.hypot((p[0] - q[0]) * 5.18, (p[1] - q[1]) * 13.4);
      if (
        dt > 0 &&
        dt <= 0.45 &&
        d <= dt * 10 &&
        at(m, f.t) === at(m, prev.t)
      ) {
        // Keep the previous anchor so small, consistent steps still accumulate.
        anchor ??= q;
        const travel = Math.hypot(
          (p[0] - anchor[0]) * 5.18,
          (p[1] - anchor[1]) * 13.4,
        );
        if (travel >= 0.12) {
          distance += travel;
          anchor = p;
        }
        seconds += dt;
      } else anchor = p;
    } else anchor = p ?? undefined;
    prev = f;
  }
  return { distance, seconds, positions };
}
export function validRally(m: Match, r: Rally, duration: number, index = -1) {
  return (
    r.start >= 0 &&
    r.end > r.start &&
    r.end <= duration &&
    !m.rallies.some((v, i) => i !== index && v.start < r.end && v.end > r.start)
  );
}
export function demo() {
  const m = blank();
  let start = 0;
  for (const [i, length] of [12, 8, 17, 10, 14, 9, 19, 11].entries()) {
    const end = start + length;
    m.rallies.push({
      start,
      end,
      winner: ([0, 1, 0, 0, 1, 1, 0, 0] as Side[])[i],
    });
    for (let j = 0; j < length; j++)
      m.shots.push({
        t: start + j,
        side: ((j + i) % 2) as Side,
        type: j ? types[2 + ((j * 3 + i) % 8)] : "Serve",
      });
    for (let k = 0; k < (length + 3) * 10; k++) {
      const t = start + k / 10;
      const pos = (s: number, u: number): Point => [
        0.5 + 0.32 * Math.sin(u * 1.18 + s * 2),
        s ? 0.75 + 0.14 * Math.sin(u * 1.5) : 0.25 + 0.14 * Math.cos(u * 1.3),
      ];
      const j = Math.floor(k / 10),
        v = k / 10 - j;
      const a = pos((j + i) % 2, start + j),
        b = pos((j + i + 1) % 2, start + j + 1);
      m.frames.push({
        t,
        players: [pos(0, t), pos(1, t)],
        shuttle:
          j < length
            ? [a[0] * (1 - v) + b[0] * v, a[1] * (1 - v) + b[1] * v]
            : null,
      });
    }
    start = end + 3;
  }
  return m;
}

import { screen } from "./geometry.ts";
import type { Frame, Shot, Side, Point } from "./model";

export const width = 960,
  height = 540;
export type Spot = { x: number; y: number; t: number };
export type Flight = Spot[];

// A shuttle is small, bright and moves away from its previous background.
// Ignore static lines, highlights inside large white regions and camera cuts.
export function spots(
  before: Uint8Array,
  now: Uint8Array,
  after: Uint8Array,
  t: number,
) {
  const found: Spot[] = [];
  for (let y = 7; y < height - 7; y++) {
    for (let x = 7; x < width - 7; x++) {
      const i = y * width + x;
      const value = now[i];
      if (value < 130 || value - Math.max(before[i], after[i]) < 32) continue;
      if (
        value <= now[i - 1] ||
        value < now[i + 1] ||
        value <= now[i - width] ||
        value < now[i + width]
      )
        continue;
      let contrast = 0,
        neighbors = 0;
      for (let dy = -6; dy <= 6; dy += 3) {
        for (let dx = -6; dx <= 6; dx += 3) {
          const j = i + dy * width + dx;
          if (now[j] < value - 36) contrast++;
          if (now[j] > 115 && now[j] - Math.max(before[j], after[j]) > 20)
            neighbors++;
        }
      }
      if (contrast < 15 || neighbors > 11) continue;
      if (found.some((p) => Math.abs(x - p.x) < 6 && Math.abs(y - p.y) < 6))
        continue;
      found.push({ x, y, t });
      if (found.length > 150) return [];
    }
  }
  return found.filter(
    (a) =>
      found.filter((b) => a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 21)
        .length <= 2,
  );
}
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

// Extend a short straight segment using its velocity. Permit one missed
// observation, gradual deceleration and a small amount of vertical curvature.
export function flights(rows: Spot[][]) {
  const paths: Flight[] = [];
  const used = new Set<Spot>();
  for (let i = 0; i < rows.length - 3; i++) {
    for (const first of rows[i]) {
      if (used.has(first)) continue;
      let best: Flight = [];
      for (const next of rows[i + 1]) {
        const speed = distance(first, next) / (next.t - first.t);
        if (speed < 95 || speed > 1750 || used.has(next)) continue;
        const path = [first, next];
        let skipped = 0;
        for (let j = i + 2; j < rows.length && skipped < 2; j++) {
          const b = path.at(-1)!,
            a = path.at(-2)!;
          let pick: Spot | undefined,
            minimum = Infinity;
          for (const p of rows[j]) {
            if (used.has(p) || p.t - b.t > 0.105) continue;
            const ratio = (p.t - b.t) / (b.t - a.t);
            const dx = (b.x - a.x) * ratio,
              dy = (b.y - a.y) * ratio;
            const error = Math.hypot(p.x - b.x - dx, p.y - b.y - dy);
            if (
              error < minimum &&
              error < 3.6 + Math.hypot(dx, dy) * 0.23 &&
              distance(p, b) > 1.8
            ) {
              minimum = error;
              pick = p;
            }
          }
          if (pick) {
            path.push(pick);
            skipped = 0;
          } else skipped++;
        }
        if (path.length > best.length) best = path;
      }
      if (best.length < 5 || distance(first, best.at(-1)!) < 48) continue;
      paths.push(best);
      for (const p of best) used.add(p);
    }
  }
  return paths;
}

// Match short occlusions to a nearby detection without inventing a track.
function nearest(frames: Frame[], t: number, side: Side) {
  const index = Math.round(t * 6);
  return frames
    .slice(Math.max(0, index - 2), index + 3)
    .filter(
      (f) => f.boxes?.[side] && f.players[side] && Math.abs(f.t - t) < 0.26,
    )
    .sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
}

export function classify(
  path: Flight,
  frames: Frame[],
  corners: Point[],
): Shot | null {
  if (path.length < 5) return null;
  const first = path[0],
    last = path.at(-1)!;
  const dt = last.t - first.t;
  const span = distance(first, last);
  if (dt < 0.095 || dt > 1.15 || span < 62) return null;
  const speed = span / dt;
  // Reject glints moving with a player's clothes and broken tracks.
  const clear = path.filter((p) =>
    ([0, 1] as const).every((id) => {
      const box = nearest(frames, p.t, id)?.boxes?.[id];
      return (
        box &&
        (p.y < box[1] - 4 ||
          p.y > box[1] + box[2] ||
          Math.abs(p.x - box[0]) > box[2] * 0.32)
      );
    }),
  );
  if (
    clear.length < 2 ||
    path.slice(1).reduce((d, p, i) => d + distance(path[i], p), 0) > span * 1.22
  )
    return null;
  for (const side of [0, 1] as const) {
    const other = side === 0 ? 1 : 0;
    const hitter = nearest(frames, first.t, side),
      receiver = nearest(frames, last.t, other);
    const origin = hitter?.boxes?.[side],
      target = receiver?.boxes?.[other];
    if (!origin || !target) continue;
    const [x, top, h] = origin,
      [rx, ry, rh] = target;
    const startGap = Math.hypot(first.x - x, first.y - top - h * 0.35);
    const endGap = Math.hypot(last.x - rx, last.y - ry - rh * 0.5);
    if (startGap > h * 1.4 || endGap > rh * 1.4) continue;
    if (
      Math.hypot(last.x - x, last.y - top - h * 0.35) < startGap + 0.2 * h ||
      Math.hypot(first.x - rx, first.y - ry - rh * 0.5) < endGap + 0.16 * rh
    )
      continue;
    const depth = receiver.players[other]![1];
    // Use lateral shuttle position at the receiver's estimated depth.
    const left = screen(corners, [0, depth])[0],
      right = screen(corners, [1, depth])[0];
    const across = (last.x / width - left) / (right - left);
    if (across < 0 || across > 1) continue;
    const destination: Point = [across, depth];
    const fromBack = Math.abs(hitter.players[side]![1] - 0.5) > 0.2;
    const travel =
      dt +
      Math.max(0, startGap - 0.55 * h) / speed +
      Math.max(0, endGap - 0.65 * rh) / speed;
    // Allow a short missing lead-in when the shuttle first emerges from a player.
    const lead = Math.min(0.15, (0.9 * h) / speed);
    const projectedY =
      first.y - ((path[2].y - first.y) * lead) / (path[2].t - first.t);
    const overhead = Math.min(first.y, projectedY) < top + 0.3 * h;
    const highArc = path.some((p) => p.y < first.y - 0.4 * h);
    const diving =
      last.y > first.y + 0.45 * h || (side === 1 && last.y > ry + 0.35 * rh);
    let type = "Other";
    if (fromBack && overhead && !highArc) {
      if (diving && speed >= 415 && travel <= 0.54) type = "Smash";
      else if (Math.abs(depth - 0.5) < 0.19 && travel >= 0.36 && speed < 385)
        type = "Drop";
    }
    return { side, type, t: first.t, destination };
  }
  return null;
}
export function shotsFrom(paths: Flight[], frames: Frame[], corners: Point[]) {
  const shots: Shot[] = [];
  for (const path of paths) {
    const hit = classify(path, frames, corners);
    if (!hit) continue;
    const previous = shots.at(-1);
    if (
      previous &&
      hit.t - previous.t < (previous.side === hit.side ? 0.55 : 0.19)
    )
      continue;
    shots.push(hit);
  }
  return { shots };
}

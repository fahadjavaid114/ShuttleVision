import type { Frame, Rally } from "./model";

// Compare positions over half a second to reduce detector jitter.
// Require a sustained lull between bursts, keeping quiet moments within a rally.
export function splitRallies(frames: Frame[], duration: number): Rally[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const bursts: { start: number; end: number; hits: number }[] = [];
  let visible = 0;
  for (let i = 3; i < frames.length; i++) {
    const before = frames[i - 3],
      after = frames[i];
    const dt = after.t - before.t;
    if (dt <= 0 || dt > 0.8) continue;
    const speeds: number[] = [];
    for (const id of [0, 1]) {
      const a = before.players[id],
        b = after.players[id];
      if (!a || !b) continue;
      const speed = Math.hypot((b[0] - a[0]) * 5.18, (b[1] - a[1]) * 13.4) / dt;
      if (speed < 10) speeds.push(speed);
    }
    if (!speeds.length) continue;
    visible++;
    if (Math.max(...speeds) < 1.85 && speeds.reduce((s, v) => s + v, 0) < 2.7)
      continue;
    const last = bursts.at(-1);
    if (last && before.t - last.end < 2.6) {
      last.end = after.t;
      last.hits++;
    } else bursts.push({ start: before.t, end: after.t, hits: 1 });
  }
  if (!visible) return [];
  const plays = bursts.filter((b) => b.hits >= 3 && b.end - b.start >= 0.85);
  if (!plays.length) return [];
  if (plays.length === 1) return [{ start: 0, end: duration, estimated: true }];
  return plays.map(({ start, end }) => ({
    start: Math.max(0, start - 1),
    end: Math.min(duration, end + 0.65),
    estimated: true,
  }));
}

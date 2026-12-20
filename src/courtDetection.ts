import type { Point } from "./model";
import { screen } from "./geometry.ts";

type Line = { offset: number; slope: number; votes: number };
const width = 640,
  height = 360;

// Vote for straight lines using narrow, bright ridges. Separate the two axes
// so a baseline cannot be mistaken for a sideline.
function peaks(pixels: Point[], vertical: boolean) {
  const candidates: Line[] = [];
  const limit = vertical ? width : height;
  const center = vertical ? height / 2 : width / 2;
  const range = vertical ? 80 : 12;
  const bins = new Uint16Array(limit);
  for (let step = -range; step <= range; step++) {
    const slope = step / 100;
    bins.fill(0);
    for (const [u, v] of pixels) {
      const k = Math.round(v - slope * (u - center));
      if (k >= 0 && k < limit) bins[k]++;
    }
    for (let k = 2; k < limit - 2; k++) {
      const votes = bins[k - 1] + bins[k] + bins[k + 1];
      if (votes > 45 && bins[k] >= bins[k - 1] && bins[k] >= bins[k + 1])
        candidates.push({ offset: k, slope, votes });
    }
  }
  const result: Line[] = [];
  for (const line of candidates.sort((a, b) => b.votes - a.votes)) {
    if (
      result.some(
        (p) =>
          Math.abs(p.offset - line.offset) < (vertical ? 5 : 3) &&
          Math.abs(p.slope - line.slope) < 0.06,
      )
    )
      continue;
    result.push(line);
    if (result.length === 24) break;
  }
  return result;
}
function intersect(side: Line, base: Line): Point {
  const x =
    (side.offset +
      side.slope * (base.offset - (base.slope * width) / 2 - height / 2)) /
    (1 - side.slope * base.slope);
  return [x, base.offset + base.slope * (x - width / 2)];
}

export function findCourt(rgba: Uint8ClampedArray) {
  const bright = new Uint8Array(width * height);
  for (let i = 0; i < bright.length; i++)
    bright[i] = Math.min(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  const vertical: Point[] = [],
    horizontal: Point[] = [];
  const masks = [new Uint8Array(bright.length), new Uint8Array(bright.length)];
  for (let y = 4; y < height - 4; y++) {
    for (let x = 4; x < width - 4; x++) {
      const i = y * width + x;
      if (bright[i] < 116) continue;
      for (const axis of [0, 1]) {
        const stride = axis ? 1 : width;
        if (
          bright[i] - Math.max(bright[i - stride * 4], bright[i + stride * 4]) <
          29
        )
          continue;
        if (axis) vertical.push([y, x]);
        else horizontal.push([x, y]);
        for (let j = -2; j <= 2; j++) masks[axis][i + j * stride] = 1;
      }
    }
  }
  const sides = peaks(vertical, true),
    bases = peaks(horizontal, false);
  function support(a: Point, b: Point, axis: number) {
    let hits = 0;
    for (let j = 0; j < 50; j++) {
      const t = (j + 0.5) / 50,
        x = Math.round(a[0] + (b[0] - a[0]) * t),
        y = Math.round(a[1] + (b[1] - a[1]) * t);
      if (x >= 0 && x < width && masks[axis][y * width + x]) hits++;
    }
    return hits / 50;
  }
  let best = 0,
    corners: Point[] = [];
  for (const far of bases.filter((l) => l.offset < height * 0.61)) {
    for (const near of bases.filter(
      (l) => l.offset > height * 0.56 && l.offset - far.offset > height * 0.23,
    )) {
      for (const left of sides.filter(
        (l) => l.slope < 0.1 && l.offset < width * 0.5,
      )) {
        for (const right of sides.filter(
          (l) => l.slope > -0.1 && l.offset > width * 0.5,
        )) {
          const a = intersect(left, far),
            b = intersect(right, far),
            c = intersect(right, near),
            d = intersect(left, near);
          const quad = [a, b, c, d];
          const ratio = (c[0] - d[0]) / (b[0] - a[0]);
          if (
            b[0] - a[0] < 100 ||
            ratio < 1.03 ||
            ratio > 3.8 ||
            quad.some(([x, y]) => x < 0 || x >= width || y < 0 || y >= height)
          )
            continue;
          const edges = [
            support(a, b, 0),
            support(d, c, 0),
            support(a, d, 1),
            support(b, c, 1),
          ];
          if (Math.min(...edges) < 0.36) continue;
          const across = (v: number) =>
            support(screen(quad, [0, v]), screen(quad, [1, v]), 0);
          const along = (u: number, start = 0, end = 1) =>
            support(screen(quad, [u, start]), screen(quad, [u, end]), 1);
          // Check the short service lines, split center lines and doubles alleys.
          const short = 4.72 / 13.4,
            alley = 0.46 / 5.18;
          const service = across(short) + across(1 - short);
          const center = along(0.5, 0, short) + along(0.5, 1 - short, 1);
          if (service < 0.65 || center < 0.55) continue;
          const extensions =
            along(0, -0.09, -0.015) +
            along(1, -0.09, -0.015) +
            along(0, 1.015, 1.09) +
            along(1, 1.015, 1.09);
          const evidence = [far, near, left, right].reduce(
            (sum, l) => sum + Math.min(1, l.votes / 360),
            0,
          );
          const score =
            1.4 * evidence +
            edges.reduce((s, v) => s + v, 0) +
            service +
            0.65 * center -
            0.48 * extensions -
            8 * Math.abs(far.slope - near.slope) +
            0.8 * (along(-alley) + along(1 + alley)) +
            0.4 * (across(0.76 / 13.4) + across(1 - 0.76 / 13.4));
          if (score > best) {
            best = score;
            corners = quad.map(([x, y]) => [x / width, y / height]);
          }
        }
      }
    }
  }
  // Refine the outer boundaries when the parallel doubles service line wins.
  if (corners.length) {
    const pixels = corners.map(([x, y]): Point => [x * width, y * height]);
    const depth = pixels[3][1] - pixels[0][1];
    const nearWidth = pixels[2][0] - pixels[3][0];
    const farWidth = pixels[1][0] - pixels[0][0];
    const snap = (i: number) => {
      const p = pixels[i],
        q = pixels[3 - i];
      return sides.find(
        (line) =>
          Math.abs(line.offset + line.slope * (p[1] - height / 2) - p[0]) <
            farWidth * 0.055 &&
          Math.abs(line.offset + line.slope * (q[1] - height / 2) - q[0]) <
            nearWidth * 0.055,
      );
    };
    const l = snap(0),
      r = snap(1);
    if (l && r) {
      const refine = (i: number, j: number, sign: number, limit: number) => {
        const y = (pixels[i][1] + pixels[j][1]) / 2;
        let bestSupport = 0;
        let pair = [pixels[i], pixels[j]];
        for (let delta = -4; delta <= limit; delta++) {
          for (let step = -10; step <= 10; step++) {
            const base = {
              offset: y + sign * delta,
              slope: step / 100,
              votes: 0,
            };
            const start = intersect(l, base),
              end = intersect(r, base);
            let contrast = 0;
            for (let k = 0; k < 60; k++) {
              const x = Math.round(start[0] + ((end[0] - start[0]) * k) / 60);
              const row = Math.round(
                base.offset + base.slope * (x - width / 2),
              );
              const idx = row * width + x;
              if (row >= 3 && row < height - 3)
                contrast += Math.min(
                  1,
                  Math.max(
                    0,
                    (bright[idx] -
                      Math.max(
                        bright[idx - 3 * width],
                        bright[idx + 3 * width],
                      )) /
                      70,
                  ),
                );
            }
            const strength =
              0.48 * support(start, end, 0) +
              (0.52 * contrast) / 60 +
              (0.18 * delta) / limit -
              0.004 * Math.abs(step);
            if (
              strength > Math.max(0.61, bestSupport) &&
              start[1] >= 0 &&
              end[1] < height &&
              start[1] < height &&
              end[1] >= 0
            ) {
              bestSupport = strength;
              pair = [start, end];
            }
          }
        }
        return pair;
      };
      const [a, b] = refine(0, 1, -1, (depth * 0.072 * farWidth) / nearWidth);
      const [d, c] = refine(3, 2, 1, (depth * 0.072 * nearWidth) / farWidth);
      if ([a, b, c, d].every(([x]) => x >= 0 && x < width))
        corners = [a, b, c, d].map(([x, y]) => [x / width, y / height]);
    }
  }
  return { score: best, corners };
}

export async function detectCourt(
  video: HTMLVideoElement,
  signal: AbortSignal,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const results: ReturnType<typeof findCourt>[] = [];
  for (const fraction of [0.06, 0.4, 0.75]) {
    signal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      video.onerror = () => reject(Error("Could not read the court."));
      video.currentTime = fraction * video.duration;
    });
    ctx.drawImage(video, 0, 0, width, height);
    const result = findCourt(ctx.getImageData(0, 0, width, height).data);
    if (result.score >= 9.4) results.push(result);
  }
  return results
    .sort((a, b) => b.score - a.score)
    .find((r) =>
      results.some(
        (other) =>
          other !== r &&
          r.corners.every(
            ([x, y], i) =>
              Math.hypot(x - other.corners[i][0], y - other.corners[i][1]) <
              0.035,
          ),
      ),
    )?.corners;
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { splitRallies } from "../src/rallies.ts";
import { screen } from "../src/geometry.ts";
import { project } from "../src/tracking.ts";
import { findCourt } from "../src/courtDetection.ts";

test("projected video markers round-trip back to the court", () => {
  const corners = [
    [0.36, 0.39],
    [0.65, 0.38],
    [0.76, 0.94],
    [0.24, 0.92],
  ];
  const map = project(corners);
  for (const p of [
    [0, 0],
    [1, 1],
    [0.7, 0.32],
    [0.25, 0.8],
  ]) {
    const q = map(screen(corners, p));
    assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6);
  }
});
test("no court or rallies on a blank recording", () => {
  const image = new Uint8ClampedArray(640 * 360 * 4);
  assert.deepEqual(findCourt(image).corners, []);
  assert.deepEqual(splitRallies([], 4), []);
});
function recording(rest) {
  return Array.from({ length: 60 + rest }, (_, i) => {
    const step = Math.max(0, i - 30 - rest) + Math.min(i, 30);
    return {
      t: i / 6,
      players: [[0.5 + 0.28 * Math.sin(step * 0.5), 0.3], null],
    };
  });
}
test("a short pause stays within one playable rally", () => {
  assert.deepEqual(splitRallies(recording(6), 11), [
    { start: 0, end: 11, estimated: true },
  ]);
});
test("sustained breaks yield two separate clips with or without lines", () => {
  for (const calibrated of [true, false]) {
    const clips = splitRallies(recording(30), 15, calibrated);
    assert.equal(clips.length, 2);
    assert.ok(clips[0].end < clips[1].start);
    assert.ok(clips[1].end <= 15);
  }
});

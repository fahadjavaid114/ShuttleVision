import { test } from "node:test";
import assert from "node:assert/strict";

test("suppress detection jitter while accumulating slow movement", () => {
  const frames = [0, 0.01, 0, 0.01, 0.02, 0.03].map((x, i) => ({
    t: i / 6,
    players: [[x, 0.2], null],
  }));
  assert.equal(measure(blank(), frames.slice(0, 4), 0).distance, 0);
  assert.ok(measure(blank(), frames, 0).distance > 0.15);
});
import { blank, measure, validRally, identity, at } from "../src/model.ts";
import { project } from "../src/tracking.ts";

test("map camera quadrilateral to court and preserve its center", () => {
  const corners = [
    [0.2, 0],
    [0.8, 0],
    [1, 1],
    [0, 1],
  ];
  const map = project(corners);
  const expected = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  corners.forEach((p, i) =>
    map(p).forEach((v, j) => assert.ok(Math.abs(v - expected[i][j]) < 1e-6)),
  );
  assert.ok(Math.abs(map([0.5, 0.375])[1] - 0.5) < 1e-6);
  assert.throws(() => project(corners.reverse()));
});
test("exclude long gaps and changes of ends from distance", () => {
  const m = blank();
  m.switches = [1.1];
  const frames = [0, 0.2, 1, 1.2].map((t, i) => ({
    t,
    players: [
      [i * 0.1, 0.2],
      [0.4, 0.8],
    ],
  }));
  assert.equal(identity(m, 1.2, 0), 1);
  const result = measure(m, frames, 0);
  assert.ok(Math.abs(result.distance - 0.518) < 1e-6);
  assert.equal(result.seconds, 0.2);
});
test("touching rallies can share a boundary without sharing a shot", () => {
  const m = blank();
  m.rallies = [{ start: 1, end: 2 }];
  assert.equal(at(m, 2), -1);
  assert.ok(validRally(m, { start: 2, end: 4 }, 4));
  assert.ok(!validRally(m, { start: 1.9, end: 4 }, 4));
  assert.ok(!validRally(m, { start: 2, end: 5 }, 4));
});

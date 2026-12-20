import { test } from "node:test";
import assert from "node:assert/strict";
import {
  shotsFrom,
  classify,
  spots,
  flights,
  width,
  height,
} from "../src/flights.ts";

const court = [
  [0.3, 0.4],
  [0.7, 0.4],
  [0.85, 0.9],
  [0.15, 0.9],
];
function players(nearDepth) {
  return Array.from({ length: 12 }, (_, i) => ({
    t: i / 6,
    players: [
      [0.5, 0.1],
      [0.5, nearDepth],
    ],
    boxes: [
      [480, 125, 70],
      [480, 285, 100],
    ],
  }));
}
function path(duration, reverse = false) {
  return Array.from({ length: 9 }, (_, i) => ({
    t: 0.25 + (i / 8) * duration,
    x: 470 + i * 2,
    y: reverse ? 265 - i * 13 : 110 + i * 25,
  }));
}
test("a fast downward flight and a slower front-court flight count separately", () => {
  const smash = classify(path(0.32), players(0.85), court);
  const drop = classify(path(0.68), players(0.61), court);
  assert.equal(smash.type, "Smash");
  assert.equal(drop.type, "Drop");
  assert.equal(smash.side, 0);
  assert.equal(drop.destination[1], 0.61);
  assert.equal(
    shotsFrom([path(0.32), path(0.32)], players(0.85), court).shots.length,
    1,
  );
});
test("a near player's flight maps to the far player's half", () => {
  const shot = classify(path(0.4, true), players(0.88), court);
  assert.equal(shot.side, 1);
  assert.equal(shot.destination[1], 0.1);
});
test("unobserved receivers and static markings do not create shots", () => {
  assert.equal(classify(path(0.32), [], court), null);
  const image = new Uint8Array(width * height).fill(255);
  assert.deepEqual(spots(image, image, image, 0), []);
});
test("link a moving bright point across frames", () => {
  const images = Array.from({ length: 10 }, (_, i) => {
    const image = new Uint8Array(width * height);
    image[(100 + 20 * i) * width + 480] = 240;
    return image;
  });
  const rows = images
    .slice(1, -1)
    .map((frame, i) => spots(images[i], frame, images[i + 2], (i + 1) / 25));
  assert.equal(flights(rows).length, 1);
});

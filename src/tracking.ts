import { dominant, shirtColor } from "./shirts.ts";
import type { Frame, Point } from "./model";
import { detectCourt } from "./courtDetection.ts";
import { width, height } from "./flights.ts";
export function project(corners: Point[]) {
  const [a, b, c, d] = corners;
  const cross = (u: Point, v: Point, w: Point) =>
    (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
  if (
    corners.length !== 4 ||
    corners.some(
      (p, i) => cross(p, corners[(i + 1) % 4], corners[(i + 2) % 4]) < 0.003,
    )
  )
    throw Error("Select corners clockwise, starting at far left.");
  // The diagonals meet at the projected court center.
  const ratio = cross(b, d, a) / (cross(b, d, a) - cross(b, d, c));
  const center: Point = [
    a[0] + ratio * (c[0] - a[0]),
    a[1] + ratio * (c[1] - a[1]),
  ];
  const scaleX = cross(b, c, center) / cross(a, d, center);
  const scaleY = cross(d, c, center) / cross(a, b, center);
  return (p: Point): Point => {
    const x = cross(a, d, p) * scaleX,
      y = cross(a, b, p) * scaleY;
    return [x / (x + cross(b, c, p)), y / (y + cross(d, c, p))];
  };
}
export async function createDetector() {
  const { FilesetResolver, ObjectDetector } =
    await import("@mediapipe/tasks-vision");
  const wasm = await FilesetResolver.forVisionTasks("/wasm");
  return ObjectDetector.createFromOptions(wasm, {
    baseOptions: { modelAssetPath: "/player.tflite" },
    scoreThreshold: 0.32,
    categoryAllowlist: ["person"],
  });
}
export async function scan(
  url: string,
  game: boolean,
  progress: (v: number) => void,
  signal: AbortSignal,
  onCourt: (points: Point[]) => void,
) {
  const detector = await createDetector();
  const video = document.createElement("video");
  video.muted = true;
  const frames: Frame[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(Error("Video decode failed"));
      video.src = url;
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0)
      throw Error("Try a recorded MP4 with a known duration.");
    const court = game ? await detectCourt(video, signal) : undefined;
    signal.throwIfAborted();
    const map = court ? project(court) : null;
    onCourt(court ?? []);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const votes: string[][] = [[], []];
    const last: (Point | null)[] = [null, null];
    for (let i = 0; i / 6 < video.duration; i++) {
      signal.throwIfAborted();
      const t = i / 6;
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(Error("Could not seek to frame"));
        video.currentTime = t;
      });
      const players: (Point | null)[] = [null, null];
      const boxes: Frame["boxes"] = [null, null];
      const candidates = detector
        .detect(video)
        .detections.flatMap(({ boundingBox: box }) => {
          if (!box || box.height < video.videoHeight * 0.055) return [];
          const raw: Point = [
            (box.originX + box.width / 2) / video.videoWidth,
            Math.min(1, (box.originY + box.height) / video.videoHeight),
          ];
          const point = map ? map(raw) : raw;
          if (!point.every((v) => v >= 0 && v <= 1)) return [];
          return [{ point, box }];
        });
      if (!map) candidates.sort((a, b) => b.box.height - a.box.height);
      for (const { point, box } of candidates) {
        let id = Number(point[1] >= 0.5);
        if (!map) {
          if (players[0] && players[1]) break;
          // Follow the nearest previous position even when the camera is side-on.
          const costs = last.map((p, j) =>
            players[j]
              ? Infinity
              : p
                ? Math.hypot(p[0] - point[0], p[1] - point[1])
                : 0.32,
          );
          id = Number(costs[1] < costs[0]);
        }
        if (players[id]) continue;
        players[id] = point;
        boxes[id] = [
          ((box.originX + box.width / 2) * width) / video.videoWidth,
          (box.originY * height) / video.videoHeight,
          (box.height * height) / video.videoHeight,
        ];
        last[id] = point;
        if (votes[id].length < 36) {
          const color = shirtColor(ctx, video, box);
          if (color) votes[id].push(color);
        }
      }
      frames.push({ t, players, boxes });
      progress(Math.round((100 * (i + 1)) / Math.ceil(video.duration * 6)));
    }
    return {
      frames,
      duration: video.duration,
      shirts: votes.map((v) => dominant(v, 3)),
      calibrated: !!map,
      court,
    };
  } finally {
    detector.close();
    video.removeAttribute("src");
    video.load();
  }
}

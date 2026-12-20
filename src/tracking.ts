import type { Frame, Point } from "./model";
import { detectCourt } from "./courtDetection.ts";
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
  corners: Point[],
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
    const court = corners.length ? corners : await detectCourt(video, signal);
    signal.throwIfAborted();
    if (!court)
      throw Error(
        "Couldn’t see all four corners clearly. Try a steady full-court video or adjust the corners below.",
      );
    const map = project(court);
    onCourt(court);
    for (let i = 0; i / 6 < video.duration; i++) {
      signal.throwIfAborted();
      const t = i / 6;
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(Error("Could not seek to frame"));
        video.currentTime = t;
      });
      const players: (Point | null)[] = [null, null];
      for (const detection of detector.detect(video).detections) {
        const box = detection.boundingBox;
        if (!box) continue;
        const [x, y] = map([
          (box.originX + box.width / 2) / video.videoWidth,
          (box.originY + box.height) / video.videoHeight,
        ]);
        if (x >= 0 && x <= 1 && y >= 0 && y <= 1)
          players[Number(y >= 0.5)] ??= [x, y];
      }
      frames.push({ t, players });
      progress(Math.round((100 * (i + 1)) / Math.ceil(video.duration * 6)));
    }
    return { frames, duration: video.duration };
  } finally {
    detector.close();
    video.removeAttribute("src");
    video.load();
  }
}

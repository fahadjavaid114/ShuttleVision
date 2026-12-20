import { createDetector } from "./tracking";

export function color(r: number, g: number, b: number) {
  const high = Math.max(r, g, b),
    delta = high - Math.min(r, g, b);
  if (high < 50) return "Black";
  if (delta < Math.max(22, high * 0.21))
    return high > 170 ? "White" : high < 85 ? "Black" : "Grey";
  const sector =
    high === r
      ? (g - b) / delta
      : high === g
        ? 2 + (b - r) / delta
        : 4 + (r - g) / delta;
  const hue = (sector * 60 + 360) % 360;
  if (hue < 12 || hue >= 345) return "Red";
  if (hue < 42) return "Orange";
  if (hue < 70) return "Yellow";
  if (hue < 160) return "Green";
  if (hue < 190) return "Teal";
  if (hue < 255) return "Blue";
  return hue < 295 ? "Purple" : "Pink";
}
function dominant(values: string[], minimum: number) {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  const [best, second] = [...counts].sort((a, b) => b[1] - a[1]);
  if (best && best[1] === second?.[1]) return "";
  return best && best[1] >= minimum && best[1] > values.length * 0.4
    ? best[0]
    : "";
}

export async function identify(url: string, signal: AbortSignal) {
  const video = document.createElement("video");
  video.muted = true;
  const detector = await createDetector();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const votes: string[][] = [[], []];
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(Error("Cannot decode video"));
      video.src = url;
    });
    // Center crop keeps the two competitors larger than spectators in a baseline view.
    const width = video.videoWidth,
      height = video.videoHeight;
    canvas.width = Math.round(Math.min(width, height * 1.15));
    canvas.height = height;
    for (let i = 0; i < 8; i++) {
      signal.throwIfAborted();
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(Error("Cannot seek"));
        video.currentTime = (i * Math.min(video.duration, 5)) / 8;
      });
      ctx.drawImage(video, (canvas.width - width) / 2, 0);
      const boxes = detector
        .detect(canvas)
        .detections.flatMap((d) => (d.boundingBox ? [d.boundingBox] : []))
        .filter(
          (b) =>
            b.height > height * 0.09 && b.originY + b.height > height * 0.33,
        )
        .sort((a, b) => b.height - a.height)
        .slice(0, 2)
        .sort((a, b) => a.originY + a.height - b.originY - b.height);
      if (
        boxes.length !== 2 ||
        boxes[1].originY +
          boxes[1].height -
          boxes[0].originY -
          boxes[0].height <
          height * 0.08
      )
        continue;
      boxes.forEach((b, id) => {
        const pixels = ctx.getImageData(
          b.originX + b.width * 0.32,
          b.originY + b.height * 0.22,
          Math.max(1, b.width * 0.36),
          Math.max(1, b.height * 0.21),
        ).data;
        const colors = [];
        for (let j = 0; j < pixels.length; j += 4)
          colors.push(color(pixels[j], pixels[j + 1], pixels[j + 2]));
        votes[id].push(dominant(colors, 1));
      });
    }
    // A mixed patch casts no vote. Require repeated agreement across clear frames.
    return votes.map((v) => dominant(v.filter(Boolean), 3));
  } finally {
    detector.close();
    video.removeAttribute("src");
    video.load();
  }
}

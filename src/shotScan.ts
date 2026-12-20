import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { width, height, flights, spots, shotsFrom, type Spot } from "./flights";
import type { Frame, Point } from "./model";

export async function shotScan(
  file: File,
  frames: Frame[],
  corners: Point[],
  duration: number,
  signal: AbortSignal,
  progress: (p: number) => void,
) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return;
    const start = await track.getFirstTimestamp();
    const sink = new CanvasSink(track, {
      width,
      height,
      fit: "fill",
      poolSize: 1,
    });
    const images = Array.from(
      { length: 3 },
      () => new Uint8Array(width * height),
    );
    const rows: Spot[][] = [];
    let count = 0,
      last = -1;
    for await (const { canvas, timestamp } of sink.canvases()) {
      signal.throwIfAborted();
      const t = timestamp - start;
      if (t - last < 0.03) continue;
      const rgb = canvas
        .getContext("2d")!
        .getImageData(0, 0, width, height).data;
      const current = images[count % 3];
      for (let i = 0; i < current.length; i++)
        current[i] = Math.min(rgb[i * 4], rgb[i * 4 + 1], rgb[i * 4 + 2]);
      if (count >= 2)
        rows.push(
          spots(
            images[(count + 1) % 3],
            images[(count + 2) % 3],
            current,
            last,
          ),
        );
      count++;
      last = t;
      if (count % 6 === 0)
        progress(Math.min(99, Math.floor((t / duration) * 100)));
    }
    return shotsFrom(flights(rows), frames, corners);
  } finally {
    input.dispose();
  }
}

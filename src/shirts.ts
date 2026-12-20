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
export function dominant(values: string[], minimum: number) {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  const [best, second] = [...counts].sort((a, b) => b[1] - a[1]);
  if (best && best[1] === second?.[1]) return "";
  return best && best[1] >= minimum && best[1] > values.length * 0.4
    ? best[0]
    : "";
}

export function shirtColor(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  b: { originX: number; originY: number; width: number; height: number },
) {
  ctx.drawImage(
    video,
    b.originX + b.width * 0.32,
    b.originY + b.height * 0.22,
    b.width * 0.36,
    b.height * 0.21,
    0,
    0,
    16,
    16,
  );
  const pixels = ctx.getImageData(0, 0, 16, 16).data;
  const colors = [];
  for (let j = 0; j < pixels.length; j += 4)
    colors.push(color(pixels[j], pixels[j + 1], pixels[j + 2]));
  return dominant(colors, 1);
}

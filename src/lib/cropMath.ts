export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelCrop {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export type Rotation = 0 | 90 | 180 | 270;

export function normalizeRotation(degrees: number): Rotation {
  return ((((Math.round(degrees / 90) * 90) % 360) + 360) % 360) as Rotation;
}

export function rotatedSize(width: number, height: number, rotation: number) {
  const quarter = normalizeRotation(rotation) % 180 !== 0;
  return quarter ? { width: height, height: width } : { width, height };
}

/** Rect an image of imgW x imgH occupies when drawn with resizeMode="contain" in a box. */
export function fitContain(imgW: number, imgH: number, boxW: number, boxH: number): Rect {
  if (imgW <= 0 || imgH <= 0 || boxW <= 0 || boxH <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  const scale = Math.min(boxW / imgW, boxH / imgH);
  const width = imgW * scale;
  const height = imgH * scale;
  return { x: (boxW - width) / 2, y: (boxH - height) / 2, width, height };
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Maps a crop box in display coordinates onto the pixel grid of the displayed (already rotated) image. */
export function displayToPixelCrop(
  crop: Rect,
  displayed: Rect,
  pixelW: number,
  pixelH: number,
): PixelCrop {
  if (displayed.width <= 0 || displayed.height <= 0)
    return { originX: 0, originY: 0, width: pixelW, height: pixelH };
  const sx = pixelW / displayed.width;
  const sy = pixelH / displayed.height;
  const originX = clamp(Math.round((crop.x - displayed.x) * sx), 0, pixelW - 1);
  const originY = clamp(Math.round((crop.y - displayed.y) * sy), 0, pixelH - 1);
  const right = clamp(Math.round((crop.x + crop.width - displayed.x) * sx), originX + 1, pixelW);
  const bottom = clamp(Math.round((crop.y + crop.height - displayed.y) * sy), originY + 1, pixelH);
  return { originX, originY, width: right - originX, height: bottom - originY };
}

export function isFullCrop(
  crop: PixelCrop,
  pixelW: number,
  pixelH: number,
  tolerance = 2,
): boolean {
  return (
    crop.originX <= tolerance &&
    crop.originY <= tolerance &&
    crop.originX + crop.width >= pixelW - tolerance &&
    crop.originY + crop.height >= pixelH - tolerance
  );
}

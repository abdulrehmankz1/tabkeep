export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;
export const DOUBLE_TAP_ZOOM = 2.5;

export interface Size {
  width: number;
  height: number;
}

export function clampValue(v: number, min: number, max: number) {
  'worklet';
  return Math.min(Math.max(v, min), max);
}

/** Size of an image drawn with resizeMode="contain" inside a box. */
export function containedSize(imgW: number, imgH: number, boxW: number, boxH: number): Size {
  'worklet';
  if (imgW <= 0 || imgH <= 0 || boxW <= 0 || boxH <= 0) return { width: boxW, height: boxH };
  const ratio = Math.min(boxW / imgW, boxH / imgH);
  return { width: imgW * ratio, height: imgH * ratio };
}

/** Largest centre offset that keeps the scaled content covering (or centred in) the box. */
export function maxOffset(scale: number, contentW: number, contentH: number, boxW: number, boxH: number) {
  'worklet';
  return {
    x: Math.max(0, (contentW * scale - boxW) / 2),
    y: Math.max(0, (contentH * scale - boxH) / 2),
  };
}

export function clampOffset(
  x: number,
  y: number,
  scale: number,
  contentW: number,
  contentH: number,
  boxW: number,
  boxH: number,
) {
  'worklet';
  const m = maxOffset(scale, contentW, contentH, boxW, boxH);
  return { x: clampValue(x, -m.x, m.x), y: clampValue(y, -m.y, m.y) };
}

/** New offset after scaling from `from` to `to` so the point under focal (relative to box centre) stays put. */
export function zoomAround(
  focalX: number,
  focalY: number,
  x: number,
  y: number,
  from: number,
  to: number,
) {
  'worklet';
  const ratio = from === 0 ? 1 : to / from;
  return { x: focalX - ratio * (focalX - x), y: focalY - ratio * (focalY - y) };
}

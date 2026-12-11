import {
  displayToPixelCrop,
  fitContain,
  isFullCrop,
  normalizeRotation,
  rotatedSize,
} from '../lib/cropMath';

describe('normalizeRotation', () => {
  it('wraps to quarter turns in 0..270', () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(360)).toBe(0);
  });
});

describe('rotatedSize', () => {
  it('swaps dimensions on quarter turns only', () => {
    expect(rotatedSize(4000, 3000, 90)).toEqual({ width: 3000, height: 4000 });
    expect(rotatedSize(4000, 3000, 180)).toEqual({ width: 4000, height: 3000 });
    expect(rotatedSize(4000, 3000, -90)).toEqual({ width: 3000, height: 4000 });
  });
});

describe('fitContain', () => {
  it('letterboxes a wide image vertically', () => {
    expect(fitContain(400, 200, 200, 200)).toEqual({ x: 0, y: 50, width: 200, height: 100 });
  });

  it('pillarboxes a tall image horizontally', () => {
    expect(fitContain(300, 600, 400, 400)).toEqual({ x: 100, y: 0, width: 200, height: 400 });
  });

  it('returns an empty rect for invalid sizes', () => {
    expect(fitContain(0, 100, 100, 100).width).toBe(0);
  });
});

describe('displayToPixelCrop', () => {
  const displayed = { x: 100, y: 0, width: 200, height: 400 };

  it('maps the full displayed rect to the full image', () => {
    const crop = displayToPixelCrop(displayed, displayed, 3000, 6000);
    expect(crop).toEqual({ originX: 0, originY: 0, width: 3000, height: 6000 });
    expect(isFullCrop(crop, 3000, 6000)).toBe(true);
  });

  it('accounts for letterbox offset and scale', () => {
    const crop = displayToPixelCrop(
      { x: 150, y: 100, width: 100, height: 200 },
      displayed,
      3000,
      6000,
    );
    expect(crop).toEqual({ originX: 750, originY: 1500, width: 1500, height: 3000 });
    expect(isFullCrop(crop, 3000, 6000)).toBe(false);
  });

  it('clamps boxes that spill outside the image', () => {
    const crop = displayToPixelCrop(
      { x: 50, y: -20, width: 400, height: 500 },
      displayed,
      3000,
      6000,
    );
    expect(crop).toEqual({ originX: 0, originY: 0, width: 3000, height: 6000 });
  });

  it('works with rotated dimensions', () => {
    const size = rotatedSize(4000, 3000, 90);
    const shown = fitContain(size.width, size.height, 300, 400);
    const crop = displayToPixelCrop(
      { x: 0, y: 200, width: 300, height: 200 },
      shown,
      size.width,
      size.height,
    );
    expect(crop).toEqual({ originX: 0, originY: 2000, width: 3000, height: 2000 });
  });

  it('never returns an empty crop', () => {
    const crop = displayToPixelCrop({ x: 300, y: 400, width: 0, height: 0 }, displayed, 3000, 6000);
    expect(crop.width).toBeGreaterThanOrEqual(1);
    expect(crop.height).toBeGreaterThanOrEqual(1);
  });
});

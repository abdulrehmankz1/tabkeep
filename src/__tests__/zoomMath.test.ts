import { clampOffset, clampValue, containedSize, maxOffset, zoomAround } from '../lib/zoomMath';

describe('clampValue', () => {
  it('keeps values within range', () => {
    expect(clampValue(7, 1, 5)).toBe(5);
    expect(clampValue(0.5, 1, 5)).toBe(1);
    expect(clampValue(3, 1, 5)).toBe(3);
  });
});

describe('containedSize', () => {
  it('fits a portrait photo by height in a wide box', () => {
    expect(containedSize(3000, 4000, 400, 400)).toEqual({ width: 300, height: 400 });
  });
  it('fits a landscape photo by width', () => {
    expect(containedSize(4000, 2000, 400, 400)).toEqual({ width: 400, height: 200 });
  });
  it('falls back to the box for unknown sizes', () => {
    expect(containedSize(0, 0, 400, 300)).toEqual({ width: 400, height: 300 });
  });
});

describe('maxOffset', () => {
  it('is zero at 1x', () => {
    expect(maxOffset(1, 300, 400, 400, 400)).toEqual({ x: 0, y: 0 });
  });
  it('allows half the overflow on each axis', () => {
    expect(maxOffset(2, 300, 400, 400, 400)).toEqual({ x: 100, y: 200 });
  });
  it('never goes negative when content is still narrower than the box', () => {
    expect(maxOffset(1.2, 200, 400, 400, 400).x).toBe(0);
  });
});

describe('clampOffset', () => {
  it('stops the image edges leaving the frame', () => {
    expect(clampOffset(500, -500, 2, 300, 400, 400, 400)).toEqual({ x: 100, y: -200 });
    expect(clampOffset(50, 20, 2, 300, 400, 400, 400)).toEqual({ x: 50, y: 20 });
  });
});

describe('zoomAround', () => {
  it('keeps the focal point fixed', () => {
    const next = zoomAround(100, -50, 0, 0, 1, 2.5);
    expect(next).toEqual({ x: -150, y: 75 });
    // Content point under focal: (focal - offset) / scale stays the same.
    expect((100 - next.x) / 2.5).toBeCloseTo(100);
  });
  it('zooming around the centre leaves offset scaled only', () => {
    expect(zoomAround(0, 0, 40, 20, 2, 4)).toEqual({ x: 80, y: 40 });
  });
});

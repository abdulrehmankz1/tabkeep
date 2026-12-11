import {
  acceptRotation,
  candidateRotation,
  dominantDirection,
  lineAngleDegrees,
  OrientProbe,
  probeFromLines,
} from '../lib/orientImage';

jest.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('@react-native-ml-kit/text-recognition', () => ({ __esModule: true, default: { recognize: jest.fn() } }));

// Builds corner points of a 200x20 line whose reading direction is `deg` degrees (image y down).
function linePoints(deg: number) {
  const r = (deg * Math.PI) / 180;
  const along = { x: Math.cos(r), y: Math.sin(r) };
  const across = { x: -Math.sin(r), y: Math.cos(r) };
  const p0 = { x: 500, y: 500 };
  const p1 = { x: p0.x + along.x * 200, y: p0.y + along.y * 200 };
  return [p0, p1, { x: p1.x + across.x * 20, y: p1.y + across.y * 20 }, { x: p0.x + across.x * 20, y: p0.y + across.y * 20 }];
}

const probe = (angles: number[], wordCount = 30, digitCount = 60, charCount = 200): OrientProbe => ({ angles, wordCount, digitCount, charCount });

describe('lineAngleDegrees', () => {
  it('reads reading direction from corner points', () => {
    expect(lineAngleDegrees(linePoints(0))).toBeCloseTo(0);
    expect(lineAngleDegrees(linePoints(90))).toBeCloseTo(90);
    expect(Math.abs(lineAngleDegrees(linePoints(180)) ?? 0)).toBeCloseTo(180);
  });

  it('ignores short boxes and missing points', () => {
    expect(lineAngleDegrees([{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }, { x: 0, y: 20 }])).toBeNull();
    expect(lineAngleDegrees(undefined)).toBeNull();
  });
});

describe('probeFromLines', () => {
  it('counts words, digits and angles', () => {
    const p = probeFromLines([
      { text: 'Total 1,250.00', cornerPoints: linePoints(0) },
      { text: 'ab', cornerPoints: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] },
    ]);
    expect(p.wordCount).toBe(3);
    expect(p.digitCount).toBe(6);
    expect(p.angles).toHaveLength(1);
  });
});

describe('dominantDirection', () => {
  it('snaps agreeing angles to a quarter turn', () => {
    expect(dominantDirection([2, -3, 1, 4])).toBe(0);
    expect(dominantDirection([88, 91, 93, 5])).toBe(90);
    expect(dominantDirection([-89, -92, -90])).toBe(270);
    expect(dominantDirection([179, -178, 180])).toBe(180);
  });

  it('is unsure with too few or disagreeing lines', () => {
    expect(dominantDirection([90, 90])).toBeNull();
    expect(dominantDirection([0, 90, 180, 270])).toBeNull();
    expect(dominantDirection([45, 45, 45])).toBeNull();
  });
});

describe('candidateRotation', () => {
  it('keeps confident upright text', () => {
    expect(candidateRotation(probe([0, 1, -2, 3]))).toBeNull();
  });

  it('turns sideways text back the opposite way', () => {
    expect(candidateRotation(probe([90, 91, 89]))).toBe(270);
    expect(candidateRotation(probe([-90, -91, -89]))).toBe(90);
    expect(candidateRotation(probe([180, -179, 179]))).toBe(180);
  });

  it('tries a flip when upright-looking text is weak or empty', () => {
    expect(candidateRotation(probe([0, 1, -1], 4, 1, 20))).toBe(180);
    expect(candidateRotation(probe([0, 1, -1], 30, 2, 200))).toBe(180);
    expect(candidateRotation(probe([], 0, 0, 0))).toBe(180);
  });
});

describe('acceptRotation', () => {
  it('accepts an angle-based turn that reads upright afterwards', () => {
    expect(acceptRotation(probe([90, 90, 90], 20, 40), probe([0, 0, 1], 25, 45), 270)).toBe(true);
  });

  it('rejects a turn that does not read upright', () => {
    expect(acceptRotation(probe([90, 90, 90]), probe([180, 180, 180]), 270)).toBe(false);
    expect(acceptRotation(probe([90, 90, 90], 20, 40), probe([0, 0, 0], 20, 10), 270)).toBe(false);
  });

  it('flips only when clearly more digits are recognized', () => {
    const weak = probe([0, 0, 0], 5, 3, 40);
    expect(acceptRotation(weak, probe([0, 0, 0, 0], 40, 50), 180)).toBe(true);
    expect(acceptRotation(weak, probe([0, 0, 0], 6, 5), 180)).toBe(false);
    expect(acceptRotation(probe([], 0, 0, 0), probe([0, 1, 0], 30, 40), 180)).toBe(true);
  });

  it('never accepts a zero rotation', () => {
    expect(acceptRotation(probe([]), probe([0, 0, 0]), 0)).toBe(false);
  });
});

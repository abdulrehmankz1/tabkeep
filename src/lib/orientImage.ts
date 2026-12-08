import TextRecognition from '@react-native-ml-kit/text-recognition';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type Rotation = 0 | 90 | 180 | 270;

type Point = { x: number; y: number };

export interface OrientLine {
  text: string;
  cornerPoints?: readonly Point[];
}

export interface OrientProbe {
  angles: number[];
  wordCount: number;
  digitCount: number;
  charCount: number;
}

const PROBE_WIDTH = 1000;
const MIN_LINES = 3;
const AGREEMENT = 0.6;
const SNAP_TOLERANCE = 25;
const WEAK_WORDS = 8;
const WEAK_DIGIT_RATIO = 0.08;

// Reading direction of an elongated line in degrees (image y points down); null for short or square boxes.
export function lineAngleDegrees(pts?: readonly Point[]): number | null {
  if (!pts || pts.length < 4) return null;
  const length = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  const thickness = Math.hypot(pts[3].x - pts[0].x, pts[3].y - pts[0].y);
  if (length <= thickness * 3) return null;
  return (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
}

export function probeFromLines(lines: OrientLine[]): OrientProbe {
  const angles: number[] = [];
  let wordCount = 0;
  let digitCount = 0;
  let charCount = 0;
  for (const line of lines) {
    const a = lineAngleDegrees(line.cornerPoints);
    if (a !== null) angles.push(a);
    wordCount += line.text.split(/\s+/).filter(Boolean).length;
    digitCount += (line.text.match(/\d/g) ?? []).length;
    charCount += line.text.replace(/\s/g, '').length;
  }
  return { angles, wordCount, digitCount, charCount };
}

// Snaps angles to the nearest quarter turn; returns it only when enough lines agree.
export function dominantDirection(angles: number[]): Rotation | null {
  if (angles.length < MIN_LINES) return null;
  const counts = new Map<Rotation, number>();
  for (const a of angles) {
    const norm = ((a % 360) + 360) % 360;
    const snapped = (Math.round(norm / 90) * 90) % 360;
    if (Math.abs(norm - snapped) > SNAP_TOLERANCE && Math.abs(norm - snapped - 360) > SNAP_TOLERANCE) continue;
    counts.set(snapped as Rotation, (counts.get(snapped as Rotation) ?? 0) + 1);
  }
  let best: Rotation | null = null;
  let bestCount = 0;
  for (const [dir, n] of counts) {
    if (n > bestCount) [best, bestCount] = [dir, n];
  }
  return best !== null && bestCount >= MIN_LINES && bestCount / angles.length >= AGREEMENT ? best : null;
}

const isWeak = (p: OrientProbe) => p.wordCount < WEAK_WORDS || p.digitCount < p.charCount * WEAK_DIGIT_RATIO;

// Clockwise rotation worth verifying for a probe, or null when the image already reads upright.
export function candidateRotation(probe: OrientProbe): Rotation | null {
  const dir = dominantDirection(probe.angles);
  if (dir !== null && dir !== 0) return ((360 - dir) % 360) as Rotation;
  return isWeak(probe) ? 180 : null;
}

// Keeps a candidate only when the rotated probe reads upright and recognizes at least as many digits.
export function acceptRotation(base: OrientProbe, rotated: OrientProbe, candidate: Rotation): boolean {
  if (candidate === 0) return false;
  const upright = dominantDirection(rotated.angles) === 0;
  if (!upright) return false;
  const fromAngles = dominantDirection(base.angles) === (360 - candidate) % 360;
  if (fromAngles) return rotated.digitCount >= base.digitCount * 0.8;
  return rotated.digitCount >= Math.max(6, base.digitCount * 1.5 + 2);
}

// Frees native image memory now instead of waiting for GC.
export function releaseImage(ref: { release(): void } | null | undefined): void {
  try {
    ref?.release();
  } catch {
    // already released
  }
}

// Deletes an intermediate JPEG written for OCR; best effort.
export function deleteTempImage(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // ignore: temp files live in cache and are cleared by the OS anyway
  }
}

async function probe(uri: string, rotation: Rotation): Promise<OrientProbe> {
  let ctx = ImageManipulator.manipulate(uri);
  if (rotation) ctx = ctx.rotate(rotation);
  const ref = await ctx.resize({ width: PROBE_WIDTH }).renderAsync();
  const saved = await ref.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
  releaseImage(ref);
  try {
    const result = await TextRecognition.recognize(saved.uri);
    return probeFromLines((result.blocks ?? []).flatMap((b) => b.lines));
  } finally {
    deleteTempImage(saved.uri);
  }
}

// Manipulator renders bake in EXIF orientation, so every rotated copy is upright in raw pixels too.
// When the image is re-rendered, its pixel size is returned so callers can skip another full decode.
export async function orientUpright(
  uri: string,
): Promise<{ uri: string; rotated: Rotation; width?: number; height?: number }> {
  try {
    const base = await probe(uri, 0);
    const candidate = candidateRotation(base);
    if (candidate === null) return { uri, rotated: 0 };
    const rotated = await probe(uri, candidate);
    if (!acceptRotation(base, rotated, candidate)) return { uri, rotated: 0 };
    const ref = await ImageManipulator.manipulate(uri).rotate(candidate).renderAsync();
    const { width, height } = ref;
    const saved = await ref.saveAsync({ compress: 0.95, format: SaveFormat.JPEG });
    releaseImage(ref);
    return { uri: saved.uri, rotated: candidate, width, height };
  } catch {
    return { uri, rotated: 0 };
  }
}

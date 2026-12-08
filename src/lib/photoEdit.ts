import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { isFullCrop, normalizeRotation, PixelCrop } from './cropMath';

const QUALITY = 0.95;

export async function getImageSize(uri: string) {
  const ref = await ImageManipulator.manipulate(uri).renderAsync();
  return { width: ref.width, height: ref.height };
}

/** Rotates first, then crops (crop is in rotated pixel space). Returns the original uri when nothing changes. */
export async function renderPhotoEdit(
  uri: string,
  rotation: number,
  crop?: PixelCrop,
  rotatedW = 0,
  rotatedH = 0,
) {
  const turn = normalizeRotation(rotation);
  const cropNeeded = !!crop && !isFullCrop(crop, rotatedW, rotatedH);
  if (turn === 0 && !cropNeeded) return uri;
  let ctx = ImageManipulator.manipulate(uri);
  if (turn !== 0) ctx = ctx.rotate(turn);
  if (cropNeeded && crop) ctx = ctx.crop(crop);
  const ref = await ctx.renderAsync();
  const saved = await ref.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { deleteTempImage, releaseImage } from './orientImage';

const PHOTO_SIZE = 320;

export type PhotoSource = 'gallery' | 'camera';
export type PhotoResult =
  | { ok: true; dataUri: string }
  | { ok: false; reason: 'cancelled' | 'denied' | 'failed' };

async function toDataUri(uri: string): Promise<string | null> {
  const ctx = ImageManipulator.manipulate(uri);
  try {
    const ref = await ctx.resize({ width: PHOTO_SIZE }).renderAsync();
    try {
      const saved = await ref.saveAsync({ compress: 0.75, format: SaveFormat.JPEG, base64: true });
      deleteTempImage(saved.uri);
      return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null;
    } finally {
      releaseImage(ref);
    }
  } finally {
    releaseImage(ctx);
  }
}

export async function pickProfilePhoto(source: PhotoSource): Promise<PhotoResult> {
  try {
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    };
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { ok: false, reason: 'denied' };
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return { ok: false, reason: 'cancelled' };
    const dataUri = await toDataUri(result.assets[0].uri);
    return dataUri ? { ok: true, dataUri } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

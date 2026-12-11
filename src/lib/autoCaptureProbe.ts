import TextRecognition from '@react-native-ml-kit/text-recognition';
import type { CameraView } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { countText, isTextClear, MinText } from './autoCapture';
import { deleteTempImage, releaseImage } from './orientImage';

const PROBE_WIDTH = 900;

// Silent low-quality frame used only to judge clarity; never shown or kept.
export async function takeProbePhoto(camera: CameraView): Promise<{ uri: string; width: number } | null> {
  const photo = await camera.takePictureAsync({ quality: 0.3, shutterSound: false, skipProcessing: true });
  return photo?.uri ? { uri: photo.uri, width: photo.width } : null;
}

export async function measureClarity(photo: { uri: string; width: number }, min: MinText): Promise<boolean> {
  let resizedUri: string | null = null;
  try {
    let ctx = ImageManipulator.manipulate(photo.uri);
    if (photo.width > PROBE_WIDTH) ctx = ctx.resize({ width: PROBE_WIDTH });
    const ref = await ctx.renderAsync();
    const saved = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    releaseImage(ref);
    resizedUri = saved.uri;
    const result = await TextRecognition.recognize(saved.uri);
    return isTextClear(countText(result.text ?? ''), min);
  } finally {
    deleteTempImage(photo.uri);
    if (resizedUri) deleteTempImage(resizedUri);
  }
}

import { Directory, File, Paths } from 'expo-file-system';

const photoDir = () => new Directory(Paths.document, 'log-sheets');

export function isPersistedPhoto(uri: string): boolean {
  return uri.startsWith(Paths.document.uri);
}

function sheetPhotos(sheetId: string): File[] {
  const dir = photoDir();
  if (!dir.exists) return [];
  const prefix = `${sheetId}-`;
  const isOwn = (name: string) =>
    name === `${sheetId}.jpg` ||
    (name.startsWith(prefix) && name.endsWith('.jpg') && /^\d+$/.test(name.slice(prefix.length, -4)));
  return dir.list().filter((f): f is File => f instanceof File && isOwn(f.name));
}

function deleteQuietly(file: File) {
  try {
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('[log-sheets] photo delete failed', error);
  }
}

// Copies a scan photo into app documents under a fresh name (so image caches never show a stale one), dropping older copies.
export function persistLogSheetPhoto(sheetId: string, uri: string): string {
  if (isPersistedPhoto(uri)) return uri;
  const dir = photoDir();
  dir.create({ intermediates: true, idempotent: true });
  const previous = sheetPhotos(sheetId);
  const dest = new File(dir, `${sheetId}-${Date.now()}.jpg`);
  new File(uri).copy(dest, { overwrite: true });
  previous.filter((f) => f.uri !== dest.uri).forEach(deleteQuietly);
  return dest.uri;
}

export function deleteLogSheetPhoto(sheetId: string): void {
  sheetPhotos(sheetId).forEach(deleteQuietly);
}

export function photoExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

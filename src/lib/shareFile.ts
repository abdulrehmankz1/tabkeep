import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { t } from '../i18n';
import { useDialogStore } from '../store/useDialogStore';

export class ShareUnavailableError extends Error {
  constructor() {
    super('Sharing is not available on this device');
    this.name = 'ShareUnavailableError';
  }
}

export function safeFileName(value: string): string {
  const cleaned = value.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 40) || 'TabKeep';
}

function copyToCache(uri: string, fileName: string): string {
  try {
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    new File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

export async function shareFile(uri: string, mimeType: string, UTI: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new ShareUnavailableError();
  await Sharing.shareAsync(uri, { mimeType, dialogTitle, UTI });
}

export async function createPdfFile(html: string, fileName: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html });
  return copyToCache(uri, fileName);
}

export async function saveFileToDevice(
  uri: string,
  fileName: string,
  mimeType: string,
): Promise<'saved' | 'canceled'> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (error instanceof Error && /cancell?ed/i.test(error.message)) return 'canceled';
    throw error;
  }
  const bytes = await new File(uri).bytes();
  folder.createFile(fileName, mimeType).write(bytes);
  return 'saved';
}

export async function sharePdfFromHtml(html: string, baseName: string, dialogTitle: string): Promise<void> {
  const shareUri = await createPdfFile(html, `TabKeep-${safeFileName(baseName)}.pdf`);
  await shareFile(shareUri, 'application/pdf', 'com.adobe.pdf', dialogTitle);
}

export function createImageFile(uri: string, baseName: string): string {
  return copyToCache(uri, `TabKeep-${safeFileName(baseName)}.png`);
}

export async function shareImageFile(uri: string, baseName: string, dialogTitle: string): Promise<void> {
  const shareUri = createImageFile(uri, baseName);
  await shareFile(shareUri, 'image/png', 'public.png', dialogTitle);
}

export function showShareError(error: unknown): void {
  const unavailable = error instanceof ShareUnavailableError;
  if (!unavailable) console.error('[share] failed', error);
  useDialogStore.getState().show({
    title: t(unavailable ? 'share.unavailable' : 'share.failed'),
    message: t(unavailable ? 'share.unavailableMessage' : 'share.failedMessage'),
    confirmText: t('common.gotIt'),
    onConfirm: () => {},
  });
}

import { File, Paths } from 'expo-file-system';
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

async function shareFile(uri: string, mimeType: string, UTI: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new ShareUnavailableError();
  await Sharing.shareAsync(uri, { mimeType, dialogTitle, UTI });
}

export async function sharePdfFromHtml(html: string, baseName: string, dialogTitle: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html });
  const shareUri = copyToCache(uri, `TabKeep-${safeFileName(baseName)}.pdf`);
  await shareFile(shareUri, 'application/pdf', 'com.adobe.pdf', dialogTitle);
}

export async function shareImageFile(uri: string, baseName: string, dialogTitle: string): Promise<void> {
  const shareUri = copyToCache(uri, `TabKeep-${safeFileName(baseName)}.png`);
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

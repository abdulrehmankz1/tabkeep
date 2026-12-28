import { Linking, Platform, Share } from 'react-native';

function whatsAppNumber(phone: string | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const digits = whatsAppNumber(phone);
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}

async function tryOpen(url: string): Promise<boolean> {
  try {
    if (!(await Linking.canOpenURL(url))) return false;
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export async function openWhatsApp(phone: string | undefined, message: string): Promise<boolean> {
  const url = phone ? buildWhatsAppUrl(phone, message) : null;
  if (url && (await tryOpen(url))) return true;
  await Share.share({ message }).catch(() => undefined);
  return false;
}

export interface WhatsAppFile {
  uri: string;
  mimeType: string;
}

export async function sendFileOnWhatsApp(
  phone: string | undefined,
  file: WhatsAppFile,
  message: string,
): Promise<boolean> {
  const number = whatsAppNumber(phone);
  if (!number || Platform.OS !== 'android') return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { default: RNShare, Social } = require('react-native-share') as typeof import('react-native-share');
    const apps = [
      { packageName: 'com.whatsapp', social: Social.Whatsapp },
      { packageName: 'com.whatsapp.w4b', social: Social.Whatsappbusiness },
    ] as const;
    for (const { packageName, social } of apps) {
      if (!(await RNShare.isPackageInstalled(packageName)).isInstalled) continue;
      const options = {
        social,
        whatsAppNumber: number,
        url: file.uri,
        type: file.mimeType,
        message,
      };
      await RNShare.shareSingle(options);
      return true;
    }
  } catch (error) {
    console.warn('[whatsapp] direct send failed', error);
  }
  return false;
}

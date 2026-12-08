import { Linking, Share } from 'react-native';

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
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

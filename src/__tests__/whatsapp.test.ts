import { Linking, Share } from 'react-native';
import { buildWhatsAppUrl, openWhatsApp } from '../lib/whatsapp';

const canOpenURL = jest.spyOn(Linking, 'canOpenURL');
const openURL = jest.spyOn(Linking, 'openURL');
const share = jest.spyOn(Share, 'share');

const base = 'https://wa.me/';

describe('buildWhatsAppUrl', () => {
  it.each([
    ['0300 1234567', '923001234567'],
    ['03001234567', '923001234567'],
    ['+92 300 1234567', '923001234567'],
    ['+92-300-1234567', '923001234567'],
    ['0092 300 1234567', '923001234567'],
    ['(0300) 123-4567', '923001234567'],
    ['923001234567', '923001234567'],
    ['+1 415 555 2671', '14155552671'],
  ])('normalizes %s', (input, digits) => {
    expect(buildWhatsAppUrl(input, 'hi')).toBe(`${base}${digits}?text=hi`);
  });

  it.each([[''], ['abc'], ['---'], ['1234567'], ['+1234567890123456'], ['0']])('rejects %p', (input) => {
    expect(buildWhatsAppUrl(input, 'hi')).toBeNull();
  });

  it('encodes ampersands, newlines and spaces', () => {
    const url = buildWhatsAppUrl('03001234567', 'a & b\nc d');
    expect(url).toBe(`${base}923001234567?text=a%20%26%20b%0Ac%20d`);
  });

  it('encodes Urdu text', () => {
    const url = buildWhatsAppUrl('03001234567', 'شکریہ') as string;
    expect(url).toContain('?text=');
    expect(url).not.toMatch(/[^\x00-\x7F]/);
    expect(decodeURIComponent(url.split('?text=')[1])).toBe('شکریہ');
  });
});

describe('openWhatsApp', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    share.mockResolvedValue({ action: 'sharedAction' });
  });

  it('opens WhatsApp when available', async () => {
    canOpenURL.mockResolvedValue(true);
    openURL.mockResolvedValue(undefined);
    await expect(openWhatsApp('03001234567', 'hi')).resolves.toBe(true);
    expect(openURL).toHaveBeenCalledWith(`${base}923001234567?text=hi`);
    expect(share).not.toHaveBeenCalled();
  });

  it('falls back to share when it cannot open', async () => {
    canOpenURL.mockResolvedValue(false);
    await expect(openWhatsApp('03001234567', 'hi')).resolves.toBe(false);
    expect(share).toHaveBeenCalledWith({ message: 'hi' });
  });

  it('falls back to share when openURL throws', async () => {
    canOpenURL.mockResolvedValue(true);
    openURL.mockRejectedValue(new Error('x'));
    await expect(openWhatsApp('03001234567', 'hi')).resolves.toBe(false);
    expect(share).toHaveBeenCalled();
  });

  it('falls back to share without a phone or with an invalid one', async () => {
    await openWhatsApp(undefined, 'hi');
    await openWhatsApp('12', 'hi');
    expect(canOpenURL).not.toHaveBeenCalled();
    expect(share).toHaveBeenCalledTimes(2);
  });

  it('does not throw when share fails', async () => {
    share.mockRejectedValue(new Error('x'));
    await expect(openWhatsApp(undefined, 'hi')).resolves.toBe(false);
  });
});

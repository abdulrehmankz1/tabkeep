import { Linking, Platform, Share } from 'react-native';
import { buildWhatsAppUrl, openWhatsApp, sendFileOnWhatsApp } from '../lib/whatsapp';

const canOpenURL = jest.spyOn(Linking, 'canOpenURL');
const openURL = jest.spyOn(Linking, 'openURL');
const share = jest.spyOn(Share, 'share');

const mockInstalled = jest.fn();
const mockSingle = jest.fn();
jest.mock('react-native-share', () => ({
  __esModule: true,
  default: {
    isPackageInstalled: async (name: string) => ({ isInstalled: mockInstalled(name) }),
    shareSingle: (...a: unknown[]) => mockSingle(...a),
  },
  Social: { Whatsapp: 'whatsapp', Whatsappbusiness: 'whatsappbusiness' },
}));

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

describe('sendFileOnWhatsApp', () => {
  const file = { uri: 'file:///a.pdf', mimeType: 'application/pdf' };
  const os = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'android';
    mockSingle.mockResolvedValue({});
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    Platform.OS = os;
  });

  it('sends to the contact, using WhatsApp Business when it is the only one', async () => {
    mockInstalled.mockImplementation((name: string) => name === 'com.whatsapp.w4b');
    await expect(sendFileOnWhatsApp('0300 1234567', file, 'hi')).resolves.toBe(true);
    expect(mockSingle).toHaveBeenCalledWith({
      social: 'whatsappbusiness',
      whatsAppNumber: '923001234567',
      url: 'file:///a.pdf',
      type: 'application/pdf',
      message: 'hi',
    });
  });

  it('reports false so the caller can fall back', async () => {
    mockInstalled.mockReturnValue(false);
    await expect(sendFileOnWhatsApp('03001234567', file, 'hi')).resolves.toBe(false);
    await expect(sendFileOnWhatsApp(undefined, file, 'hi')).resolves.toBe(false);
    expect(mockSingle).not.toHaveBeenCalled();
    mockInstalled.mockReturnValue(true);
    mockSingle.mockRejectedValue(new Error('boom'));
    await expect(sendFileOnWhatsApp('03001234567', file, 'hi')).resolves.toBe(false);
  });
});

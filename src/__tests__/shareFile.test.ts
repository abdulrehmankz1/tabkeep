import { safeFileName, ShareUnavailableError, shareImageFile, sharePdfFromHtml, showShareError } from '../lib/shareFile';
import { useDialogStore } from '../store/useDialogStore';

const mockPrint = jest.fn();
const mockShare = jest.fn();
const mockAvailable = jest.fn();

jest.mock('expo-print', () => ({ printToFileAsync: (...a: unknown[]) => mockPrint(...a) }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockAvailable(),
  shareAsync: (...a: unknown[]) => mockShare(...a),
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    exists = false;
    constructor(...parts: unknown[]) {
      this.uri = parts.join('/');
    }
    copy() {}
    delete() {}
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockAvailable.mockResolvedValue(true);
  mockPrint.mockResolvedValue({ uri: 'file:///x.pdf' });
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  useDialogStore.getState().hide();
});

describe('safeFileName', () => {
  it('keeps unicode letters and collapses symbols', () => {
    expect(safeFileName('  Ali / Bhai!! ')).toBe('Ali-Bhai');
    expect(safeFileName('علی')).toBe('علی');
  });

  it('falls back and truncates', () => {
    expect(safeFileName('///')).toBe('TabKeep');
    expect(safeFileName('a'.repeat(100)).length).toBe(40);
  });
});

describe('sharing', () => {
  it('throws ShareUnavailableError when sharing is unavailable', async () => {
    mockAvailable.mockResolvedValue(false);
    await expect(sharePdfFromHtml('<p/>', 'x', 'T')).rejects.toBeInstanceOf(ShareUnavailableError);
    await expect(shareImageFile('file:///a.png', 'x', 'T')).rejects.toBeInstanceOf(ShareUnavailableError);
    expect(mockShare).not.toHaveBeenCalled();
  });

  it('shares png with image mime type', async () => {
    await shareImageFile('file:///a.png', 'x', 'T');
    expect(mockShare).toHaveBeenCalledWith(expect.stringContaining('.png'), expect.objectContaining({ mimeType: 'image/png' }));
  });
});

describe('showShareError', () => {
  it('shows the friendly unavailable dialog', () => {
    showShareError(new ShareUnavailableError());
    const state = useDialogStore.getState();
    expect(state.visible).toBe(true);
    expect(state.title).toBe("Sharing isn't available");
  });

  it('shows the generic failure dialog', () => {
    showShareError(new Error('boom'));
    expect(useDialogStore.getState().title).toBe("Couldn't share");
  });
});

import { exportExpensesCsv } from '../lib/csvExport';

const mockShare = jest.fn();
const mockAvailable = jest.fn();

jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockAvailable(),
  shareAsync: (...a: unknown[]) => mockShare(...a),
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = parts.join('/');
    }
    create() {}
    write() {}
  },
}));

beforeEach(() => {
  mockShare.mockReset();
  mockAvailable.mockReset();
});

describe('exportExpensesCsv', () => {
  it('opens the share sheet with the CSV file', async () => {
    mockAvailable.mockResolvedValue(true);
    await exportExpensesCsv([]);
    expect(mockShare).toHaveBeenCalledWith('cache/tabkeep-expenses.csv', expect.objectContaining({ mimeType: 'text/csv' }));
  });

  it('throws when sharing is unavailable so the caller can show an error', async () => {
    mockAvailable.mockResolvedValue(false);
    await expect(exportExpensesCsv([])).rejects.toThrow();
    expect(mockShare).not.toHaveBeenCalled();
  });
});

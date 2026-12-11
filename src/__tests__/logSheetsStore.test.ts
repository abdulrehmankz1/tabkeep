import AsyncStorage from '@react-native-async-storage/async-storage';
import * as repo from '../db/repositories/logSheets';
import { emptyLogRow, LogSheet } from '../lib/logSheet';
import * as photos from '../lib/logSheetPhotos';
import { useDialogStore } from '../store/useDialogStore';
import { flushLogSheetWrites, LEGACY_STORAGE_KEY, useLogSheetsStore } from '../store/useLogSheetsStore';

jest.mock('../db/repositories/logSheets', () => ({
  fetchAllLogSheets: jest.fn(async () => []),
  insertMissingLogSheets: jest.fn(async () => {}),
  upsertLogSheet: jest.fn(async () => {}),
  deleteLogSheet: jest.fn(async () => {}),
}));

jest.mock('../lib/logSheetPhotos', () => ({
  isPersistedPhoto: jest.fn((uri: string) => uri.startsWith('file:///docs/')),
  persistLogSheetPhoto: jest.fn((id: string) => `file:///docs/log-sheets/${id}.jpg`),
  deleteLogSheetPhoto: jest.fn(),
}));

const mocked = repo as jest.Mocked<typeof repo>;
const mockedPhotos = photos as jest.Mocked<typeof photos>;
const draft = { title: 'March', month: '2026-03', rows: [emptyLogRow()], imageUri: 'file:///cache/scan.jpg' };

beforeEach(async () => {
  jest.clearAllMocks();
  useLogSheetsStore.setState({ sheets: [], draft: null, hydrated: false });
  useDialogStore.setState({ show: jest.fn() });
  await AsyncStorage.clear();
});

describe('useLogSheetsStore', () => {
  it('saves synchronously, then copies the photo and writes through to the DB', async () => {
    const id = useLogSheetsStore.getState().saveSheet(draft);
    expect(useLogSheetsStore.getState().sheets[0].id).toBe(id);
    await flushLogSheetWrites();

    const durableUri = `file:///docs/log-sheets/${id}.jpg`;
    expect(mocked.upsertLogSheet).toHaveBeenCalledWith(expect.objectContaining({ id, imageUri: durableUri }));
    expect(useLogSheetsStore.getState().sheets[0].imageUri).toBe(durableUri);
  });

  it('updates an existing sheet in place, keeping createdAt', async () => {
    const id = useLogSheetsStore.getState().saveSheet(draft);
    const createdAt = useLogSheetsStore.getState().sheets[0].createdAt;
    useLogSheetsStore.getState().saveSheet({ ...draft, id, title: 'April' });
    await flushLogSheetWrites();

    const { sheets } = useLogSheetsStore.getState();
    expect(sheets).toHaveLength(1);
    expect(sheets[0]).toMatchObject({ id, title: 'April', createdAt });
    expect(mocked.upsertLogSheet).toHaveBeenLastCalledWith(expect.objectContaining({ id, title: 'April' }));
  });

  it('keeps the sheet when the photo copy fails', async () => {
    mockedPhotos.persistLogSheetPhoto.mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const id = useLogSheetsStore.getState().saveSheet(draft);
    await flushLogSheetWrites();

    expect(mocked.upsertLogSheet).toHaveBeenCalledWith(expect.objectContaining({ id, imageUri: draft.imageUri }));
    expect(useLogSheetsStore.getState().sheets).toHaveLength(1);
  });

  it('deletes the sheet and its photo', async () => {
    const id = useLogSheetsStore.getState().saveSheet(draft);
    useLogSheetsStore.getState().deleteSheet(id);
    expect(useLogSheetsStore.getState().sheets).toHaveLength(0);
    await flushLogSheetWrites();

    expect(mocked.deleteLogSheet).toHaveBeenCalledWith(id);
    expect(mockedPhotos.deleteLogSheetPhoto).toHaveBeenCalledWith(id);
  });

  it('imports legacy AsyncStorage sheets once, then removes the key', async () => {
    const legacy: LogSheet = { ...draft, id: 'old1', createdAt: 1, updatedAt: 1 };
    await AsyncStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify({ state: { sheets: [legacy] }, version: 0 }));
    mocked.fetchAllLogSheets.mockResolvedValueOnce([legacy]);

    await useLogSheetsStore.getState().hydrate();

    expect(mocked.insertMissingLogSheets).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'old1', imageUri: 'file:///docs/log-sheets/old1.jpg' }),
    ]);
    expect(await AsyncStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    expect(useLogSheetsStore.getState()).toMatchObject({ hydrated: true, sheets: [legacy] });
  });

  it('keeps the legacy key if the import fails', async () => {
    await AsyncStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify({ state: { sheets: [] } }));
    mocked.insertMissingLogSheets.mockRejectedValueOnce(new Error('db locked'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    await useLogSheetsStore.getState().hydrate();
    expect(await AsyncStorage.getItem(LEGACY_STORAGE_KEY)).not.toBeNull();
  });

  it('resyncs from the DB and shows an error when a save fails', async () => {
    mocked.upsertLogSheet.mockRejectedValueOnce(new Error('disk full'));
    mocked.fetchAllLogSheets.mockResolvedValueOnce([]);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    useLogSheetsStore.getState().saveSheet(draft);
    await flushLogSheetWrites();

    expect(useLogSheetsStore.getState().sheets).toHaveLength(0);
    expect(useDialogStore.getState().show).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Couldn't save log sheet" }),
    );
  });

  it('brings a sheet back when its delete fails', async () => {
    const stored: LogSheet = { ...draft, id: 's1', createdAt: 1, updatedAt: 1 };
    useLogSheetsStore.setState({ sheets: [stored] });
    mocked.deleteLogSheet.mockRejectedValueOnce(new Error('db locked'));
    mocked.fetchAllLogSheets.mockResolvedValueOnce([stored]);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    useLogSheetsStore.getState().deleteSheet('s1');
    expect(useLogSheetsStore.getState().sheets).toHaveLength(0);
    await flushLogSheetWrites();

    expect(useLogSheetsStore.getState().sheets).toEqual([stored]);
    expect(useDialogStore.getState().show).toHaveBeenCalled();
  });

  it('defers the resync until queued writes finish', async () => {
    mocked.upsertLogSheet.mockRejectedValueOnce(new Error('disk full'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    useLogSheetsStore.getState().saveSheet(draft);
    const second = useLogSheetsStore.getState().saveSheet({ ...draft, title: 'April' });
    await flushLogSheetWrites();

    expect(mocked.upsertLogSheet).toHaveBeenLastCalledWith(expect.objectContaining({ id: second, title: 'April' }));
    expect(mocked.fetchAllLogSheets).toHaveBeenCalledTimes(1);
  });

  it('marks hydrated even when the DB read fails', async () => {
    mocked.fetchAllLogSheets.mockRejectedValueOnce(new Error('db locked'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await useLogSheetsStore.getState().hydrate();
    expect(useLogSheetsStore.getState()).toMatchObject({ hydrated: true, sheets: [] });
  });
});

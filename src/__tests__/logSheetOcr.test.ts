import TextRecognition from '@react-native-ml-kit/text-recognition';
import { readLogSheetWithGroq } from '../lib/logSheetGroq';
import { isAbortError, readAllPasses, scanLogSheet } from '../lib/logSheetOcr';
import { deleteTempImage, orientUpright, releaseImage } from '../lib/orientImage';

jest.mock('expo-image-manipulator', () => {
  const ref = { width: 3000, height: 4000, release: jest.fn(), saveAsync: jest.fn(async () => ({ uri: 'file://pass.jpg' })) };
  const ctx = { crop: () => ctx, resize: () => ctx, renderAsync: async () => ref, release: jest.fn() };
  return { ImageManipulator: { manipulate: jest.fn(() => ctx) }, SaveFormat: { JPEG: 'jpeg' } };
});
jest.mock('@react-native-ml-kit/text-recognition', () => ({ __esModule: true, default: { recognize: jest.fn(async () => ({ blocks: [] })) } }));
jest.mock('../lib/orientImage', () => ({
  orientUpright: jest.fn(async (uri: string) => ({ uri, rotated: 0 })),
  releaseImage: jest.fn(),
  deleteTempImage: jest.fn(),
}));
jest.mock('../lib/logSheetGroq', () => ({ readLogSheetWithGroq: jest.fn(async () => ({ ok: false, reason: 'network' })) }));

const recognize = TextRecognition.recognize as jest.Mock;
const manipulate = () => jest.requireMock('expo-image-manipulator').ImageManipulator.manipulate as jest.Mock;
const PASSES = 2 + 3 * 4;

beforeEach(() => {
  jest.clearAllMocks();
  recognize.mockImplementation(async () => ({ blocks: [] }));
});

describe('readAllPasses', () => {
  it('reuses a known size, frees every render and deletes every pass file', async () => {
    await readAllPasses('file://sheet.jpg', { width: 3000, height: 4000 });
    expect(manipulate()).toHaveBeenCalledTimes(PASSES);
    expect(recognize).toHaveBeenCalledTimes(PASSES);
    expect(deleteTempImage).toHaveBeenCalledTimes(PASSES);
    expect(releaseImage).toHaveBeenCalledTimes(PASSES * 2);
  });

  it('decodes once for the size when it is unknown and releases it', async () => {
    await readAllPasses('file://sheet.jpg');
    expect(manipulate()).toHaveBeenCalledTimes(PASSES + 1);
    expect(releaseImage).toHaveBeenCalledTimes(PASSES * 2 + 2);
  });

  it('deletes the pass file even when recognition fails', async () => {
    recognize.mockRejectedValueOnce(new Error('ml kit'));
    await expect(readAllPasses('file://sheet.jpg', { width: 10, height: 10 })).rejects.toThrow('ml kit');
    expect(deleteTempImage).toHaveBeenCalledWith('file://pass.jpg');
  });
});

describe('scanLogSheet abort', () => {
  it('rejects with an AbortError before any work when already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const err = await scanLogSheet('file://sheet.jpg', undefined, { signal: controller.signal }).catch((e) => e);
    expect(isAbortError(err)).toBe(true);
    expect(orientUpright).not.toHaveBeenCalled();
  });

  it('passes the signal to the AI read and stops between on-device passes', async () => {
    const controller = new AbortController();
    recognize.mockImplementation(async () => {
      if (recognize.mock.calls.length === 3) controller.abort();
      return { blocks: [] };
    });
    const err = await scanLogSheet('file://sheet.jpg', undefined, { signal: controller.signal }).catch((e) => e);
    expect(isAbortError(err)).toBe(true);
    expect((readLogSheetWithGroq as jest.Mock).mock.calls[0][1].signal).toBe(controller.signal);
    expect(recognize).toHaveBeenCalledTimes(3);
  });

  it('stops after a cancelled AI read without reading on device', async () => {
    const controller = new AbortController();
    (readLogSheetWithGroq as jest.Mock).mockImplementationOnce(async () => {
      controller.abort();
      return { ok: false, reason: 'cancelled' };
    });
    const err = await scanLogSheet('file://sheet.jpg', undefined, { signal: controller.signal }).catch((e) => e);
    expect(isAbortError(err)).toBe(true);
    expect(recognize).not.toHaveBeenCalled();
  });
});

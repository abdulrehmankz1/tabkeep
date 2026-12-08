import { deleteLogSheetPhoto, persistLogSheetPhoto } from '../lib/logSheetPhotos';

const mockFiles = new Set<string>();

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    name: string;
    constructor(dirOrUri: { uri: string } | string, name?: string) {
      this.uri = typeof dirOrUri === 'string' ? dirOrUri : `${dirOrUri.uri}/${name}`;
      this.name = this.uri.split('/').pop()!;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    copy(dest: File) {
      mockFiles.add(dest.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(parent: { uri: string }, name: string) {
      this.uri = `${parent.uri}/${name}`;
    }
    get exists() {
      return true;
    }
    create() {}
    list() {
      return [...mockFiles].filter((u) => u.startsWith(`${this.uri}/`)).map((u) => new File(u));
    }
  }
  return { File, Directory, Paths: { document: { uri: 'file:///docs' } } };
});

const dir = 'file:///docs/log-sheets';

beforeEach(() => mockFiles.clear());

describe('logSheetPhotos', () => {
  it('saves under a fresh timestamped name and removes the previous photos', () => {
    mockFiles.add(`${dir}/abc-1.jpg`);
    mockFiles.add(`${dir}/abc.jpg`);
    mockFiles.add(`${dir}/abcd-1.jpg`);
    const uri = persistLogSheetPhoto('abc', 'file:///cache/scan.jpg');

    expect(uri).toMatch(/^file:\/\/\/docs\/log-sheets\/abc-\d+\.jpg$/);
    expect([...mockFiles].sort()).toEqual([`${dir}/abcd-1.jpg`, uri].sort());
  });

  it("deletes every photo of a sheet and nothing else", () => {
    mockFiles.add(`${dir}/abc.jpg`);
    mockFiles.add(`${dir}/abc-123.jpg`);
    mockFiles.add(`${dir}/abc-x-123.jpg`);
    deleteLogSheetPhoto('abc');
    expect([...mockFiles]).toEqual([`${dir}/abc-x-123.jpg`]);
  });
});

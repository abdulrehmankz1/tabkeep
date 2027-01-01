const sentIds = new Set<string>();
let running = 0;

export async function trackSyncRun<T>(run: () => Promise<T>): Promise<T> {
  running++;
  try {
    return await run();
  } finally {
    running--;
  }
}

export function noteSentDeletions(ids: readonly string[]): void {
  for (const id of ids) sentIds.add(id);
}

export function mayHaveSentDeletion(id: string): boolean {
  return running > 0 || sentIds.has(id);
}

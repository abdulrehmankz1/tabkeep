import { database } from '../../db';
import { ensureSynced } from '../shareLink';
import { syncNow } from './syncEngine';
import { countPendingChanges } from './syncRunner';

const MAX_UPLOAD_TRIES = 3;

export async function ensureUploaded(): Promise<boolean> {
  for (let attempt = 1; attempt <= MAX_UPLOAD_TRIES; attempt++) {
    if (!(await ensureSynced())) return false;
    if ((await countPendingChanges(database)) === 0) return true;
    if (attempt < MAX_UPLOAD_TRIES) await syncNow();
  }
  return false;
}

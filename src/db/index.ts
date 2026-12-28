import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import migrations from './migrations';
import schema from './schema';
import { ALL_MODEL_CLASSES } from './models';

let setupError: Error | null = null;

export const getDatabaseSetupError = () => setupError;

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  jsi: true,
  onSetUpError: (error) => {
    setupError = error;
    console.error('[db] setup failed', error);
  },
});

export const database = new Database({
  adapter,
  modelClasses: ALL_MODEL_CLASSES,
});

import type { Model } from '@nozbe/watermelondb';

export function prepareRevive<M extends Model>(record: M, change: (record: M) => void = () => {}): M {
  record._raw._status = 'updated';
  return record.prepareUpdate((r) => change(r as M)) as M;
}

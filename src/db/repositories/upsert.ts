import type { Model } from '@nozbe/watermelondb';

interface CollectionLike<M extends Model> {
  prepareCreate: (build: (record: M) => void) => M;
}

export function upsertOps<M extends Model, R extends { id: string }>(
  collection: CollectionLike<M>,
  existing: M[],
  records: R[],
  write: (record: M, input: R) => void,
): Model[] {
  const byId = new Map(existing.map((r) => [r.id, r]));
  const keep = new Set(records.map((r) => r.id));
  return [
    ...existing.filter((r) => !keep.has(r.id)).map((r) => r.prepareDestroyPermanently()),
    ...records.map((input) => {
      const current = byId.get(input.id);
      if (current) return current.prepareUpdate((r) => write(r as M, input));
      return collection.prepareCreate((r) => {
        r._raw.id = input.id;
        write(r, input);
      });
    }),
  ];
}

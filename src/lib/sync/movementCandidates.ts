import type { MovementCandidates } from '../../db/repositories/entryMovements';
import type { mapServerToLocal } from './mapping';

type LocalChanges = ReturnType<typeof mapServerToLocal>;

const writtenIds = (changes: LocalChanges[string] | undefined): string[] =>
  [...(changes?.created ?? []), ...(changes?.updated ?? [])].map((r) => r.id as string);

export function movementCandidates(changes: LocalChanges): MovementCandidates {
  return {
    entryIds: [...writtenIds(changes.transactions), ...writtenIds(changes.transfers)],
    deletedEntryIds: [...(changes.transactions?.deleted ?? [])],
  };
}

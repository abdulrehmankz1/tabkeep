import type { RawTransferRecord } from '../db/repositories/accounts';
import type {
  RawEntryRecord,
  RawPersonRecordWithIds,
  RestorablePersonRecord,
  WithId,
} from '../db/repositories/people';
import { movementFromTransfer, movementSides } from './entryMovement';
import { DELETED_PERSON_ID } from './expensePayer';

export type PackedPersonRecord = Omit<RawPersonRecordWithIds, 'entries'> & {
  entries: (WithId<RawEntryRecord> & { accountId?: string })[];
};

interface RestoredIds {
  personIds: readonly (string | undefined)[];
  entryIds: readonly (string | undefined)[];
}

export function packMovements(
  people: readonly RawPersonRecordWithIds[],
  transfers: readonly RawTransferRecord[],
): { people: PackedPersonRecord[]; transfers: RawTransferRecord[] } {
  const entryIds = new Set(people.flatMap((p) => p.entries.map((e) => e.id)));
  const accountByEntry = new Map<string, string>();

  const kept = transfers.flatMap((transfer) => {
    const movement = movementFromTransfer(transfer);
    if (!movement) return [transfer];
    if (transfer.deletedAt) return [];
    if (entryIds.has(movement.entryId)) {
      accountByEntry.set(movement.entryId, movement.accountId);
      return [];
    }
    if (transfer.amount <= 0) return [];
    const direction = transfer.fromAccountId === movement.accountId ? 'gave' : 'received';
    return [{ ...transfer, ...movementSides(direction, movement.accountId, DELETED_PERSON_ID) }];
  });

  const packed = people.map((person) => ({
    ...person,
    entries: person.entries.map((entry) => {
      const accountId = accountByEntry.get(entry.id);
      return accountId ? { ...entry, accountId } : entry;
    }),
  }));
  return { people: packed, transfers: kept };
}

export function isDeletedPersonMovement(
  transfer: RawTransferRecord,
  accountIds: ReadonlySet<string>,
): boolean {
  const movement = movementFromTransfer(transfer);
  return (
    movement !== undefined &&
    movement.personId === DELETED_PERSON_ID &&
    !transfer.deletedAt &&
    accountIds.has(movement.accountId)
  );
}

function movementsForRestore(
  people: readonly RestorablePersonRecord[],
  { personIds, entryIds }: RestoredIds,
  accountIds: ReadonlySet<string>,
): RawTransferRecord[] {
  const entries = people.flatMap((person, i) =>
    person.entries.map((entry) => ({ entry, personId: personIds[i] })),
  );
  return entries.flatMap(({ entry, personId }, i) => {
    const id = entryIds[i];
    const { accountId } = entry;
    if (!id || !personId || !accountId || !accountIds.has(accountId) || entry.amount <= 0) return [];
    return [
      {
        id,
        ...movementSides(entry.direction, accountId, personId),
        amount: entry.amount,
        note: entry.note,
        occurredAt: Date.parse(entry.occurredAt),
        createdAt: Date.parse(entry.createdAt),
      },
    ];
  });
}

export function transfersForRestore(
  { accounts, transfers }: { accounts: readonly { id: string }[]; transfers: RawTransferRecord[] },
  people: readonly RestorablePersonRecord[],
  ids: RestoredIds,
): RawTransferRecord[] {
  const entryIds = new Set(ids.entryIds);
  return [
    ...movementsForRestore(people, ids, new Set(accounts.map((a) => a.id))),
    ...transfers.filter((t) => !entryIds.has(t.id) || !movementFromTransfer(t)),
  ];
}

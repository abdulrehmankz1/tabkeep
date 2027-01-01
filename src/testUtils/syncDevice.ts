import type Transaction from '../db/models/Transaction';
import type Transfer from '../db/models/Transfer';
import type * as AccountsRepo from '../db/repositories/accounts';
import type * as PeopleRepo from '../db/repositories/people';
import { accountBalances } from '../lib/accountBalance';
import { calculateBalance } from '../lib/balance';
import { movementFromTransfer } from '../lib/entryMovement';
import type * as SyncRunner from '../lib/sync/syncRunner';
import type * as Tombstones from '../lib/sync/tombstones';
import type { FakeServer } from './fakeSyncServer';

type DeviceModules = typeof AccountsRepo &
  typeof PeopleRepo &
  Pick<typeof Tombstones, 'recordTombstone' | 'SYNCED_TABLES'> &
  Pick<typeof SyncRunner, 'runSync' | 'countPendingChanges'> & {
    database: typeof import('../db/index').database;
  };

function loadDeviceModules(): DeviceModules {
  let loaded!: DeviceModules;
  jest.isolateModules(() => {
    loaded = {
      ...require('../db/repositories/accounts'),
      ...require('../db/repositories/people'),
      ...require('../lib/sync/syncRunner'),
      ...require('../lib/sync/tombstones'),
      database: require('../db/index').database,
    };
  });
  return loaded;
}

export function createSyncDevice(server: FakeServer) {
  const loaded = loadDeviceModules();
  const { database } = loaded;
  database.withChangesForTables([...loaded.SYNCED_TABLES]).subscribe((changes) => {
    for (const { record, type } of changes ?? [])
      if (type === 'destroyed')
        loaded.recordTombstone(database, record.table as Tombstones.SyncedTable, record.id);
  });
  const entries = () => database.get<Transaction>('transactions').query().fetch();
  const copyOf = async (id: string) => {
    const { amount, direction, note, occurredAt } = (await entries()).find((e) => e.id === id)!;
    return { id, amount, direction, note, occurredAt: occurredAt.getTime() };
  };
  return {
    ...loaded,
    entries,
    sync: () => loaded.runSync(database, server as unknown as SyncRunner.SyncClient),
    pending: () => loaded.countPendingChanges(database),
    transferRows: () => database.get<Transfer>('transfers').query().fetch(),
    async accountOf(id: string) {
      const row = (await loaded.fetchAllTransfers()).find((t) => t.id === id);
      return row && movementFromTransfer(row)?.accountId;
    },
    async edit(personId: string, id: string, patch: Partial<PeopleRepo.EntryPatch>) {
      await loaded.updateEntryRecord(personId, id, { ...(await copyOf(id)), ...patch });
    },
    async undoable(personId: string, id: string) {
      const copy = await copyOf(id);
      return () => loaded.restoreEntryRecord(personId, copy);
    },
    async personBalance(personId: string) {
      const person = (await loaded.fetchAllPeople()).find((p) => p.id === personId);
      return calculateBalance(person?.entries ?? []);
    },
    async accountBalance(accountId: string) {
      const totals = accountBalances({
        accounts: await loaded.fetchAllAccounts(),
        transfers: await loaded.fetchAllTransfers(),
        incomes: [],
        expenses: [],
        links: [],
        goals: [],
        goalEntries: [],
      });
      return totals.get(accountId);
    },
  };
}

export type SyncDevice = ReturnType<typeof createSyncDevice>;

export async function syncRounds(...devices: SyncDevice[]) {
  for (let round = 0; round < 3; round++) for (const device of devices) await device.sync();
}

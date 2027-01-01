import { create } from 'zustand';
import { MockPerson, PersonEntry } from '../data/mockPeople';
import {
  addIncomingEntryRecord,
  createEntry,
  createPerson,
  deleteEntryRecord,
  EntryPatch,
  fetchAllPeople,
  movePersonToBin,
  NewEntryInput,
  permanentlyDeletePerson,
  purgeExpiredPeople,
  restoreEntryRecord,
  restorePerson as restorePersonInDb,
  updateEntryRecord,
  updatePersonRecord,
} from '../db/repositories/people';
import { t } from '../i18n';
import { BIN_RETENTION_DAYS } from '../lib/bin';
import type { EntrySnapshot } from '../lib/entryRequest';
import { showActionError } from '../lib/saveError';
import { refreshEntryAccounts } from './entryAccounts';
import { useDialogStore } from './useDialogStore';
import { showUndo } from './useSnackbarStore';

interface PeopleState {
  people: MockPerson[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  reload: () => Promise<void>;
  addPerson: (name: string, phone?: string) => Promise<string>;
  updatePerson: (personId: string, patch: { name: string; phone?: string }) => Promise<void>;
  addEntry: (personId: string, entry: NewEntryInput) => Promise<void>;
  acceptIncomingEntry: (personId: string, requestId: string, snapshot: EntrySnapshot) => Promise<'added' | 'alreadyAdded'>;
  updateEntry: (personId: string, entryId: string, patch: EntryPatch) => Promise<void>;
  deleteEntry: (personId: string, entryId: string) => Promise<void>;
  restoreEntry: (personId: string, entry: PersonEntry) => Promise<void>;
  moveToBin: (id: string) => Promise<void>;
  restorePerson: (id: string) => Promise<void>;
  permanentlyDelete: (id: string) => Promise<void>;
  purgeExpiredBinItems: () => Promise<void>;
}

async function reloadWithAccounts(set: (state: Pick<PeopleState, 'people'>) => void) {
  const [people] = await Promise.all([fetchAllPeople(), refreshEntryAccounts()]);
  set({ people });
}

export const usePeopleStore = create<PeopleState>((set, get) => ({
  people: [],
  hydrated: false,
  hydrate: async () => {
    try {
      try {
        await purgeExpiredPeople();
      } catch (error) {
        console.warn('[people] purge expired failed', error);
      }
      await get().reload();
    } catch (error) {
      console.warn('[people] hydrate failed', error);
    } finally {
      set({ hydrated: true });
    }
  },
  reload: async () => {
    set({ people: await fetchAllPeople() });
  },
  addPerson: async (name, phone) => {
    const person = await createPerson(name, phone);
    set((state) => ({ people: [person, ...state.people.filter((p) => p.id !== person.id)] }));
    return person.id;
  },
  updatePerson: async (personId, patch) => {
    await updatePersonRecord(personId, patch);
    set({ people: await fetchAllPeople() });
  },
  addEntry: async (personId, entry) => {
    await createEntry(personId, entry);
    await reloadWithAccounts(set);
  },
  acceptIncomingEntry: async (personId, requestId, snapshot) => {
    const result = await addIncomingEntryRecord(personId, requestId, snapshot);
    await reloadWithAccounts(set);
    return result;
  },
  updateEntry: async (personId, entryId, patch) => {
    await updateEntryRecord(personId, entryId, patch);
    await reloadWithAccounts(set);
  },
  deleteEntry: async (personId, entryId) => {
    await deleteEntryRecord(personId, entryId);
    await reloadWithAccounts(set);
  },
  restoreEntry: async (personId, entry) => {
    if (!(await restoreEntryRecord(personId, entry))) return;
    await reloadWithAccounts(set);
  },
  moveToBin: async (id) => {
    const target = get().people.find((e) => e.id === id);
    if (target?.deletedAt) return;
    await movePersonToBin(id);
    set((state) => ({
      people: state.people.map((p) => (p.id === id ? { ...p, deletedAt: Date.now() } : p)),
    }));
  },
  restorePerson: async (id) => {
    const target = get().people.find((e) => e.id === id);
    if (target && !target.deletedAt) return;
    await restorePersonInDb(id);
    set((state) => ({
      people: state.people.map((p) => (p.id === id ? { ...p, deletedAt: undefined } : p)),
    }));
  },
  permanentlyDelete: async (id) => {
    if (!get().people.some((e) => e.id === id)) return;
    await permanentlyDeletePerson(id);
    set((state) => ({ people: state.people.filter((p) => p.id !== id) }));
  },
  purgeExpiredBinItems: async () => {
    await purgeExpiredPeople();
    const people = await fetchAllPeople();
    set({ people });
  },
}));

export function confirmMoveToBinPerson(id: string, name: string, onDeleted?: () => void) {
  useDialogStore.getState().show({
    title: t('expenses.moveToBin.title'),
    message: t('expenses.moveToBin.personMessage', { name, days: BIN_RETENTION_DAYS }),
    confirmText: t('expenses.moveToBin.confirm'),
    destructive: true,
    onConfirm: async () => {
      try {
        await usePeopleStore.getState().moveToBin(id);
        onDeleted?.();
        showUndo(t('snackbar.personBinned'), () => usePeopleStore.getState().restorePerson(id));
      } catch (error) {
        showActionError(t('expenses.moveToBin.error'), error);
      }
    },
  });
}

export function confirmPermanentDeletePerson(id: string, name: string, onDeleted?: () => void) {
  useDialogStore.getState().show({
    title: t('expenses.delete.title'),
    message: t('expenses.delete.message', { name }),
    confirmText: t('expenses.delete.confirm'),
    destructive: true,
    onConfirm: async () => {
      try {
        await usePeopleStore.getState().permanentlyDelete(id);
        onDeleted?.();
      } catch (error) {
        showActionError(t('expenses.delete.personError'), error);
      }
    },
  });
}

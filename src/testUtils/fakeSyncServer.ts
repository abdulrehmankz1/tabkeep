import { CORE_TABLES, FINANCE_TABLES } from '../lib/sync/tombstones';

type Row = { id: string; [column: string]: unknown };
type StoredRow = Row & { _ins: number; _upd: number; _del: number | null };
export type TableChanges = { created: Row[]; updated: Row[]; deleted: string[] };
type RpcArgs = { last_pulled_at?: number | null; changes?: Record<string, TableChanges> };

export class FakeServer {
  tables = new Map<string, Map<string, StoredRow>>(
    [...CORE_TABLES, ...FINANCE_TABLES].map((t) => [t, new Map()]),
  );
  clock = 1000;
  duringPush?: (changes: Record<string, TableChanges>) => Promise<void>;

  constructor(
    readonly overlap = 0,
    readonly finance = true,
  ) {}

  live(table: string) {
    return [...this.tables.get(table)!.values()].filter((r) => r._del === null);
  }

  async rpc(name: string, args: RpcArgs) {
    const isFinance = name.includes('finance');
    if (isFinance && !this.finance)
      return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
    const tables = isFinance ? FINANCE_TABLES : CORE_TABLES;
    if (name.startsWith('pull')) return { data: this.pull(tables, args), error: null };
    this.push(tables, args.changes!);
    await this.duringPush?.(args.changes!);
    return { data: null, error: null };
  }

  private pull(tables: readonly string[], args: RpcArgs) {
    const cutoff = args.last_pulled_at ? args.last_pulled_at - this.overlap : 0;
    const changes = Object.fromEntries(
      tables.map((t) => {
        const rows = [...this.tables.get(t)!.values()];
        const live = rows.filter((r) => r._del === null);
        const strip = ({ _ins, _upd, _del, ...r }: StoredRow) => r;
        return [
          t,
          {
            created: live.filter((r) => r._ins > cutoff).map(strip),
            updated: live.filter((r) => r._ins <= cutoff && r._upd > cutoff).map(strip),
            deleted: rows.filter((r) => r._del !== null && r._del > cutoff).map((r) => r.id),
          },
        ];
      }),
    );
    return { changes, timestamp: ++this.clock };
  }

  private push(tables: readonly string[], changes: Record<string, TableChanges>) {
    for (const t of tables) {
      const stored = this.tables.get(t)!;
      for (const row of [...changes[t].created, ...changes[t].updated]) {
        const now = ++this.clock;
        stored.set(row.id, {
          ...row,
          _ins: stored.get(row.id)?._ins ?? now,
          _upd: now,
          _del: null,
        });
      }
      for (const id of changes[t].deleted) {
        const row = stored.get(id);
        if (row) row._del = ++this.clock;
        if (t === 'people') this.deleteEntriesOf(id);
      }
    }
  }

  private deleteEntriesOf(personId: string) {
    for (const row of this.tables.get('transactions')!.values())
      if (row.person_id === personId) row._del ??= ++this.clock;
  }
}

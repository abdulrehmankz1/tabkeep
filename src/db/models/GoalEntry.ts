import { Model } from '@nozbe/watermelondb';

export type GoalEntryKind = 'deposit' | 'withdraw' | 'purchase';

export default class GoalEntry extends Model {
  static table = 'goal_entries';
  static associations = {
    goals: { type: 'belongs_to' as const, key: 'goal_id' },
  };

  get goalId(): string {
    return this._getRaw('goal_id') as string;
  }
  set goalId(value: string) {
    this._setRaw('goal_id', value);
  }

  get accountId(): string {
    return this._getRaw('account_id') as string;
  }
  set accountId(value: string) {
    this._setRaw('account_id', value);
  }

  get expenseId(): string | undefined {
    return (this._getRaw('expense_id') as string | null) ?? undefined;
  }
  set expenseId(value: string | undefined) {
    this._setRaw('expense_id', value ?? null);
  }

  get kind(): GoalEntryKind {
    return this._getRaw('kind') as GoalEntryKind;
  }
  set kind(value: GoalEntryKind) {
    this._setRaw('kind', value);
  }

  get amount(): number {
    return this._getRaw('amount') as number;
  }
  set amount(value: number) {
    this._setRaw('amount', value);
  }

  get note(): string | undefined {
    return (this._getRaw('note') as string | null) ?? undefined;
  }
  set note(value: string | undefined) {
    this._setRaw('note', value ?? null);
  }

  get occurredAt(): number {
    return this._getRaw('occurred_at') as number;
  }
  set occurredAt(value: number) {
    this._setRaw('occurred_at', value);
  }

  get createdAt(): number {
    return this._getRaw('created_at') as number;
  }
  set createdAt(value: number) {
    this._setRaw('created_at', value);
  }

  get deletedAt(): number | undefined {
    return (this._getRaw('deleted_at') as number | null) ?? undefined;
  }
  set deletedAt(value: number | undefined) {
    this._setRaw('deleted_at', value ?? null);
  }
}

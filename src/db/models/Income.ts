import { Model } from '@nozbe/watermelondb';

export default class Income extends Model {
  static table = 'incomes';

  get accountId(): string {
    return this._getRaw('account_id') as string;
  }
  set accountId(value: string) {
    this._setRaw('account_id', value);
  }

  get amount(): number {
    return this._getRaw('amount') as number;
  }
  set amount(value: number) {
    this._setRaw('amount', value);
  }

  get category(): string {
    return this._getRaw('category') as string;
  }
  set category(value: string) {
    this._setRaw('category', value);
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

  get source(): string {
    return this._getRaw('source') as string;
  }
  set source(value: string) {
    this._setRaw('source', value);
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

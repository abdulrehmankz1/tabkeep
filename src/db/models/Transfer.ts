import { Model } from '@nozbe/watermelondb';

export default class Transfer extends Model {
  static table = 'transfers';

  get fromAccountId(): string {
    return this._getRaw('from_account_id') as string;
  }
  set fromAccountId(value: string) {
    this._setRaw('from_account_id', value);
  }

  get toAccountId(): string {
    return this._getRaw('to_account_id') as string;
  }
  set toAccountId(value: string) {
    this._setRaw('to_account_id', value);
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

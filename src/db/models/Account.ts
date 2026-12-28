import { Model } from '@nozbe/watermelondb';

export type AccountKind = 'cash' | 'bank' | 'wallet' | 'savings' | 'other';

export default class Account extends Model {
  static table = 'accounts';

  get name(): string {
    return this._getRaw('name') as string;
  }
  set name(value: string) {
    this._setRaw('name', value);
  }

  get kind(): AccountKind {
    return this._getRaw('kind') as AccountKind;
  }
  set kind(value: AccountKind) {
    this._setRaw('kind', value);
  }

  get icon(): string {
    return this._getRaw('icon') as string;
  }
  set icon(value: string) {
    this._setRaw('icon', value);
  }

  get color(): string {
    return this._getRaw('color') as string;
  }
  set color(value: string) {
    this._setRaw('color', value);
  }

  get openingBalance(): number {
    return this._getRaw('opening_balance') as number;
  }
  set openingBalance(value: number) {
    this._setRaw('opening_balance', value);
  }

  get balanceStartAt(): number {
    return this._getRaw('balance_start_at') as number;
  }
  set balanceStartAt(value: number) {
    this._setRaw('balance_start_at', value);
  }

  get isDefault(): boolean {
    return this._getRaw('is_default') === true;
  }
  set isDefault(value: boolean) {
    this._setRaw('is_default', value);
  }

  get archived(): boolean {
    return this._getRaw('archived') === true;
  }
  set archived(value: boolean) {
    this._setRaw('archived', value);
  }

  get sortOrder(): number {
    return (this._getRaw('sort_order') as number | null) ?? 0;
  }
  set sortOrder(value: number) {
    this._setRaw('sort_order', value);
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

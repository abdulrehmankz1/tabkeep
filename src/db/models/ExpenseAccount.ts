import { Model } from '@nozbe/watermelondb';

export default class ExpenseAccount extends Model {
  static table = 'expense_accounts';

  get expenseId(): string {
    return this._getRaw('expense_id') as string;
  }
  set expenseId(value: string) {
    this._setRaw('expense_id', value);
  }

  get accountId(): string {
    return this._getRaw('account_id') as string;
  }
  set accountId(value: string) {
    this._setRaw('account_id', value);
  }

  get createdAt(): number {
    return this._getRaw('created_at') as number;
  }
  set createdAt(value: number) {
    this._setRaw('created_at', value);
  }
}

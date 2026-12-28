import { Model } from '@nozbe/watermelondb';

export type GoalStatus = 'active' | 'completed' | 'archived';

export default class Goal extends Model {
  static table = 'goals';
  static associations = {
    goal_entries: { type: 'has_many' as const, foreignKey: 'goal_id' },
  };

  get name(): string {
    return this._getRaw('name') as string;
  }
  set name(value: string) {
    this._setRaw('name', value);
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

  get targetAmount(): number {
    return this._getRaw('target_amount') as number;
  }
  set targetAmount(value: number) {
    this._setRaw('target_amount', value);
  }

  get targetDate(): number | undefined {
    return (this._getRaw('target_date') as number | null) ?? undefined;
  }
  set targetDate(value: number | undefined) {
    this._setRaw('target_date', value ?? null);
  }

  get status(): GoalStatus {
    return this._getRaw('status') as GoalStatus;
  }
  set status(value: GoalStatus) {
    this._setRaw('status', value);
  }

  get completedAt(): number | undefined {
    return (this._getRaw('completed_at') as number | null) ?? undefined;
  }
  set completedAt(value: number | undefined) {
    this._setRaw('completed_at', value ?? null);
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

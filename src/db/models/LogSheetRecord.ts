import { Model } from '@nozbe/watermelondb';

export default class LogSheetRecord extends Model {
  static table = 'log_sheets';

  get title(): string {
    return this._getRaw('title') as string;
  }
  set title(value: string) {
    this._setRaw('title', value);
  }

  get month(): string | null {
    return (this._getRaw('month') as string | null) ?? null;
  }
  set month(value: string | null) {
    this._setRaw('month', value ?? null);
  }

  get rowsJson(): string {
    return this._getRaw('rows_json') as string;
  }
  set rowsJson(value: string) {
    this._setRaw('rows_json', value);
  }

  get columnsJson(): string | null {
    return (this._getRaw('columns_json') as string | null) ?? null;
  }
  set columnsJson(value: string | null) {
    this._setRaw('columns_json', value ?? null);
  }

  get imageUri(): string | undefined {
    return (this._getRaw('image_uri') as string | null) ?? undefined;
  }
  set imageUri(value: string | undefined) {
    this._setRaw('image_uri', value ?? null);
  }

  get createdAt(): number {
    return this._getRaw('created_at') as number;
  }
  set createdAt(value: number) {
    this._setRaw('created_at', value);
  }

  get updatedAt(): number {
    return this._getRaw('updated_at') as number;
  }
  set updatedAt(value: number) {
    this._setRaw('updated_at', value);
  }
}

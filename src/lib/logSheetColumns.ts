import { COLUMN_LABELS, LOG_FIELDS, LogField, LogRow, METER_GROUPS, NumericLogField, round2 } from './logSheet';

export type CustomColumnKind = 'number' | 'text';
export type ColumnKind = CustomColumnKind | 'date';

export interface CustomColumn {
  id: string;
  label: string;
  kind: CustomColumnKind;
}

export interface LogColumnConfig {
  builtIn: Partial<Record<LogField, { label?: string; hidden?: boolean }>>;
  order?: string[];
  custom: CustomColumn[];
}

export interface ResolvedColumn {
  key: string;
  label: string;
  kind: ColumnKind;
  builtIn: boolean;
  hidden: boolean;
  /** True when the user changed a built-in label. */
  renamed: boolean;
  /** Computed Difference columns are read-only. */
  derived: boolean;
}

export const DEFAULT_COLUMNS: LogColumnConfig = { builtIn: {}, custom: [] };

export const DERIVED_FIELDS: readonly LogField[] = METER_GROUPS.map((g) => g.diff);

const CUSTOM_PREFIX = 'c_';
const MAX_LABEL = 40;

export const isBuiltInField = (key: string): key is LogField => (LOG_FIELDS as readonly string[]).includes(key);

export const newCustomColumnId = () => `${CUSTOM_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const builtInKind = (field: LogField): ColumnKind => (field === 'date' ? 'date' : field === 'remarks' ? 'text' : 'number');

export function labelFor(config: LogColumnConfig | undefined, field: LogField): string {
  return config?.builtIn[field]?.label?.trim() || COLUMN_LABELS[field];
}

/** Every column (hidden included) in display order; date is always first. */
export function allColumns(config: LogColumnConfig = DEFAULT_COLUMNS): ResolvedColumn[] {
  const customById = new Map(config.custom.map((c) => [c.id, c]));
  const keys: string[] = [];
  const seen = new Set<string>(['date']);
  for (const key of config.order ?? []) {
    if (seen.has(key) || (!isBuiltInField(key) && !customById.has(key))) continue;
    seen.add(key);
    keys.push(key);
  }
  for (const f of LOG_FIELDS) if (!seen.has(f)) keys.push(f);
  for (const c of config.custom) if (!seen.has(c.id)) keys.push(c.id);

  return ['date', ...keys].map((key) => {
    if (isBuiltInField(key)) {
      const override = config.builtIn[key];
      return {
        key,
        label: labelFor(config, key),
        kind: builtInKind(key),
        builtIn: true,
        hidden: key !== 'date' && !!override?.hidden,
        renamed: labelFor(config, key) !== COLUMN_LABELS[key],
        derived: DERIVED_FIELDS.includes(key),
      };
    }
    const c = customById.get(key)!;
    return { key, label: c.label, kind: c.kind, builtIn: false, hidden: false, renamed: false, derived: false };
  });
}

export function visibleColumns(config?: LogColumnConfig): ResolvedColumn[] {
  return allColumns(config).filter((c) => !c.hidden);
}

/** Custom columns for the OCR reader, so it can return their values per row. */
export function extraColumnsFor(config?: LogColumnConfig): { id: string; label: string; kind: CustomColumnKind }[] {
  return (config ?? DEFAULT_COLUMNS).custom.map(({ id, label, kind }) => ({ id, label, kind }));
}

export const isBuiltInHidden = (config: LogColumnConfig | undefined, field: LogField) =>
  field !== 'date' && !!config?.builtIn[field]?.hidden;

// ---- Config edits (pure, return new configs) ----

export function renameColumn(config: LogColumnConfig, key: string, label: string): LogColumnConfig {
  const text = label.slice(0, MAX_LABEL);
  // Raw text is kept while editing; blank labels fall back to the default (normalizeColumns tidies up).
  if (isBuiltInField(key)) return { ...config, builtIn: { ...config.builtIn, [key]: { ...config.builtIn[key], label: text } } };
  return { ...config, custom: config.custom.map((c) => (c.id === key ? { ...c, label: text } : c)) };
}

export function setColumnHidden(config: LogColumnConfig, field: LogField, hidden: boolean): LogColumnConfig {
  if (field === 'date') return config;
  return { ...config, builtIn: { ...config.builtIn, [field]: { ...config.builtIn[field], hidden } } };
}

export function moveColumn(config: LogColumnConfig, key: string, delta: -1 | 1): LogColumnConfig {
  const keys = allColumns(config)
    .map((c) => c.key)
    .filter((k) => k !== 'date');
  const from = keys.indexOf(key);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= keys.length) return config;
  [keys[from], keys[to]] = [keys[to], keys[from]];
  return { ...config, order: keys };
}

export function addCustomColumn(config: LogColumnConfig, label: string, kind: CustomColumnKind): LogColumnConfig {
  const column: CustomColumn = { id: newCustomColumnId(), label: label.trim().slice(0, MAX_LABEL) || 'New column', kind };
  const order = config.order ? [...config.order, column.id] : undefined;
  return { ...config, custom: [...config.custom, column], order };
}

export function removeCustomColumn(config: LogColumnConfig, id: string): LogColumnConfig {
  return {
    ...config,
    custom: config.custom.filter((c) => c.id !== id),
    order: config.order?.filter((k) => k !== id),
  };
}

/** Drops values of custom columns that are no longer in the config. */
export function pruneRowExtras(rows: LogRow[], config: LogColumnConfig): LogRow[] {
  const ids = new Set(config.custom.map((c) => c.id));
  return rows.map((row) => {
    if (!row.extra || Object.keys(row.extra).every((id) => ids.has(id))) return row;
    const extra = Object.fromEntries(Object.entries(row.extra).filter(([id]) => ids.has(id)));
    return { ...row, extra };
  });
}

// ---- Totals ----

export interface CustomTotal {
  id: string;
  label: string;
  total: number;
}

export function customNumberTotals(rows: LogRow[], config?: LogColumnConfig): CustomTotal[] {
  return (config ?? DEFAULT_COLUMNS).custom
    .filter((c) => c.kind === 'number')
    .map((c) => ({
      id: c.id,
      label: c.label,
      total: round2(
        rows.reduce((acc, r) => {
          const v = r.extra?.[c.id];
          return acc + (typeof v === 'number' && Number.isFinite(v) ? v : 0);
        }, 0),
      ),
    }));
}

// ---- Normalizing untrusted data (DB JSON, backups, AsyncStorage) ----

export function normalizeColumns(raw: unknown): LogColumnConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const builtIn: LogColumnConfig['builtIn'] = {};
  if (r.builtIn && typeof r.builtIn === 'object') {
    for (const [k, v] of Object.entries(r.builtIn as Record<string, unknown>)) {
      if (!isBuiltInField(k) || !v || typeof v !== 'object') continue;
      const o = v as Record<string, unknown>;
      const entry: { label?: string; hidden?: boolean } = {};
      if (typeof o.label === 'string' && o.label.trim()) entry.label = o.label.slice(0, MAX_LABEL);
      if (o.hidden === true && k !== 'date') entry.hidden = true;
      builtIn[k] = entry;
    }
  }
  const custom: CustomColumn[] = [];
  const ids = new Set<string>();
  if (Array.isArray(r.custom)) {
    for (const c of r.custom) {
      if (!c || typeof c !== 'object') continue;
      const o = c as Record<string, unknown>;
      if (typeof o.id !== 'string' || !o.id || isBuiltInField(o.id) || ids.has(o.id)) continue;
      ids.add(o.id);
      custom.push({
        id: o.id,
        label: typeof o.label === 'string' && o.label.trim() ? o.label.slice(0, MAX_LABEL) : 'Column',
        kind: o.kind === 'text' ? 'text' : 'number',
      });
    }
  }
  const order = Array.isArray(r.order) ? r.order.filter((k): k is string => typeof k === 'string') : undefined;
  return order ? { builtIn, custom, order } : { builtIn, custom };
}

export function normalizeExtra(raw: unknown): LogRow['extra'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const extra: NonNullable<LogRow['extra']> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) extra[k] = v;
    else if (typeof v === 'string') extra[k] = v;
    else if (v === null) extra[k] = null;
  }
  return Object.keys(extra).length > 0 ? extra : undefined;
}

/** Union of several sheets' columns for a combined export; the first config wins labels and order. */
export function mergeColumnConfigs(configs: (LogColumnConfig | undefined)[]): LogColumnConfig {
  const [first = DEFAULT_COLUMNS, ...rest] = configs.map((c) => c ?? DEFAULT_COLUMNS);
  let merged: LogColumnConfig = { ...first, builtIn: { ...first.builtIn }, custom: [...first.custom] };
  for (const c of rest) {
    for (const f of LOG_FIELDS) {
      if (merged.builtIn[f]?.hidden && !c.builtIn[f]?.hidden) merged = setColumnHidden(merged, f, false);
    }
    for (const col of c.custom) {
      if (merged.custom.some((m) => m.id === col.id)) continue;
      merged = { ...merged, custom: [...merged.custom, col], order: merged.order ? [...merged.order, col.id] : undefined };
    }
  }
  return merged;
}

export const isNumericBuiltIn = (key: string): key is NumericLogField =>
  isBuiltInField(key) && key !== 'date' && key !== 'remarks';

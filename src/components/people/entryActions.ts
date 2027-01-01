import type { IconName } from '../icons';

export interface EntryActionOption {
  key: 'edit' | 'delete' | 'request' | 'requestCancel';
  icon: IconName;
  title: string;
  body: string;
  destructive: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export interface EntryActionLabels {
  edit: string;
  editBody: string;
  delete: string;
  deleteBody: string;
}

export function buildEntryActionOptions(
  labels: EntryActionLabels,
  handlers: { onEdit: () => void; onDelete: () => void },
): EntryActionOption[] {
  return [
    { key: 'edit', icon: 'edit', title: labels.edit, body: labels.editBody, destructive: false, onPress: handlers.onEdit },
    { key: 'delete', icon: 'trash', title: labels.delete, body: labels.deleteBody, destructive: true, onPress: handlers.onDelete },
  ];
}

export function buildEditRoute(personId: string, entryId: string): string {
  return `/add-transaction?personId=${encodeURIComponent(personId)}&entryId=${encodeURIComponent(entryId)}`;
}

export interface EditEntrySource {
  amount: number;
  direction: 'gave' | 'received';
  note?: string;
  occurredAt: number;
}

export interface EditDefaults {
  direction: 'gave' | 'received';
  note: string;
  date: Date;
  amount: number;
}

export function parseEditDefaults(entry: EditEntrySource | undefined): EditDefaults | null {
  if (!entry) return null;
  return {
    direction: entry.direction === 'received' ? 'received' : 'gave',
    note: entry.note ?? '',
    date: new Date(entry.occurredAt),
    amount: entry.amount,
  };
}

export function parseEntryIdParam(value: string | string[] | undefined): string | undefined {
  const id = Array.isArray(value) ? value[0] : value;
  return id ? id : undefined;
}

const PERSON_PREFIX = 'person:';

export const DELETED_PERSON_ID = 'deleted';

export interface PayableExpense {
  amount: number;
  note?: string;
  occurredAt: Date;
}

export interface PayerLedgerFields {
  amount: number;
  direction: 'received';
  note?: string;
  occurredAt: Date;
}

export function personPayerRef(personId: string): string {
  return `${PERSON_PREFIX}${personId}`;
}

export function payerPersonId(ref: string | undefined): string | undefined {
  if (!ref?.startsWith(PERSON_PREFIX)) return undefined;
  return ref.slice(PERSON_PREFIX.length) || undefined;
}

export function payerLedgerFields(expense: PayableExpense): PayerLedgerFields {
  return {
    amount: Math.abs(expense.amount),
    direction: 'received',
    note: expense.note,
    occurredAt: expense.occurredAt,
  };
}

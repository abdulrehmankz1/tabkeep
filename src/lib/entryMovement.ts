import type { TransferItem } from './accountBalance';
import { payerPersonId, personPayerRef } from './expensePayer';

export interface EntryMovement {
  entryId: string;
  accountId: string;
  personId: string;
}

export interface MovementSides {
  fromAccountId: string;
  toAccountId: string;
}

export function movementFromTransfer(
  t: Pick<TransferItem, 'id' | 'fromAccountId' | 'toAccountId'>,
): EntryMovement | undefined {
  const payer = payerPersonId(t.fromAccountId);
  const payee = payerPersonId(t.toAccountId);
  if (payer === undefined && payee !== undefined)
    return { entryId: t.id, accountId: t.fromAccountId, personId: payee };
  if (payee === undefined && payer !== undefined)
    return { entryId: t.id, accountId: t.toAccountId, personId: payer };
  return undefined;
}

export function movementSides(
  direction: 'gave' | 'received',
  accountId: string,
  personId: string,
): MovementSides {
  const person = personPayerRef(personId);
  return direction === 'gave'
    ? { fromAccountId: accountId, toAccountId: person }
    : { fromAccountId: person, toAccountId: accountId };
}

const PREFIX = 'request-';

export function incomingEntryId(requestId: string): string {
  return `${PREFIX}${requestId}`;
}

export function isIncomingEntryId(entryId: string): boolean {
  return entryId.startsWith(PREFIX);
}

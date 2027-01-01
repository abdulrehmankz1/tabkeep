import type { MockPerson } from '../../data/mockPeople';
import { incomingEntryId } from '../../db/repositories/people';

export type PersonChoice = { kind: 'existing'; personId: string } | { kind: 'new'; name: string };

function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function selectablePeople(people: MockPerson[]): MockPerson[] {
  return people
    .filter((p) => p.deletedAt === undefined)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function findIncomingEntryHolder(
  people: MockPerson[],
  requestId: string,
): MockPerson | undefined {
  const entryId = incomingEntryId(requestId);
  return people.find((p) => p.entries.some((e) => e.id === entryId));
}

export function findMatchingPerson(
  people: MockPerson[],
  ownerName: string | null,
): MockPerson | undefined {
  const wanted = nameKey(ownerName ?? '');
  if (!wanted) return undefined;
  const exact = people.filter((p) => nameKey(p.name) === wanted);
  if (exact.length > 0) return exact.length === 1 ? exact[0] : undefined;
  const firstName = wanted.split(' ')[0];
  const close = people.filter((p) => nameKey(p.name).split(' ')[0] === firstName);
  const compatible = close.filter((p) => {
    const key = nameKey(p.name);
    return `${wanted} `.startsWith(`${key} `) || `${key} `.startsWith(`${wanted} `);
  });
  return compatible.length === 1 ? compatible[0] : undefined;
}

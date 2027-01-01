import { useT } from '../../i18n';
import { usePeopleStore } from '../../store/usePeopleStore';

export function usePayerName(personId: string | undefined): string | undefined {
  const t = useT();
  const name = usePeopleStore((s) =>
    personId ? s.people.find((p) => p.id === personId)?.name : undefined,
  );
  if (!personId) return undefined;
  return name ?? t('expenses.payer.deleted');
}

import { Model, Q } from '@nozbe/watermelondb';
import { database } from '../index';

export async function findAllPresent<M extends Model>(
  table: string,
  ids: readonly string[],
): Promise<Map<string, M>> {
  if (ids.length === 0) return new Map();
  const records = await database
    .get<M>(table)
    .query(Q.where('id', Q.oneOf([...ids])))
    .fetch();
  return new Map(records.map((r) => [r.id, r]));
}

export async function findPresent<M extends Model>(
  table: string,
  id: string,
): Promise<M | undefined> {
  return (await findAllPresent<M>(table, [id])).get(id);
}

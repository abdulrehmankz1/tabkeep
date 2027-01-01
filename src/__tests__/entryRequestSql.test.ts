declare const __dirname: string;

const { readFileSync } = require('fs');
const { join } = require('path');

const read = (file: string): string =>
  readFileSync(join(__dirname, '../../supabase', file), 'utf8').replace(/\r\n/g, '\n').trim();
const migration = read('migrations/006_entry_requests.sql');

it('gives fresh installs the same entry request SQL as the migration', () => {
  expect(read('schema.sql')).toContain(migration);
});

it('lets anonymous visitors run only the two link functions', () => {
  const grants = [...migration.matchAll(/^grant execute on function public\.(\w+)\(.*\) to (.+);$/gm)];
  expect(grants.filter(([, , roles]) => /anon|public/.test(roles)).map(([, name]) => name)).toEqual([
    'get_entry_request',
    'respond_entry_request',
  ]);
});

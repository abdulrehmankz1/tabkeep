-- TabKeep migration 005: accounts, income, goals, transfers and expense->account links.
-- Safe to run more than once. Run after 001-004 in Supabase Dashboard -> SQL Editor.
--
-- Purely additive: existing tables, pull_changes and push_changes are untouched.
-- The app syncs these tables through pull_finance_changes / push_finance_changes and
-- silently skips them until this migration exists, so it can be applied at any time.

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------
create table if not exists public.accounts (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null,
  icon text not null,
  color text not null,
  opening_balance bigint not null default 0,
  balance_start_at bigint not null,
  is_default boolean not null default false,
  archived boolean not null default false,
  sort_order bigint not null default 0,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default clock_timestamp(),
  server_updated_at timestamptz not null default clock_timestamp(),
  server_deleted_at timestamptz,
  constraint accounts_pkey primary key (user_id, id)
);

create table if not exists public.incomes (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id text not null,
  amount bigint not null,
  category text not null,
  note text,
  occurred_at bigint not null,
  source text not null,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default clock_timestamp(),
  server_updated_at timestamptz not null default clock_timestamp(),
  server_deleted_at timestamptz,
  constraint incomes_pkey primary key (user_id, id)
);

create table if not exists public.goals (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text not null,
  color text not null,
  target_amount bigint not null,
  target_date bigint,
  status text not null,
  completed_at bigint,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default clock_timestamp(),
  server_updated_at timestamptz not null default clock_timestamp(),
  server_deleted_at timestamptz,
  constraint goals_pkey primary key (user_id, id)
);

create table if not exists public.goal_entries (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id text not null,
  account_id text not null,
  kind text not null,
  amount bigint not null,
  expense_id text,
  note text,
  occurred_at bigint not null,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default clock_timestamp(),
  server_updated_at timestamptz not null default clock_timestamp(),
  server_deleted_at timestamptz,
  constraint goal_entries_pkey primary key (user_id, id)
);

create table if not exists public.transfers (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  from_account_id text not null,
  to_account_id text not null,
  amount bigint not null,
  note text,
  occurred_at bigint not null,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default clock_timestamp(),
  server_updated_at timestamptz not null default clock_timestamp(),
  server_deleted_at timestamptz,
  constraint transfers_pkey primary key (user_id, id)
);

create table if not exists public.expense_accounts (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  expense_id text not null,
  account_id text not null,
  created_at bigint not null,
  inserted_at timestamptz not null default clock_timestamp(),
  server_updated_at timestamptz not null default clock_timestamp(),
  server_deleted_at timestamptz,
  constraint expense_accounts_pkey primary key (user_id, id)
);

-- ------------------------------------------------------------
-- 2. Data validation constraints
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'accounts_kind_check') then
    alter table public.accounts add constraint accounts_kind_check
      check (kind in ('cash', 'bank', 'wallet', 'savings', 'other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'incomes_amount_check') then
    alter table public.incomes add constraint incomes_amount_check check (amount > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goals_target_check') then
    alter table public.goals add constraint goals_target_check check (target_amount > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goals_status_check') then
    alter table public.goals add constraint goals_status_check
      check (status in ('active', 'completed', 'archived'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goal_entries_kind_check') then
    alter table public.goal_entries add constraint goal_entries_kind_check
      check (kind in ('deposit', 'withdraw', 'purchase'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goal_entries_amount_check') then
    alter table public.goal_entries add constraint goal_entries_amount_check check (amount > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transfers_amount_check') then
    alter table public.transfers add constraint transfers_amount_check check (amount > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transfers_accounts_check') then
    alter table public.transfers add constraint transfers_accounts_check
      check (from_account_id <> to_account_id);
  end if;
end $$;

-- ------------------------------------------------------------
-- 3. Indexes matching the pull queries
-- ------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'] loop
    execute format('create index if not exists %I on public.%I(user_id, server_updated_at)',
      t || '_user_updated_idx', t);
    execute format('create index if not exists %I on public.%I(user_id, server_deleted_at) where server_deleted_at is not null',
      t || '_user_deleted_idx', t);
  end loop;
end $$;
create index if not exists incomes_user_account_idx        on public.incomes(user_id, account_id);
create index if not exists goal_entries_user_goal_idx      on public.goal_entries(user_id, goal_id);
create index if not exists expense_accounts_user_exp_idx   on public.expense_accounts(user_id, expense_id);

-- ------------------------------------------------------------
-- 4. Trigger: reuse sync_touch_row from 001
-- ------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.sync_touch_row()',
      t || '_touch', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 5. RLS and table privileges. Clients use the RPCs only.
-- ------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'Users read own ' || t, t);
    execute format('create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)',
      'Users read own ' || t, t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 6. Validation helper (internal)
-- ------------------------------------------------------------
create or replace function public.sync_bool(rec jsonb, key text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v jsonb := rec -> key;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    return false;
  end if;
  if jsonb_typeof(v) <> 'boolean' then
    raise exception 'sync: field % must be a boolean', key using errcode = '22023';
  end if;
  return (v #>> '{}')::boolean;
end;
$$;

revoke all on function public.sync_bool(jsonb, text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- 7. pull_finance_changes (same cursor rules as pull_changes)
-- ------------------------------------------------------------
create or replace function public.pull_finance_changes(last_pulled_at bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  is_first boolean := coalesce(last_pulled_at, 0) <= 0;
  cutoff timestamptz := to_timestamp(greatest(coalesce(last_pulled_at, 0) - 5000, 0) / 1000.0);
  changes jsonb := '{}'::jsonb;
  t text;
  created jsonb;
  updated jsonb;
  deleted jsonb;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  foreach t in array array['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'] loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(r) - %L - %L - %L - %L), %L::jsonb) from public.%I r
        where r.user_id = $1 and r.server_deleted_at is null and ($2 or r.inserted_at > $3)',
      'user_id', 'inserted_at', 'server_updated_at', 'server_deleted_at', '[]', t)
      into created using uid, is_first, cutoff;
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(r) - %L - %L - %L - %L), %L::jsonb) from public.%I r
        where r.user_id = $1 and r.server_deleted_at is null and not $2
          and r.inserted_at <= $3 and r.server_updated_at > $3',
      'user_id', 'inserted_at', 'server_updated_at', 'server_deleted_at', '[]', t)
      into updated using uid, is_first, cutoff;
    execute format(
      'select coalesce(jsonb_agg(r.id), %L::jsonb) from public.%I r
        where r.user_id = $1 and not $2 and r.server_deleted_at > $3',
      '[]', t)
      into deleted using uid, is_first, cutoff;
    changes := changes || jsonb_build_object(t, jsonb_build_object('created', created, 'updated', updated, 'deleted', deleted));
  end loop;

  return jsonb_build_object('changes', changes, 'timestamp', floor(extract(epoch from now()) * 1000)::bigint);
end;
$$;

-- ------------------------------------------------------------
-- 8. push_finance_changes (one transaction: all rows apply or none do)
-- ------------------------------------------------------------
create or replace function public.push_finance_changes(changes jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rec jsonb;
  del_ids text[];
  t text;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if changes is null or jsonb_typeof(changes) <> 'object' then
    return;
  end if;

  -- accounts
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'accounts' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'accounts' -> 'updated', '[]'::jsonb))
  loop
    insert into public.accounts (id, user_id, name, kind, icon, color, opening_balance, balance_start_at,
                                 is_default, archived, sort_order, created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'name', true),
      public.sync_text(rec, 'kind', true), public.sync_text(rec, 'icon', true),
      public.sync_text(rec, 'color', true), public.sync_bigint(rec, 'opening_balance', true),
      public.sync_bigint(rec, 'balance_start_at', true), public.sync_bool(rec, 'is_default'),
      public.sync_bool(rec, 'archived'), coalesce(public.sync_bigint(rec, 'sort_order', false), 0),
      public.sync_bigint(rec, 'created_at', true), public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      name = excluded.name, kind = excluded.kind, icon = excluded.icon, color = excluded.color,
      opening_balance = excluded.opening_balance, balance_start_at = excluded.balance_start_at,
      is_default = excluded.is_default, archived = excluded.archived, sort_order = excluded.sort_order,
      deleted_at = excluded.deleted_at, server_deleted_at = null;
  end loop;

  -- incomes
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'incomes' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'incomes' -> 'updated', '[]'::jsonb))
  loop
    insert into public.incomes (id, user_id, account_id, amount, category, note, occurred_at, source,
                                created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'account_id', true),
      public.sync_bigint(rec, 'amount', true), public.sync_text(rec, 'category', true),
      public.sync_text(rec, 'note', false), public.sync_bigint(rec, 'occurred_at', true),
      public.sync_text(rec, 'source', true), public.sync_bigint(rec, 'created_at', true),
      public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      account_id = excluded.account_id, amount = excluded.amount, category = excluded.category,
      note = excluded.note, occurred_at = excluded.occurred_at, source = excluded.source,
      deleted_at = excluded.deleted_at, server_deleted_at = null;
  end loop;

  -- goals
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'goals' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'goals' -> 'updated', '[]'::jsonb))
  loop
    insert into public.goals (id, user_id, name, icon, color, target_amount, target_date, status,
                              completed_at, created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'name', true),
      public.sync_text(rec, 'icon', true), public.sync_text(rec, 'color', true),
      public.sync_bigint(rec, 'target_amount', true), public.sync_bigint(rec, 'target_date', false),
      public.sync_text(rec, 'status', true), public.sync_bigint(rec, 'completed_at', false),
      public.sync_bigint(rec, 'created_at', true), public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      name = excluded.name, icon = excluded.icon, color = excluded.color,
      target_amount = excluded.target_amount, target_date = excluded.target_date,
      status = excluded.status, completed_at = excluded.completed_at,
      deleted_at = excluded.deleted_at, server_deleted_at = null;
  end loop;

  -- goal_entries
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'goal_entries' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'goal_entries' -> 'updated', '[]'::jsonb))
  loop
    insert into public.goal_entries (id, user_id, goal_id, account_id, kind, amount, expense_id, note,
                                     occurred_at, created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'goal_id', true),
      public.sync_text(rec, 'account_id', true), public.sync_text(rec, 'kind', true),
      public.sync_bigint(rec, 'amount', true), public.sync_text(rec, 'expense_id', false),
      public.sync_text(rec, 'note', false), public.sync_bigint(rec, 'occurred_at', true),
      public.sync_bigint(rec, 'created_at', true), public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      goal_id = excluded.goal_id, account_id = excluded.account_id, kind = excluded.kind,
      amount = excluded.amount, expense_id = excluded.expense_id, note = excluded.note,
      occurred_at = excluded.occurred_at, deleted_at = excluded.deleted_at, server_deleted_at = null;
  end loop;

  -- transfers
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'transfers' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'transfers' -> 'updated', '[]'::jsonb))
  loop
    insert into public.transfers (id, user_id, from_account_id, to_account_id, amount, note,
                                  occurred_at, created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'from_account_id', true),
      public.sync_text(rec, 'to_account_id', true), public.sync_bigint(rec, 'amount', true),
      public.sync_text(rec, 'note', false), public.sync_bigint(rec, 'occurred_at', true),
      public.sync_bigint(rec, 'created_at', true), public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      from_account_id = excluded.from_account_id, to_account_id = excluded.to_account_id,
      amount = excluded.amount, note = excluded.note, occurred_at = excluded.occurred_at,
      deleted_at = excluded.deleted_at, server_deleted_at = null;
  end loop;

  -- expense_accounts (hard-deleted locally, so deletion arrives only via the deleted list)
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'expense_accounts' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'expense_accounts' -> 'updated', '[]'::jsonb))
  loop
    insert into public.expense_accounts (id, user_id, expense_id, account_id, created_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'expense_id', true),
      public.sync_text(rec, 'account_id', true), public.sync_bigint(rec, 'created_at', true)
    )
    on conflict (user_id, id) do update set
      expense_id = excluded.expense_id, account_id = excluded.account_id, server_deleted_at = null;
  end loop;

  foreach t in array array['accounts', 'incomes', 'goals', 'goal_entries', 'transfers', 'expense_accounts'] loop
    select coalesce(array_agg(x), '{}') into del_ids
    from jsonb_array_elements_text(coalesce(changes -> t -> 'deleted', '[]'::jsonb)) x;
    execute format(
      'update public.%I set server_deleted_at = clock_timestamp()
        where user_id = $1 and id = any($2) and server_deleted_at is null', t)
      using uid, del_ids;
  end loop;
  -- a permanently deleted goal takes its entries with it
  select coalesce(array_agg(x), '{}') into del_ids
  from jsonb_array_elements_text(coalesce(changes -> 'goals' -> 'deleted', '[]'::jsonb)) x;
  update public.goal_entries set server_deleted_at = clock_timestamp()
  where user_id = uid and goal_id = any(del_ids) and server_deleted_at is null;
end;
$$;

-- ------------------------------------------------------------
-- 9. Function grants: signed-in users only, never anon/public
-- ------------------------------------------------------------
revoke all on function public.pull_finance_changes(bigint) from public, anon;
revoke all on function public.push_finance_changes(jsonb) from public, anon;
grant execute on function public.pull_finance_changes(bigint) to authenticated;
grant execute on function public.push_finance_changes(jsonb) to authenticated;

notify pgrst, 'reload schema';

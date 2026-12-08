-- TabKeep migration 001: sync hardening. Safe to run more than once.
-- Run in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.

-- ------------------------------------------------------------
-- 1. Timestamps: use real clock time, not transaction start time
-- ------------------------------------------------------------
alter table public.expenses     alter column inserted_at set default clock_timestamp();
alter table public.expenses     alter column server_updated_at set default clock_timestamp();
alter table public.people       alter column inserted_at set default clock_timestamp();
alter table public.people       alter column server_updated_at set default clock_timestamp();
alter table public.transactions alter column inserted_at set default clock_timestamp();
alter table public.transactions alter column server_updated_at set default clock_timestamp();

-- ------------------------------------------------------------
-- 2. Primary key (user_id, id): another user can never squat/collide on an id
-- ------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['expenses', 'people', 'transactions'] loop
    if not exists (
      select 1 from information_schema.key_column_usage
      where table_schema = 'public' and table_name = t
        and constraint_name = t || '_pkey' and column_name = 'user_id'
    ) then
      execute format('alter table public.%I drop constraint %I', t, t || '_pkey');
      execute format('alter table public.%I add constraint %I primary key (user_id, id)', t, t || '_pkey');
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------
-- 3. Data validation constraints (NOT VALID: enforced for new/changed rows only)
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_direction_check') then
    alter table public.transactions add constraint transactions_direction_check
      check (direction in ('gave', 'received')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transactions_amount_check') then
    alter table public.transactions add constraint transactions_amount_check
      check (amount >= 0) not valid;
  end if;
end $$;

-- ------------------------------------------------------------
-- 4. Indexes matching the pull queries
-- ------------------------------------------------------------
create index if not exists expenses_user_updated_idx     on public.expenses(user_id, server_updated_at);
create index if not exists people_user_updated_idx       on public.people(user_id, server_updated_at);
create index if not exists transactions_user_updated_idx on public.transactions(user_id, server_updated_at);
create index if not exists expenses_user_deleted_idx     on public.expenses(user_id, server_deleted_at) where server_deleted_at is not null;
create index if not exists people_user_deleted_idx       on public.people(user_id, server_deleted_at) where server_deleted_at is not null;
create index if not exists transactions_user_deleted_idx on public.transactions(user_id, server_deleted_at) where server_deleted_at is not null;
create index if not exists transactions_user_person_idx  on public.transactions(user_id, person_id);

-- ------------------------------------------------------------
-- 5. Trigger: server_updated_at always moves forward, ownership/insert time immutable
-- ------------------------------------------------------------
create or replace function public.sync_touch_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.user_id := old.user_id;
  new.inserted_at := old.inserted_at;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists expenses_touch on public.expenses;
create trigger expenses_touch before update on public.expenses
  for each row execute function public.sync_touch_row();
drop trigger if exists people_touch on public.people;
create trigger people_touch before update on public.people
  for each row execute function public.sync_touch_row();
drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch before update on public.transactions
  for each row execute function public.sync_touch_row();

-- ------------------------------------------------------------
-- 6. RLS (re-creatable) and table privileges. Clients use the RPCs only.
-- ------------------------------------------------------------
alter table public.expenses enable row level security;
alter table public.people enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "Users manage own expenses" on public.expenses;
drop policy if exists "Users read own expenses" on public.expenses;
create policy "Users read own expenses" on public.expenses
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users manage own people" on public.people;
drop policy if exists "Users read own people" on public.people;
create policy "Users read own people" on public.people
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users manage own transactions" on public.transactions;
drop policy if exists "Users read own transactions" on public.transactions;
create policy "Users read own transactions" on public.transactions
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.expenses, public.people, public.transactions from anon, public;
revoke insert, update, delete, truncate on public.expenses, public.people, public.transactions from authenticated;
grant select on public.expenses, public.people, public.transactions to authenticated;

-- ------------------------------------------------------------
-- 7. Validation helpers (internal; not callable through the API)
-- ------------------------------------------------------------
create or replace function public.sync_bigint(rec jsonb, key text, required boolean)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  v jsonb := rec -> key;
  n numeric;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if required then
      raise exception 'sync: field % is required', key using errcode = '22023';
    end if;
    return null;
  end if;
  if jsonb_typeof(v) <> 'number' then
    raise exception 'sync: field % must be a number', key using errcode = '22023';
  end if;
  n := (v #>> '{}')::numeric;
  if n <> trunc(n) then
    raise exception 'sync: field % must be an integer', key using errcode = '22023';
  end if;
  return n::bigint;
end;
$$;

create or replace function public.sync_text(rec jsonb, key text, required boolean)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := rec ->> key;
begin
  if v is null or (required and length(v) = 0) then
    if required then
      raise exception 'sync: field % is required', key using errcode = '22023';
    end if;
    return null;
  end if;
  return v;
end;
$$;

revoke all on function public.sync_bigint(jsonb, text, boolean) from public, anon, authenticated;
revoke all on function public.sync_text(jsonb, text, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------
-- 8. pull_changes
-- Cursor = server clock (ms). Rows are matched against (cursor - 5s) so a
-- write that committed after an earlier pull's snapshot is never skipped; the
-- re-sent rows are harmless (WatermelonDB treats created-on-existing as update).
-- ------------------------------------------------------------
create or replace function public.pull_changes(last_pulled_at bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  is_first boolean := coalesce(last_pulled_at, 0) <= 0;
  cutoff timestamptz := to_timestamp(greatest(coalesce(last_pulled_at, 0) - 5000, 0) / 1000.0);
  result jsonb;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select jsonb_build_object(
    'changes', jsonb_build_object(
      'expenses', jsonb_build_object(
        'created', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'amount', amount, 'category', category, 'note', note,
            'occurred_at', occurred_at, 'source', source, 'receipt_image', receipt_image,
            'created_at', created_at, 'deleted_at', deleted_at))
          from public.expenses
          where user_id = uid and server_deleted_at is null
            and (is_first or inserted_at > cutoff)
        ), '[]'::jsonb),
        'updated', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'amount', amount, 'category', category, 'note', note,
            'occurred_at', occurred_at, 'source', source, 'receipt_image', receipt_image,
            'created_at', created_at, 'deleted_at', deleted_at))
          from public.expenses
          where user_id = uid and server_deleted_at is null and not is_first
            and inserted_at <= cutoff and server_updated_at > cutoff
        ), '[]'::jsonb),
        'deleted', coalesce((
          select jsonb_agg(id) from public.expenses
          where user_id = uid and not is_first and server_deleted_at > cutoff
        ), '[]'::jsonb)
      ),
      'people', jsonb_build_object(
        'created', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'name', name, 'phone', phone,
            'created_at', created_at, 'deleted_at', deleted_at))
          from public.people
          where user_id = uid and server_deleted_at is null
            and (is_first or inserted_at > cutoff)
        ), '[]'::jsonb),
        'updated', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'name', name, 'phone', phone,
            'created_at', created_at, 'deleted_at', deleted_at))
          from public.people
          where user_id = uid and server_deleted_at is null and not is_first
            and inserted_at <= cutoff and server_updated_at > cutoff
        ), '[]'::jsonb),
        'deleted', coalesce((
          select jsonb_agg(id) from public.people
          where user_id = uid and not is_first and server_deleted_at > cutoff
        ), '[]'::jsonb)
      ),
      'transactions', jsonb_build_object(
        'created', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'person_id', person_id, 'amount', amount, 'direction', direction,
            'note', note, 'occurred_at', occurred_at, 'created_at', created_at))
          from public.transactions
          where user_id = uid and server_deleted_at is null
            and (is_first or inserted_at > cutoff)
        ), '[]'::jsonb),
        'updated', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', id, 'person_id', person_id, 'amount', amount, 'direction', direction,
            'note', note, 'occurred_at', occurred_at, 'created_at', created_at))
          from public.transactions
          where user_id = uid and server_deleted_at is null and not is_first
            and inserted_at <= cutoff and server_updated_at > cutoff
        ), '[]'::jsonb),
        'deleted', coalesce((
          select jsonb_agg(id) from public.transactions
          where user_id = uid and not is_first and server_deleted_at > cutoff
        ), '[]'::jsonb)
      )
    ),
    'timestamp', floor(extract(epoch from now()) * 1000)::bigint
  ) into result;

  return result;
end;
$$;

-- ------------------------------------------------------------
-- 9. push_changes (one transaction: all rows apply or none do)
-- ------------------------------------------------------------
create or replace function public.push_changes(changes jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rec jsonb;
  del_ids text[];
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if changes is null or jsonb_typeof(changes) <> 'object' then
    return;
  end if;

  -- expenses
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'expenses' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'expenses' -> 'updated', '[]'::jsonb))
  loop
    insert into public.expenses (id, user_id, amount, category, note, occurred_at, source,
                                 receipt_image, created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid,
      public.sync_bigint(rec, 'amount', true), public.sync_text(rec, 'category', true),
      public.sync_text(rec, 'note', false), public.sync_bigint(rec, 'occurred_at', true),
      public.sync_text(rec, 'source', true), public.sync_text(rec, 'receipt_image', false),
      public.sync_bigint(rec, 'created_at', true), public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      amount = excluded.amount, category = excluded.category, note = excluded.note,
      occurred_at = excluded.occurred_at, source = excluded.source,
      receipt_image = excluded.receipt_image, deleted_at = excluded.deleted_at,
      server_deleted_at = null;
  end loop;

  select coalesce(array_agg(x), '{}') into del_ids
  from jsonb_array_elements_text(coalesce(changes -> 'expenses' -> 'deleted', '[]'::jsonb)) x;
  update public.expenses set server_deleted_at = clock_timestamp()
  where user_id = uid and id = any(del_ids) and server_deleted_at is null;

  -- people
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'people' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'people' -> 'updated', '[]'::jsonb))
  loop
    insert into public.people (id, user_id, name, phone, created_at, deleted_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'name', true),
      public.sync_text(rec, 'phone', false), public.sync_bigint(rec, 'created_at', true),
      public.sync_bigint(rec, 'deleted_at', false)
    )
    on conflict (user_id, id) do update set
      name = excluded.name, phone = excluded.phone, deleted_at = excluded.deleted_at,
      server_deleted_at = null;
  end loop;

  select coalesce(array_agg(x), '{}') into del_ids
  from jsonb_array_elements_text(coalesce(changes -> 'people' -> 'deleted', '[]'::jsonb)) x;
  update public.people set server_deleted_at = clock_timestamp()
  where user_id = uid and id = any(del_ids) and server_deleted_at is null;
  -- a permanently deleted person takes their transactions with them
  update public.transactions set server_deleted_at = clock_timestamp()
  where user_id = uid and person_id = any(del_ids) and server_deleted_at is null;

  -- transactions (hard-deleted locally, so deletion arrives only via the deleted list)
  for rec in
    select value from jsonb_array_elements(
      coalesce(changes -> 'transactions' -> 'created', '[]'::jsonb) ||
      coalesce(changes -> 'transactions' -> 'updated', '[]'::jsonb))
  loop
    if public.sync_text(rec, 'direction', true) not in ('gave', 'received') then
      raise exception 'sync: direction must be gave or received' using errcode = '22023';
    end if;
    insert into public.transactions (id, user_id, person_id, amount, direction, note,
                                     occurred_at, created_at)
    values (
      public.sync_text(rec, 'id', true), uid, public.sync_text(rec, 'person_id', true),
      public.sync_bigint(rec, 'amount', true), public.sync_text(rec, 'direction', true),
      public.sync_text(rec, 'note', false), public.sync_bigint(rec, 'occurred_at', true),
      public.sync_bigint(rec, 'created_at', true)
    )
    on conflict (user_id, id) do update set
      person_id = excluded.person_id, amount = excluded.amount, direction = excluded.direction,
      note = excluded.note, occurred_at = excluded.occurred_at,
      server_deleted_at = null;
  end loop;

  select coalesce(array_agg(x), '{}') into del_ids
  from jsonb_array_elements_text(coalesce(changes -> 'transactions' -> 'deleted', '[]'::jsonb)) x;
  update public.transactions set server_deleted_at = clock_timestamp()
  where user_id = uid and id = any(del_ids) and server_deleted_at is null;
end;
$$;

-- ------------------------------------------------------------
-- 10. Function grants: signed-in users only, never anon/public
-- ------------------------------------------------------------
revoke all on function public.pull_changes(bigint) from public, anon;
revoke all on function public.push_changes(jsonb) from public, anon;
grant execute on function public.pull_changes(bigint) to authenticated;
grant execute on function public.push_changes(jsonb) to authenticated;

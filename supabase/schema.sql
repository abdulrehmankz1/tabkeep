-- TabKeep: Supabase schema, RLS, and WatermelonDB sync RPCs (reference / fresh install).
-- Part 1 below is the original table layout. Part 2 is migrations/001_sync_fixes.sql verbatim,
-- which finalizes keys, constraints, triggers, RLS, grants and the pull/push functions.
-- log_sheets is intentionally NOT synced (local-only table; covered by the file backup feature).

create table if not exists public.expenses (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null,
  category text not null,
  note text,
  occurred_at bigint not null,
  source text not null,
  receipt_image text,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  server_deleted_at timestamptz,
  constraint expenses_pkey primary key (id)
);
create index if not exists expenses_user_id_idx on public.expenses(user_id);

create table if not exists public.people (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  created_at bigint not null,
  deleted_at bigint,
  inserted_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  server_deleted_at timestamptz,
  constraint people_pkey primary key (id)
);
create index if not exists people_user_id_idx on public.people(user_id);

create table if not exists public.transactions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  person_id text not null,
  amount bigint not null,
  direction text not null,
  note text,
  occurred_at bigint not null,
  created_at bigint not null,
  inserted_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  server_deleted_at timestamptz,
  constraint transactions_pkey primary key (id)
);
create index if not exists transactions_user_id_idx on public.transactions(user_id);
create index if not exists transactions_person_id_idx on public.transactions(person_id);

-- ===== Part 2: migrations/001_sync_fixes.sql =====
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

-- ===== Part 3: migrations/002_share_links.sql =====
-- TabKeep migration 002: read-only share links for a person's ledger. Safe to run more than once.
-- Run in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.

-- ------------------------------------------------------------
-- 1. Extension (Supabase keeps pgcrypto in the "extensions" schema)
-- ------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- 2. Table
-- ------------------------------------------------------------
create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  person_id text not null,
  token text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  viewing_until timestamptz,
  view_count int not null default 0,
  constraint share_links_token_format check (token ~ '^[0-9a-f]{48}$')
);

create unique index if not exists share_links_one_active_idx
  on public.share_links (user_id, person_id) where revoked_at is null;

-- ------------------------------------------------------------
-- 3. RLS + privileges: owners may only read their own rows; all writes go through RPCs
-- ------------------------------------------------------------
alter table public.share_links enable row level security;

drop policy if exists "Users read own share links" on public.share_links;
create policy "Users read own share links" on public.share_links
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.share_links from anon, public, authenticated;
grant select on public.share_links to authenticated;

-- ------------------------------------------------------------
-- 4. create_share_link: returns the existing active token or mints a new one
-- ------------------------------------------------------------
create or replace function public.create_share_link(p_person_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  existing text;
  new_token text;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_person_id is null or length(p_person_id) = 0 or length(p_person_id) > 200 then
    raise exception 'share: invalid person' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.people p
    where p.user_id = uid and p.id = p_person_id
      and p.deleted_at is null and p.server_deleted_at is null
  ) then
    raise exception 'share: person not found' using errcode = 'P0002';
  end if;

  select s.token into existing from public.share_links s
  where s.user_id = uid and s.person_id = p_person_id and s.revoked_at is null;
  if existing is not null then
    return jsonb_build_object('token', existing);
  end if;

  new_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.share_links (user_id, person_id, token)
  values (uid, p_person_id, new_token)
  on conflict (user_id, person_id) where revoked_at is null do nothing;

  select s.token into existing from public.share_links s
  where s.user_id = uid and s.person_id = p_person_id and s.revoked_at is null;
  return jsonb_build_object('token', existing);
end;
$$;

-- ------------------------------------------------------------
-- 5. revoke_share_link
-- ------------------------------------------------------------
create or replace function public.revoke_share_link(p_person_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_person_id is null or length(p_person_id) = 0 or length(p_person_id) > 200 then
    raise exception 'share: invalid person' using errcode = '22023';
  end if;
  update public.share_links
  set revoked_at = now(), viewing_until = null
  where user_id = uid and person_id = p_person_id and revoked_at is null;
end;
$$;

-- ------------------------------------------------------------
-- 6. list_my_shares
-- ------------------------------------------------------------
create or replace function public.list_my_shares()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'person_id', s.person_id,
      'token', s.token,
      'created_at', floor(extract(epoch from s.created_at) * 1000)::bigint,
      'last_viewed_at', case when s.last_viewed_at is null then null
        else floor(extract(epoch from s.last_viewed_at) * 1000)::bigint end,
      'viewing_until', case when s.viewing_until is null then null
        else floor(extract(epoch from s.viewing_until) * 1000)::bigint end,
      'viewing', coalesce(s.viewing_until > now(), false),
      'view_count', s.view_count,
      'active', true
    ) order by s.created_at)
    from public.share_links s
    where s.user_id = uid and s.revoked_at is null
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- 7. get_shared_ledger: public, token-gated, returns only the one person's ledger
-- A view is counted when the previous viewing window has lapsed and the last
-- view was 60+ seconds ago; every call on a live link extends the viewing window.
-- ------------------------------------------------------------
create or replace function public.get_shared_ledger(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  link record;
  person record;
  owner_name text;
  bal bigint;
  upd timestamptz;
  ents jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select s.id, s.user_id, s.person_id, s.revoked_at into link
  from public.share_links s where s.token = p_token;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if link.revoked_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'revoked');
  end if;

  select p.name, p.server_updated_at into person
  from public.people p
  where p.user_id = link.user_id and p.id = link.person_id
    and p.deleted_at is null and p.server_deleted_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'removed');
  end if;

  update public.share_links s
  set view_count = s.view_count + case
        when (s.viewing_until is null or s.viewing_until <= now())
         and (s.last_viewed_at is null or s.last_viewed_at <= now() - interval '60 seconds')
        then 1 else 0 end,
      last_viewed_at = now(),
      viewing_until = now() + interval '40 seconds'
  where s.id = link.id;

  select nullif(btrim(u.raw_user_meta_data ->> 'full_name'), '') into owner_name
  from auth.users u where u.id = link.user_id;

  select coalesce(sum(case t.direction when 'gave' then t.amount else -t.amount end), 0)::bigint
  into bal
  from public.transactions t
  where t.user_id = link.user_id and t.person_id = link.person_id
    and t.server_deleted_at is null;

  select greatest(person.server_updated_at, max(t.server_updated_at)) into upd
  from public.transactions t
  where t.user_id = link.user_id and t.person_id = link.person_id;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'amount', e.amount, 'direction', e.direction, 'note', e.note,
      'occurred_at', e.occurred_at, 'created_at', e.created_at
    ) order by e.occurred_at, e.created_at, e.id), '[]'::jsonb)
  into ents
  from (
    select t.id, t.amount, t.direction, t.note, t.occurred_at, t.created_at
    from public.transactions t
    where t.user_id = link.user_id and t.person_id = link.person_id
      and t.server_deleted_at is null
    order by t.occurred_at desc, t.created_at desc, t.id desc
    limit 2000
  ) e;

  return jsonb_build_object(
    'ok', true,
    'owner_name', owner_name,
    'person_name', person.name,
    'balance', bal,
    'updated_at', floor(extract(epoch from upd) * 1000)::bigint,
    'entries', ents
  );
end;
$$;

-- ------------------------------------------------------------
-- 8. Function grants: explicit; anon only on get_shared_ledger
-- ------------------------------------------------------------
revoke all on function public.create_share_link(text) from public, anon, authenticated;
revoke all on function public.revoke_share_link(text) from public, anon, authenticated;
revoke all on function public.list_my_shares() from public, anon, authenticated;
revoke all on function public.get_shared_ledger(text) from public, anon, authenticated;
grant execute on function public.create_share_link(text) to authenticated;
grant execute on function public.revoke_share_link(text) to authenticated;
grant execute on function public.list_my_shares() to authenticated;
grant execute on function public.get_shared_ledger(text) to anon, authenticated;

-- ===== Part 4: migrations/006_entry_requests.sql =====
-- TabKeep migration 006: accept / reject requests for a single ledger entry. Safe to run more than once.
-- Run after 002 in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Purely additive: no existing table, function or row is changed.

-- ------------------------------------------------------------
-- 1. Extension (Supabase keeps pgcrypto in the "extensions" schema)
-- ------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- 2. Table: each row is a snapshot of the entry at the moment it was sent
-- ------------------------------------------------------------
create table if not exists public.entry_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_id text not null,
  token text not null unique,
  amount bigint not null,
  direction text not null,
  note text,
  occurred_at bigint not null,
  status text not null default 'pending',
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default clock_timestamp() + interval '30 days',
  responded_at timestamptz,
  constraint entry_requests_token_format check (token ~ '^[0-9a-f]{48}$'),
  constraint entry_requests_amount_check check (amount between 1 and 9007199254740991),
  constraint entry_requests_direction_check check (direction in ('gave', 'received')),
  constraint entry_requests_note_check check (note is null or length(note) <= 500),
  constraint entry_requests_status_check check (status in ('pending', 'accepted', 'rejected', 'cancelled'))
);

create unique index if not exists entry_requests_one_pending_idx
  on public.entry_requests (user_id, entry_id) where status = 'pending';
create index if not exists entry_requests_user_entry_idx
  on public.entry_requests (user_id, entry_id, created_at desc);
create index if not exists entry_requests_user_created_idx
  on public.entry_requests (user_id, created_at);

-- ------------------------------------------------------------
-- 3. RLS + privileges: owners may only read their own rows; all writes go through RPCs
-- ------------------------------------------------------------
alter table public.entry_requests enable row level security;

drop policy if exists "Users read own entry requests" on public.entry_requests;
create policy "Users read own entry requests" on public.entry_requests
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.entry_requests from anon, public, authenticated;
grant select on public.entry_requests to authenticated;

-- ------------------------------------------------------------
-- 4. Internal helpers (not callable through the API)
-- ------------------------------------------------------------
create or replace function public.entry_request_entry_is_live(p_user_id uuid, p_entry_id text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.transactions t
    join public.people p on p.user_id = t.user_id and p.id = t.person_id
    where t.user_id = p_user_id and t.id = p_entry_id
      and t.server_deleted_at is null
      and p.deleted_at is null and p.server_deleted_at is null
  );
$$;

create or replace function public.entry_request_status(r public.entry_requests)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when r.status <> 'pending' then r.status
    when not public.entry_request_entry_is_live(r.user_id, r.entry_id) then 'cancelled'
    when r.expires_at <= now() then 'expired'
    else 'pending'
  end;
$$;

create or replace function public.entry_request_note(p_note text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(btrim(p_note, E' \t\r\n'), 500), '');
$$;

-- Token of the newest accepted request, only while the entry still has the figures it was accepted with
create or replace function public.entry_request_accepted_token(p_user_id uuid, p_entry_id text)
returns text
language sql
stable
set search_path = ''
as $$
  select a.token
  from (
    select r.*
    from public.entry_requests r
    where r.user_id = p_user_id and r.entry_id = p_entry_id and r.status = 'accepted'
    order by r.created_at desc
    limit 1
  ) a
  join public.transactions t on t.user_id = a.user_id and t.id = a.entry_id
  where a.amount = t.amount and a.direction = t.direction and a.occurred_at = t.occurred_at
    and a.note is not distinct from public.entry_request_note(t.note);
$$;

-- ------------------------------------------------------------
-- 5. create_entry_request: figures come from the server's own row, never from the client.
-- Replaces an earlier pending request. If the newest accepted request has these exact figures,
-- it is returned so the recipient can never add them twice, even when a later correction
-- was rejected, expired or cancelled.
-- Entries that were themselves added from a request (id "request-...") are refused:
-- the other side already holds them.
-- Limits: 30 requests an hour and 100 a day for each user.
-- ------------------------------------------------------------
create or replace function public.create_entry_request(p_entry_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  entry record;
  accepted_token text;
  new_token text;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_entry_id is null or length(p_entry_id) = 0 or length(p_entry_id) > 200
     or p_entry_id like 'request-%' then
    raise exception 'entry_request: invalid entry' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('entry_request:' || uid::text, 0));

  select t.amount, t.direction, t.note, t.occurred_at into entry
  from public.transactions t
  where t.user_id = uid and t.id = p_entry_id
    and public.entry_request_entry_is_live(uid, p_entry_id);
  if not found then
    raise exception 'entry_request: entry not found' using errcode = 'P0002';
  end if;

  if (select count(*) from public.entry_requests r
      where r.user_id = uid and r.created_at > now() - interval '1 hour') >= 30
  or (select count(*) from public.entry_requests r
      where r.user_id = uid and r.created_at > now() - interval '1 day') >= 100 then
    raise exception 'entry_request: too many requests, try again later' using errcode = 'P0001';
  end if;

  update public.entry_requests
  set status = 'cancelled'
  where user_id = uid and entry_id = p_entry_id and status = 'pending';

  accepted_token := public.entry_request_accepted_token(uid, p_entry_id);
  if accepted_token is not null then
    return jsonb_build_object('token', accepted_token);
  end if;

  new_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.entry_requests (user_id, entry_id, token, amount, direction, note, occurred_at)
  values (uid, p_entry_id, new_token, entry.amount, entry.direction,
    public.entry_request_note(entry.note), entry.occurred_at);
  return jsonb_build_object('token', new_token);
end;
$$;

-- ------------------------------------------------------------
-- 6. cancel_entry_request
-- ------------------------------------------------------------
create or replace function public.cancel_entry_request(p_entry_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_entry_id is null or length(p_entry_id) = 0 or length(p_entry_id) > 200 then
    raise exception 'entry_request: invalid entry' using errcode = '22023';
  end if;
  update public.entry_requests
  set status = 'cancelled'
  where user_id = uid and entry_id = p_entry_id and status = 'pending';
end;
$$;

-- ------------------------------------------------------------
-- 7. list_my_entry_requests: one row for each entry that still exists. In order of preference:
-- the request waiting for an answer, the newest accepted one if the entry still has its figures,
-- the newest one that was not cancelled, the newest cancelled one.
-- ------------------------------------------------------------
create or replace function public.list_my_entry_requests()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'entry_id', q.entry_id,
      'token', q.token,
      'status', q.effective_status,
      'amount', q.amount,
      'direction', q.direction,
      'note', q.note,
      'occurred_at', q.occurred_at,
      'created_at', floor(extract(epoch from q.created_at) * 1000)::bigint,
      'responded_at', case when q.responded_at is null then null
        else floor(extract(epoch from q.responded_at) * 1000)::bigint end
    ) order by q.created_at desc)
    from (
      select l.* from (
        select distinct on (r.entry_id)
          r.entry_id, r.token, r.amount, r.direction, r.note, r.occurred_at,
          r.created_at, r.responded_at, public.entry_request_status(r) as effective_status
        from public.entry_requests r
        where r.user_id = uid and public.entry_request_entry_is_live(uid, r.entry_id)
        order by r.entry_id,
          (public.entry_request_status(r) = 'pending') desc,
          (r.status = 'accepted'
            and r.token is not distinct from public.entry_request_accepted_token(uid, r.entry_id)) desc,
          (r.status = 'cancelled'),
          r.created_at desc
      ) l
      order by l.created_at desc
      limit 2000
    ) q
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- 8. get_entry_request: public, token-gated, returns only the one snapshot.
-- request_id is the random id of the request itself; it identifies no person or entry.
-- A cancelled or expired request returns its status and nothing else.
-- replaces_accepted: earlier figures for the same entry were accepted, so the recipient may already hold them.
-- replaced: newer figures for the same entry were accepted, so these must not be added any more.
-- replacement_pending: newer figures for the same entry are still waiting for an answer.
-- ------------------------------------------------------------
create or replace function public.get_entry_request(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  tok text := lower(btrim(coalesce(p_token, '')));
  req public.entry_requests;
  effective_status text;
  owner_name text;
begin
  if tok !~ '^[0-9a-f]{48}$' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select r.* into req from public.entry_requests r where r.token = tok;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  effective_status := public.entry_request_status(req);
  if effective_status in ('cancelled', 'expired') then
    return jsonb_build_object('ok', true, 'status', effective_status);
  end if;

  select left(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 80) into owner_name
  from auth.users u where u.id = req.user_id;

  return jsonb_build_object(
    'ok', true,
    'request_id', req.id,
    'owner_name', owner_name,
    'status', effective_status,
    'amount', req.amount,
    'direction', req.direction,
    'note', req.note,
    'occurred_at', req.occurred_at,
    'is_owner', coalesce(req.user_id = auth.uid(), false),
    'replaces_accepted', exists (
      select 1 from public.entry_requests e
      where e.user_id = req.user_id and e.entry_id = req.entry_id
        and e.status = 'accepted' and e.created_at < req.created_at
    ),
    'replaced', exists (
      select 1 from public.entry_requests e
      where e.user_id = req.user_id and e.entry_id = req.entry_id
        and e.status = 'accepted' and e.created_at > req.created_at
    ),
    'replacement_pending', exists (
      select 1 from public.entry_requests e
      where e.user_id = req.user_id and e.entry_id = req.entry_id
        and e.created_at > req.created_at and public.entry_request_status(e) = 'pending'
    )
  );
end;
$$;

-- ------------------------------------------------------------
-- 9. respond_entry_request: one conditional update, so the first answer wins and
-- every later answer gets the existing result. The sender cannot answer.
-- ------------------------------------------------------------
create or replace function public.respond_entry_request(p_token text, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  tok text := lower(btrim(coalesce(p_token, '')));
  uid uuid := auth.uid();
begin
  if tok !~ '^[0-9a-f]{48}$' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if p_accept is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if uid is not null and exists (
    select 1 from public.entry_requests r where r.token = tok and r.user_id = uid
  ) then
    return jsonb_build_object('ok', false, 'reason', 'own_request');
  end if;

  update public.entry_requests r
  set status = case when p_accept then 'accepted' else 'rejected' end,
      responded_at = clock_timestamp()
  where r.token = tok and r.status = 'pending'
    and public.entry_request_status(r) = 'pending';

  return public.get_entry_request(tok);
end;
$$;

-- ------------------------------------------------------------
-- 10. Function grants: explicit; anon only on get_entry_request and respond_entry_request
-- ------------------------------------------------------------
revoke all on function public.entry_request_entry_is_live(uuid, text) from public, anon, authenticated;
revoke all on function public.entry_request_status(public.entry_requests) from public, anon, authenticated;
revoke all on function public.entry_request_note(text) from public, anon, authenticated;
revoke all on function public.entry_request_accepted_token(uuid, text) from public, anon, authenticated;
revoke all on function public.create_entry_request(text) from public, anon, authenticated;
revoke all on function public.cancel_entry_request(text) from public, anon, authenticated;
revoke all on function public.list_my_entry_requests() from public, anon, authenticated;
revoke all on function public.get_entry_request(text) from public, anon, authenticated;
revoke all on function public.respond_entry_request(text, boolean) from public, anon, authenticated;
grant execute on function public.create_entry_request(text) to authenticated;
grant execute on function public.cancel_entry_request(text) to authenticated;
grant execute on function public.list_my_entry_requests() to authenticated;
grant execute on function public.get_entry_request(text) to anon, authenticated;
grant execute on function public.respond_entry_request(text, boolean) to anon, authenticated;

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

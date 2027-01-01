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

-- TabKeep migration 004: hardening for read-only share links. Safe to run more than once.
-- Run after 002 in Supabase Dashboard -> SQL Editor.
--
-- Fixes over 002:
--  1. Balance was cast sum(...)::bigint, which raises "bigint out of range" for extreme
--     data, leaving the viewer on a permanent "offline" screen. Now numeric (exact).
--  2. Anonymous calls rewrote the share_links row on every poll (write amplification
--     from anyone holding a link). Now the row is touched at most once per ~10 seconds.
--  3. With more than 2000 entries the page showed wrong running balances and totals.
--     Adds total_gave, total_received and truncated so the viewer stays correct.
--  4. Caps note and owner name length so one huge text cannot bloat every response.
--  5. Token is matched case-insensitively (lower()), tolerating hand-typed or upper-cased links.

create or replace function public.get_shared_ledger(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  tok text := lower(btrim(coalesce(p_token, '')));
  link record;
  person record;
  owner_name text;
  bal numeric;
  tot_gave numeric;
  tot_recv numeric;
  cnt bigint;
  upd timestamptz;
  ents jsonb;
begin
  if tok !~ '^[0-9a-f]{48}$' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select s.id, s.user_id, s.person_id, s.revoked_at into link
  from public.share_links s where s.token = tok;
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
  where s.id = link.id
    and s.revoked_at is null
    and (s.viewing_until is null or s.viewing_until < now() + interval '30 seconds');

  select left(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 80) into owner_name
  from auth.users u where u.id = link.user_id;

  select
    coalesce(sum(case t.direction when 'gave' then t.amount else 0 end), 0),
    coalesce(sum(case t.direction when 'gave' then 0 else t.amount end), 0),
    count(*)
  into tot_gave, tot_recv, cnt
  from public.transactions t
  where t.user_id = link.user_id and t.person_id = link.person_id
    and t.server_deleted_at is null;
  bal := tot_gave - tot_recv;

  select greatest(person.server_updated_at, max(t.server_updated_at)) into upd
  from public.transactions t
  where t.user_id = link.user_id and t.person_id = link.person_id;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'amount', e.amount, 'direction', e.direction, 'note', e.note,
      'occurred_at', e.occurred_at, 'created_at', e.created_at
    ) order by e.occurred_at, e.created_at, e.id), '[]'::jsonb)
  into ents
  from (
    select t.id, t.amount, t.direction, left(t.note, 500) as note, t.occurred_at, t.created_at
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
    'total_gave', tot_gave,
    'total_received', tot_recv,
    'truncated', cnt > 2000,
    'updated_at', floor(extract(epoch from upd) * 1000)::bigint,
    'entries', ents
  );
end;
$$;

revoke all on function public.get_shared_ledger(text) from public, anon, authenticated;
grant execute on function public.get_shared_ledger(text) to anon, authenticated;

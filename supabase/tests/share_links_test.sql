-- Local test for 002_share_links.sql. Needs a stub Supabase env (roles anon/authenticated, auth.users, auth.uid()).
-- Run after schema.sql + 002 on a scratch Postgres; raises on any failure.
\set ON_ERROR_STOP on
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text,''), false); end $$;

insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','{"full_name":"Alice Owner"}'),
 ('00000000-0000-0000-0000-00000000000b','{}') on conflict do nothing;
insert into public.people(id,user_id,name,created_at) values
 ('p1','00000000-0000-0000-0000-00000000000a','Bob',1),
 ('p2','00000000-0000-0000-0000-00000000000a','Gone',1),
 ('pb','00000000-0000-0000-0000-00000000000b','Other',1) on conflict do nothing;
insert into public.transactions(id,user_id,person_id,amount,direction,occurred_at,created_at) values
 ('t1','00000000-0000-0000-0000-00000000000a','p1',1,'gave',200,1),
 ('t2','00000000-0000-0000-0000-00000000000a','p1',1,'gave',100,2),
 ('t3','00000000-0000-0000-0000-00000000000a','p1',1,'received',300,3) on conflict do nothing;
insert into public.transactions(id,user_id,person_id,amount,direction,occurred_at,created_at,server_deleted_at) values
 ('t4','00000000-0000-0000-0000-00000000000a','p1',999,'gave',400,4,now()) on conflict do nothing;

do $$
declare r jsonb; tok text; tok2 text; n int; ok boolean;
begin
  -- anonymous cannot create
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  begin perform public.create_share_link('p1'); raise exception 'anon create allowed'; exception when insufficient_privilege then null; end;
  begin perform public.list_my_shares(); raise exception 'anon list allowed'; exception when insufficient_privilege then null; end;
  begin perform public.pull_changes(0); raise exception 'anon pull allowed'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.share_links; raise exception 'anon select allowed'; exception when insufficient_privilege then null; end;
  reset role;

  -- owner A
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
  set local role authenticated;
  r := public.create_share_link('p1'); tok := r->>'token';
  assert tok ~ '^[0-9a-f]{48}$', 'token format';
  assert (public.create_share_link('p1')->>'token') = tok, 'idempotent';
  begin perform public.create_share_link('pb'); raise exception 'other user person allowed'; exception when sqlstate 'P0002' then null; end;
  begin perform public.create_share_link('nope'); raise exception 'missing person allowed'; exception when sqlstate 'P0002' then null; end;
  begin insert into public.share_links(user_id,person_id,token) values (auth.uid(),'p1',repeat('a',48)); raise exception 'direct insert allowed'; exception when insufficient_privilege then null; end;
  begin update public.share_links set view_count=99; raise exception 'direct update allowed'; exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.list_my_shares()) = 1, 'list 1';
  assert (public.list_my_shares()->0->>'viewing')::boolean = false, 'not viewing yet';
  reset role;

  -- B sees none of A's links
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
  set local role authenticated;
  select count(*) into n from public.share_links; assert n = 0, 'RLS leak';
  assert jsonb_array_length(public.list_my_shares()) = 0, 'B list empty';
  perform public.revoke_share_link('p1');
  reset role;
  select count(*) into n from public.share_links where revoked_at is null; assert n = 1, 'B revoked A link';

  -- anon valid get
  set local role anon;
  r := public.get_shared_ledger(tok);
  assert (r->>'ok')::boolean, 'valid ok: ' || r::text;
  assert r->>'owner_name' = 'Alice Owner' and r->>'person_name' = 'Bob', 'names';
  assert (r->>'balance')::bigint = 1, 'balance 1+1-1=1, got ' || (r->>'balance');
  assert jsonb_array_length(r->'entries') = 3, 'deleted entry excluded';
  assert r->'entries'->0->>'id' = 't2' and r->'entries'->2->>'id' = 't3', 'order asc';
  assert not (r::text like '%user_id%' or r::text like '%999%'), 'no leak';
  assert (select count(*) from jsonb_object_keys(r)) = 6, 'exact keys';
  reset role;
  select count(*) into n from public.share_links where viewing_until > now() and view_count = 1 and last_viewed_at is not null;
  assert n = 1, 'viewing set, count 1';
  set local role anon; perform public.get_shared_ledger(tok); reset role;
  select view_count into n from public.share_links where token = tok; assert n = 1, 'count throttled';
  update public.share_links set last_viewed_at = now() - interval '2 minutes', viewing_until = now() - interval '1 minute' where token = tok;
  set local role anon; perform public.get_shared_ledger(tok); reset role;
  select view_count into n from public.share_links where token = tok; assert n = 2, 'count after gap';

  -- garbage
  set local role anon;
  assert public.get_shared_ledger(null)->>'reason' = 'not_found';
  assert public.get_shared_ledger('')->>'reason' = 'not_found';
  assert public.get_shared_ledger(repeat('z',48))->>'reason' = 'not_found';
  assert public.get_shared_ledger(repeat('a',48))->>'reason' = 'not_found';
  assert public.get_shared_ledger(tok || 'a')->>'reason' = 'not_found';
  assert public.get_shared_ledger($q$' or 1=1 --$q$)->>'reason' = 'not_found';
  reset role;

  -- viewing flag via list
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
  set local role anon; perform public.get_shared_ledger(tok); reset role;
  set local role authenticated;
  assert (public.list_my_shares()->0->>'viewing')::boolean, 'viewing true';
  assert (public.list_my_shares()->0->>'view_count')::int = 2;

  -- revoke, then new link has a different token; old says revoked
  perform public.revoke_share_link('p1');
  assert jsonb_array_length(public.list_my_shares()) = 0, 'list empty after revoke';
  tok2 := public.create_share_link('p1')->>'token';
  assert tok2 <> tok, 'new token';
  reset role;
  set local role anon;
  assert public.get_shared_ledger(tok)->>'reason' = 'revoked', 'revoked';
  assert (public.get_shared_ledger(tok2)->>'ok')::boolean, 'new ok';
  reset role;

  -- person soft-deleted -> removed; hard-deleted -> removed
  update public.people set deleted_at = 5 where id = 'p1';
  set local role anon; assert public.get_shared_ledger(tok2)->>'reason' = 'removed', 'soft removed'; reset role;
  update public.people set deleted_at = null, server_deleted_at = now() where id = 'p1';
  set local role anon; assert public.get_shared_ledger(tok2)->>'reason' = 'removed', 'server removed'; reset role;
  update public.people set server_deleted_at = null where id = 'p1';
  delete from public.people where id = 'p1';
  set local role anon; assert public.get_shared_ledger(tok2)->>'reason' = 'removed', 'hard removed'; reset role;
  insert into public.people(id,user_id,name,created_at) values ('p1','00000000-0000-0000-0000-00000000000a','Bob',1);

  -- null owner name; sync RPCs still work
  update auth.users set raw_user_meta_data = '{}' where id = '00000000-0000-0000-0000-00000000000a';
  set local role anon; assert (public.get_shared_ledger(tok2)->'owner_name') = 'null'::jsonb, 'owner null'; reset role;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
  set local role authenticated;
  perform public.push_changes('{"people":{"created":[{"id":"p9","name":"X","created_at":1}]}}'::jsonb);
  assert jsonb_array_length(public.pull_changes(0)->'changes'->'people'->'created') >= 2, 'sync ok';
  reset role;
  raise notice 'ALL SHARE LINK TESTS PASSED';
end $$;

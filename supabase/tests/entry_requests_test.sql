-- Local test for 006_entry_requests.sql. Needs a stub Supabase env (roles anon/authenticated, auth.users, auth.uid()).
-- Run after schema.sql + 002..006 on a fresh scratch Postgres; raises on any failure.
\set ON_ERROR_STOP on

insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000e1','{"full_name":"  Alice Owner "}'),
 ('00000000-0000-0000-0000-0000000000e2','{}') on conflict do nothing;
insert into public.people(id,user_id,name,phone,created_at) values
 ('ep1','00000000-0000-0000-0000-0000000000e1','Areesh','03001234567',1),
 ('ep2','00000000-0000-0000-0000-0000000000e2','Other',null,1) on conflict do nothing;
insert into public.transactions(id,user_id,person_id,amount,direction,note,occurred_at,created_at) values
 ('et1','00000000-0000-0000-0000-0000000000e1','ep1',50000,'gave','  Food  ',200,1),
 ('et2','00000000-0000-0000-0000-0000000000e1','ep1',70000,'received',null,300,2),
 ('et4','00000000-0000-0000-0000-0000000000e1','ep1',50000,'gave',null,300,2),
 ('et3','00000000-0000-0000-0000-0000000000e1','ep1',0,'gave',null,300,2),
 ('request-00000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-0000000000e1','ep1',50000,'received',null,300,2),
 ('etb','00000000-0000-0000-0000-0000000000e2','ep2',1,'gave',null,1,1) on conflict do nothing;

do $$
declare
  a constant text := '00000000-0000-0000-0000-0000000000e1';
  b constant text := '00000000-0000-0000-0000-0000000000e2';
  closed constant jsonb := '{"ok":true,"status":"cancelled"}';
  r jsonb; tok text; tok2 text; n int; ending text;
begin
  -- anonymous privileges
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  begin perform public.create_entry_request('et1'); raise exception 'anon create allowed'; exception when insufficient_privilege then null; end;
  begin perform public.cancel_entry_request('et1'); raise exception 'anon cancel allowed'; exception when insufficient_privilege then null; end;
  begin perform public.list_my_entry_requests(); raise exception 'anon list allowed'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.entry_requests; raise exception 'anon select allowed'; exception when insufficient_privilege then null; end;
  begin perform public.entry_request_entry_is_live(a::uuid,'et1'); raise exception 'anon helper allowed'; exception when insufficient_privilege then null; end;
  begin perform public.entry_request_accepted_token(a::uuid,'et1'); raise exception 'anon token helper allowed'; exception when insufficient_privilege then null; end;
  reset role;

  -- owner creates from the server's row; direct writes refused
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  tok := public.create_entry_request('et1')->>'token';
  assert tok ~ '^[0-9a-f]{48}$', 'token format';
  assert (select expires_at - created_at between interval '30 days' - interval '1 second' and interval '30 days' + interval '1 second' from public.entry_requests where token = tok), 'pending for 30 days';
  begin perform public.entry_request_accepted_token(a::uuid,'et1'); raise exception 'token helper allowed'; exception when insufficient_privilege then null; end;
  begin perform public.create_entry_request('etb'); raise exception 'other user entry allowed'; exception when sqlstate 'P0002' then null; end;
  begin perform public.create_entry_request('nope'); raise exception 'missing entry allowed'; exception when sqlstate 'P0002' then null; end;
  begin perform public.create_entry_request(''); raise exception 'empty id allowed'; exception when sqlstate '22023' then null; end;
  begin perform public.create_entry_request(repeat('x',201)); raise exception 'long id allowed'; exception when sqlstate '22023' then null; end;
  begin perform public.create_entry_request('request-00000000-0000-4000-8000-000000000001'); raise exception 'accepted entry sent back'; exception when sqlstate '22023' then null; end;
  begin perform public.create_entry_request('et3'); raise exception 'zero amount allowed'; exception when check_violation then null; end;
  begin insert into public.entry_requests(user_id,entry_id,token,amount,direction,occurred_at) values (a::uuid,'et1',repeat('a',48),1,'gave',1); raise exception 'direct insert allowed'; exception when insufficient_privilege then null; end;
  begin update public.entry_requests set status='accepted'; raise exception 'direct update allowed'; exception when insufficient_privilege then null; end;
  begin delete from public.entry_requests; raise exception 'direct delete allowed'; exception when insufficient_privilege then null; end;
  r := public.list_my_entry_requests();
  assert jsonb_array_length(r) = 1 and r->0->>'entry_id' = 'et1' and r->0->>'status' = 'pending', 'list pending';
  assert r->0->>'note' = 'Food' and (r->0->>'amount')::bigint = 50000 and r->0->'responded_at' = 'null'::jsonb, 'list snapshot';

  -- the sender cannot answer
  assert (public.get_entry_request(tok)->>'is_owner')::boolean, 'owner flag';
  assert public.respond_entry_request(tok, true)->>'reason' = 'own_request', 'own request refused';
  assert public.get_entry_request(tok)->>'status' = 'pending', 'still pending';
  reset role;

  -- another user sees and changes nothing
  perform set_config('request.jwt.claim.sub',b,false);
  set local role authenticated;
  select count(*) into n from public.entry_requests; assert n = 0, 'RLS leak';
  assert jsonb_array_length(public.list_my_entry_requests()) = 0, 'B list empty';
  perform public.cancel_entry_request('et1');
  assert public.get_entry_request(tok)->>'status' = 'pending', 'B cancelled A request';
  assert not (public.get_entry_request(tok)->>'is_owner')::boolean, 'B is not owner';
  reset role;

  -- anonymous view: exact keys, no leak
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  r := public.get_entry_request(upper(tok));
  assert (r->>'ok')::boolean and r->>'owner_name' = 'Alice Owner', 'anon view';
  assert r->>'direction' = 'gave' and (r->>'occurred_at')::bigint = 200 and not (r->>'is_owner')::boolean, 'anon fields';
  assert (select array_agg(k order by k) from jsonb_object_keys(r) k)
    = array['amount','direction','is_owner','note','occurred_at','ok','owner_name','replaced','replacement_pending','replaces_accepted','request_id','status'], 'exact keys';
  assert r::text not like '%et1%' and r::text not like '%ep1%' and r::text not like '%0300%' and r::text not like '%Areesh%' and r::text not like '%' || a || '%', 'no leak';

  -- garbage
  assert public.get_entry_request(null)->>'reason' = 'not_found';
  assert public.get_entry_request(repeat('a',48))->>'reason' = 'not_found';
  assert public.get_entry_request(tok || 'a')->>'reason' = 'not_found';
  assert public.respond_entry_request(repeat('a',48), true)->>'reason' = 'not_found';
  assert public.respond_entry_request($q$' or 1=1 --$q$, true)->>'reason' = 'not_found';
  assert public.respond_entry_request(tok, null)->>'reason' = 'invalid';

  -- first answer wins
  assert public.respond_entry_request(tok, true)->>'status' = 'accepted', 'accepted';
  assert public.respond_entry_request(tok, false)->>'status' = 'accepted', 'first answer wins';
  reset role;

  -- same accepted figures: same request again, never a second acceptance
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  assert public.create_entry_request('et1')->>'token' = tok, 'accepted figures reused';
  assert public.list_my_entry_requests()->0->'responded_at' <> 'null'::jsonb, 'responded_at listed';
  perform public.cancel_entry_request('et1');
  assert public.list_my_entry_requests()->0->>'status' = 'accepted', 'cancel leaves answers alone';
  reset role;

  -- edited entry: snapshot unchanged, new request has the new figures
  update public.transactions set amount = 60000 where id = 'et1';
  set local role authenticated;
  assert (public.list_my_entry_requests()->0->>'amount')::bigint = 50000, 'snapshot kept';
  tok2 := public.create_entry_request('et1')->>'token';
  assert tok2 <> tok, 'new token after edit';
  assert (public.list_my_entry_requests()->0->>'amount')::bigint = 60000, 'new snapshot';
  assert public.list_my_entry_requests()->0->>'status' = 'pending', 'old acceptance does not cover new figures';
  assert jsonb_array_length(public.list_my_entry_requests()) = 1, 'one row per entry';
  assert public.get_entry_request(tok)->>'status' = 'accepted', 'old one still accepted';
  assert (public.get_entry_request(tok2)->>'replaces_accepted')::boolean, 'new one warns about the accepted one';
  assert not (public.get_entry_request(tok)->>'replaces_accepted')::boolean, 'first one replaces nothing';
  assert (public.get_entry_request(tok)->>'replacement_pending')::boolean, 'old one says new figures are waiting';
  assert not (public.get_entry_request(tok)->>'replaced')::boolean, 'pending figures do not replace accepted ones';
  assert not (public.get_entry_request(tok2)->>'replacement_pending')::boolean, 'a request is not its own replacement';

  -- re-sending cancels the earlier pending request
  r := public.create_entry_request('et1');
  assert r->>'token' <> tok2, 're-send token';
  assert public.get_entry_request(tok2)->>'status' = 'cancelled', 'earlier pending cancelled';
  reset role;
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  assert public.respond_entry_request(tok2, true)->>'status' = 'cancelled', 'cancelled cannot be accepted';
  assert public.respond_entry_request(tok2, true) = closed, 'answering a cancelled request reveals nothing';
  assert public.get_entry_request(tok2) = closed, 'replaced request reveals nothing';
  tok := r->>'token';
  assert public.respond_entry_request(tok, false)->>'status' = 'rejected', 'rejected';
  assert public.respond_entry_request(tok, true)->>'status' = 'rejected', 'reject is final';
  reset role;

  -- an accepted request knows when newer figures wait, were accepted, or went away
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  tok := public.create_entry_request('et4')->>'token';
  reset role;
  perform set_config('request.jwt.claim.sub',b,false);
  set local role authenticated;
  r := public.respond_entry_request(tok, true);
  assert not (r->>'replaced')::boolean and not (r->>'replacement_pending')::boolean, 'nothing newer yet';
  reset role;
  update public.transactions set amount = 60000 where id = 'et4';
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  tok2 := public.create_entry_request('et4')->>'token';
  reset role;
  update public.entry_requests set expires_at = now() - interval '1 second' where token = tok2;
  assert not (public.get_entry_request(tok)->>'replacement_pending')::boolean, 'expired figures are not waiting';
  update public.entry_requests set expires_at = now() + interval '1 day' where token = tok2;
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  r := public.get_entry_request(tok);
  assert (r->>'replacement_pending')::boolean and not (r->>'replaced')::boolean, 'newer one waiting';
  r := public.respond_entry_request(tok2, true);
  assert not (r->>'replaced')::boolean and (r->>'replaces_accepted')::boolean, 'newest one is not replaced';
  r := public.get_entry_request(tok);
  assert r->>'status' = 'accepted' and (r->>'replaced')::boolean and not (r->>'replacement_pending')::boolean, 'replaced by accepted figures';
  assert (public.respond_entry_request(tok, true)->>'replaced')::boolean, 'answering again reports replaced';
  reset role;
  insert into public.transactions(id,user_id,person_id,amount,direction,note,occurred_at,created_at) values ('et4',b::uuid,'ep2',10,'gave',null,1,1);
  perform set_config('request.jwt.claim.sub',b,false);
  set local role authenticated;
  tok := public.create_entry_request('et4')->>'token';
  assert not (public.get_entry_request(tok)->>'replaces_accepted')::boolean, 'same entry id of another user is unrelated';
  reset role;
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  perform public.respond_entry_request(tok, true);
  assert not (public.get_entry_request(tok2)->>'replaced')::boolean, 'another user cannot replace it';
  reset role;
  delete from public.entry_requests where entry_id = 'et4';
  delete from public.transactions where id = 'et4';

  -- accepted, corrected, put back: however the correction ended, the accepted request is used again
  foreach ending in array array['rejected','expired','cancelled','pending'] loop
    insert into public.transactions(id,user_id,person_id,amount,direction,note,occurred_at,created_at) values ('et5',a::uuid,'ep1',50000,'gave',' Food ',300,2);
    perform set_config('request.jwt.claim.sub',a,false);
    tok := public.create_entry_request('et5')->>'token';
    perform set_config('request.jwt.claim.sub',b,false);
    perform public.respond_entry_request(tok, true);
    update public.transactions set amount = 60000 where id = 'et5';
    perform set_config('request.jwt.claim.sub',a,false);
    tok2 := public.create_entry_request('et5')->>'token';
    assert tok2 <> tok, ending || ': correction is a new request';
    if ending = 'rejected' then
      perform set_config('request.jwt.claim.sub',b,false);
      perform public.respond_entry_request(tok2, false);
      perform set_config('request.jwt.claim.sub',a,false);
    elsif ending = 'expired' then
      update public.entry_requests set expires_at = now() - interval '1 second' where token = tok2;
    elsif ending = 'cancelled' then
      perform public.cancel_entry_request('et5');
    end if;
    select e into r from jsonb_array_elements(public.list_my_entry_requests()) e where e->>'entry_id' = 'et5';
    assert ending = 'cancelled' or (r->>'status' = ending and r->>'token' = tok2), ending || ': correction listed while the entry has its figures';

    update public.transactions set amount = 50000 where id = 'et5';
    select e into r from jsonb_array_elements(public.list_my_entry_requests()) e where e->>'entry_id' = 'et5';
    if ending = 'pending' then
      assert r->>'status' = 'pending' and r->>'token' = tok2, 'a waiting correction stays visible so it can be cancelled';
    else
      assert r->>'status' = 'accepted' and r->>'token' = tok, ending || ': accepted again once the figures are back';
    end if;
    assert public.create_entry_request('et5')->>'token' = tok, ending || ': accepted figures reused';
    assert public.get_entry_request(tok2)->>'status' <> 'pending', ending || ': correction no longer answerable';
    assert (select count(*) from public.entry_requests where entry_id = 'et5') = 2, ending || ': no third request';
    r := public.get_entry_request(tok);
    assert r->>'status' = 'accepted' and not (r->>'replaced')::boolean and not (r->>'replacement_pending')::boolean, ending || ': accepted link still usable';
    select e into r from jsonb_array_elements(public.list_my_entry_requests()) e where e->>'entry_id' = 'et5';
    assert r->>'status' = 'accepted' and r->>'token' = tok, ending || ': accepted after re-sending';
    delete from public.entry_requests where entry_id = 'et5';
    delete from public.transactions where id = 'et5';
  end loop;

  -- an accepted correction replaces the first figures, so putting those back needs a new answer
  insert into public.transactions(id,user_id,person_id,amount,direction,note,occurred_at,created_at) values ('et5',a::uuid,'ep1',50000,'gave',null,300,2);
  tok := public.create_entry_request('et5')->>'token';
  perform set_config('request.jwt.claim.sub',b,false);
  perform public.respond_entry_request(tok, true);
  update public.transactions set amount = 60000 where id = 'et5';
  perform set_config('request.jwt.claim.sub',a,false);
  tok2 := public.create_entry_request('et5')->>'token';
  perform set_config('request.jwt.claim.sub',b,false);
  perform public.respond_entry_request(tok2, true);
  update public.transactions set amount = 50000 where id = 'et5';
  perform set_config('request.jwt.claim.sub',a,false);
  select e into r from jsonb_array_elements(public.list_my_entry_requests()) e where e->>'entry_id' = 'et5';
  assert r->>'token' = tok2, 'replaced acceptance is not listed again';
  assert public.create_entry_request('et5')->>'token' not in (tok, tok2), 'replaced acceptance is not reused';
  delete from public.entry_requests where entry_id = 'et5';
  delete from public.transactions where id = 'et5';

  -- sender cancels: falls back to nothing newer than the rejection
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  tok := public.create_entry_request('et2')->>'token';
  perform public.cancel_entry_request('et2');
  assert public.get_entry_request(tok)->>'status' = 'cancelled', 'sender cancel';
  assert public.get_entry_request(tok) = closed, 'cancelled request reveals nothing';
  tok := public.create_entry_request('et2')->>'token';
  reset role;

  -- deleted entry or person makes a pending request unavailable
  update public.transactions set server_deleted_at = now() where id = 'et2';
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  assert public.get_entry_request(tok)->>'status' = 'cancelled', 'deleted entry';
  assert public.get_entry_request(tok) = closed, 'deleted entry reveals nothing';
  assert public.respond_entry_request(tok, true)->>'status' = 'cancelled', 'deleted entry refused';
  reset role;
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  assert jsonb_array_length(public.list_my_entry_requests()) = 1, 'deleted entry not listed';
  begin perform public.create_entry_request('et2'); raise exception 'deleted entry allowed'; exception when sqlstate 'P0002' then null; end;
  reset role;
  update public.transactions set server_deleted_at = null where id = 'et2';
  assert public.get_entry_request(tok)->>'status' = 'pending', 'undo delete restores it';
  update public.people set deleted_at = 5 where id = 'ep1';
  assert public.get_entry_request(tok)->>'status' = 'cancelled', 'binned person';
  update public.people set deleted_at = null where id = 'ep1';

  -- expiry
  update public.entry_requests set expires_at = now() - interval '1 second' where token = tok;
  perform set_config('request.jwt.claim.sub',b,false);
  set local role authenticated;
  assert public.get_entry_request(tok)->>'status' = 'expired', 'expired';
  assert public.get_entry_request(tok) = '{"ok":true,"status":"expired"}'::jsonb, 'expired request reveals nothing';
  assert public.respond_entry_request(tok, true)->>'status' = 'expired', 'expired refused';
  reset role;
  perform set_config('request.jwt.claim.sub',a,false);
  set local role authenticated;
  assert public.create_entry_request('et2')->>'token' <> tok, 'expired can be re-sent';

  -- limits
  select 30 - count(*) into n from public.entry_requests;
  for i in 1..n loop perform public.create_entry_request('et2'); end loop;
  begin perform public.create_entry_request('et2'); raise exception 'hourly limit missing'; exception when raise_exception then
    assert sqlerrm like '%too many requests%', sqlerrm; end;
  reset role;
  update public.entry_requests set created_at = created_at - interval '2 hours' where user_id = a::uuid;
  set local role authenticated;
  tok := public.create_entry_request('et2')->>'token';
  assert tok is not null, 'limit resets';
  reset role;

  -- length caps
  update public.transactions set note = repeat('n',900) where id = 'et2';
  update auth.users set raw_user_meta_data = jsonb_build_object('full_name', repeat('o',300)) where id = a::uuid;
  set local role authenticated;
  tok := public.create_entry_request('et2')->>'token';
  reset role;
  r := public.get_entry_request(tok);
  assert length(r->>'note') = 500 and length(r->>'owner_name') = 80, 'caps';
  update auth.users set raw_user_meta_data = '{}' where id = a::uuid;
  assert public.get_entry_request(tok)->'owner_name' = 'null'::jsonb, 'owner null';

  -- account deletion removes requests; sync RPCs still work
  set local role authenticated;
  perform public.push_changes('{"people":{"created":[{"id":"ep9","name":"X","created_at":1}]}}'::jsonb);
  assert jsonb_array_length(public.pull_changes(0)->'changes'->'people'->'created') >= 2, 'sync ok';
  reset role;
  delete from auth.users where id = a::uuid;
  assert public.get_entry_request(tok)->>'reason' = 'not_found', 'cascade';
  raise notice 'ALL ENTRY REQUEST TESTS PASSED';
end $$;

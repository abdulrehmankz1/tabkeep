-- Local test for 005_accounts_income_goals.sql. Needs a stub Supabase env (roles anon/authenticated, auth.users, auth.uid()).
-- Run after schema.sql + 002..005 on a scratch Postgres; raises on any failure.
\set ON_ERROR_STOP on

insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','{}'),
 ('00000000-0000-0000-0000-00000000000b','{}') on conflict do nothing;

do $$
declare r jsonb; n int; ts bigint;
begin
  -- anonymous cannot call
  perform set_config('request.jwt.claim.sub','',false);
  set local role anon;
  begin perform public.pull_finance_changes(0); raise exception 'anon pull allowed'; exception when insufficient_privilege then null; end;
  begin perform public.push_finance_changes('{}'::jsonb); raise exception 'anon push allowed'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.accounts; raise exception 'anon select allowed'; exception when insufficient_privilege then null; end;
  reset role;

  -- user A pushes one row per table
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
  set local role authenticated;
  perform public.push_finance_changes($j${
    "accounts":{"created":[
      {"id":"primary","name":"Primary","kind":"cash","icon":"currency","color":"#9DD08A","opening_balance":500000,"balance_start_at":1000,"is_default":true,"archived":false,"sort_order":0,"created_at":1000,"deleted_at":null},
      {"id":"bank","name":"HBL","kind":"bank","icon":"building","color":"#8FB3E0","opening_balance":0,"balance_start_at":1000,"is_default":false,"archived":false,"sort_order":1,"created_at":1000,"deleted_at":null}]},
    "incomes":{"created":[{"id":"i1","account_id":"primary","amount":100000,"category":"Salary","note":null,"occurred_at":2000,"source":"manual","created_at":2000,"deleted_at":null}]},
    "goals":{"created":[{"id":"g1","name":"Bike","icon":"car","color":"#E3B35E","target_amount":2000000,"target_date":null,"status":"active","completed_at":null,"created_at":2000,"deleted_at":null}]},
    "goal_entries":{"created":[{"id":"ge1","goal_id":"g1","account_id":"primary","kind":"deposit","amount":50000,"expense_id":null,"note":null,"occurred_at":3000,"created_at":3000,"deleted_at":null}]},
    "transfers":{"created":[{"id":"t1","from_account_id":"primary","to_account_id":"bank","amount":10000,"note":null,"occurred_at":4000,"created_at":4000,"deleted_at":null}]},
    "expense_accounts":{"created":[{"id":"e1","expense_id":"e1","account_id":"bank","created_at":5000}]}
  }$j$::jsonb);

  r := public.pull_finance_changes(0);
  assert jsonb_array_length(r->'changes'->'accounts'->'created') = 2, 'accounts pulled';
  assert (r->'changes'->'accounts'->'created'->0) ? 'is_default', 'boolean column present';
  assert not ((r->'changes'->'accounts'->'created'->0) ? 'user_id'), 'user_id hidden';
  assert jsonb_array_length(r->'changes'->'incomes'->'created') = 1, 'income pulled';
  assert jsonb_array_length(r->'changes'->'goal_entries'->'created') = 1, 'entry pulled';
  assert jsonb_array_length(r->'changes'->'transfers'->'created') = 1, 'transfer pulled';
  assert jsonb_array_length(r->'changes'->'expense_accounts'->'created') = 1, 'link pulled';
  ts := (r->>'timestamp')::bigint;

  -- validation
  begin perform public.push_finance_changes('{"incomes":{"created":[{"id":"bad","account_id":"primary","amount":0,"category":"x","occurred_at":1,"source":"manual","created_at":1}]}}'::jsonb);
    raise exception 'zero income allowed'; exception when check_violation then null; end;
  begin perform public.push_finance_changes('{"transfers":{"created":[{"id":"bad","from_account_id":"a","to_account_id":"a","amount":5,"occurred_at":1,"created_at":1}]}}'::jsonb);
    raise exception 'self transfer allowed'; exception when check_violation then null; end;
  begin perform public.push_finance_changes('{"accounts":{"created":[{"id":"x","name":"x","kind":"cash","icon":"i","color":"c","opening_balance":0,"balance_start_at":1,"is_default":"yes","created_at":1}]}}'::jsonb);
    raise exception 'string boolean allowed'; exception when sqlstate '22023' then null; end;
  begin insert into public.accounts(id,user_id,name,kind,icon,color,balance_start_at,created_at) values ('d',auth.uid(),'d','cash','i','c',1,1);
    raise exception 'direct insert allowed'; exception when insufficient_privilege then null; end;

  -- deleting a goal also deletes its entries; pull reports both
  perform public.push_finance_changes('{"goals":{"deleted":["g1"]},"expense_accounts":{"deleted":["e1"]}}'::jsonb);
  r := public.pull_finance_changes(ts);
  assert r->'changes'->'goals'->'deleted' ? 'g1', 'goal deleted';
  assert r->'changes'->'goal_entries'->'deleted' ? 'ge1', 'entry cascaded';
  assert r->'changes'->'expense_accounts'->'deleted' ? 'e1', 'link deleted';

  -- core sync still works next to the finance RPCs
  perform public.push_changes('{"people":{"created":[{"id":"p9","name":"X","created_at":1}]}}'::jsonb);
  assert jsonb_array_length(public.pull_changes(0)->'changes'->'people'->'created') >= 1, 'core sync ok';
  reset role;

  -- user B sees nothing of A
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
  set local role authenticated;
  select count(*) into n from public.accounts; assert n = 0, 'RLS leak';
  r := public.pull_finance_changes(0);
  assert jsonb_array_length(r->'changes'->'accounts'->'created') = 0, 'pull leak';
  -- same id for another user is a separate row
  perform public.push_finance_changes('{"accounts":{"created":[{"id":"primary","name":"Mine","kind":"cash","icon":"currency","color":"#9DD08A","opening_balance":0,"balance_start_at":1,"is_default":true,"archived":false,"sort_order":0,"created_at":1}]}}'::jsonb);
  assert (public.pull_finance_changes(0)->'changes'->'accounts'->'created'->0->>'name') = 'Mine', 'per-user ids';
  reset role;
  raise notice 'ALL FINANCE SYNC TESTS PASSED';
end $$;

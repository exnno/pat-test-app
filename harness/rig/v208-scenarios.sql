-- PATGo test rig — V208's counting, case by case. (c) 2026 Peter Birchley. All rights reserved.
-- On a database made by README step 1. Every line it prints must start ok.
create or replace function pg_temp.me(who int) returns void language sql as $$
  select set_config('request.jwt.claims', case when who = 0 then '' else json_build_object('sub', '10000000-0000-4000-8000-00000000000' || who, 'role', 'authenticated')::text end, false) $$;
create or replace function pg_temp.ok(what text, got jsonb, want jsonb) returns text language sql as $$
  select case when got = want then 'ok   ' else 'FAIL ' end || what || case when got = want then '' else ' got ' || coalesce(got::text, 'null') || ' want ' || want::text end $$;
create or replace function pg_temp.it(id text, ts text, res text, ty text, more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', id, 'ts', ts, 'result', res, 'itemType', ty, 'assetNo', id)) || more $$;
create or replace function pg_temp.put(who int, job text, items jsonb, more jsonb default '{}') returns void language sql as $$
  insert into public.sessions as s (user_id, id, doc, last_modified) values (('10000000-0000-4000-8000-00000000000' || who)::uuid, job,
    jsonb_build_object('id', job, 'name', 'J', 'date', to_char(now(), 'YYYY-MM-DD'), 'items', items) || more, now())
  on conflict (user_id, id) do update set doc = excluded.doc, deleted = false, last_modified = now() $$;
create or replace function pg_temp.fig() returns jsonb language sql as $$ select public.tested_mine() - 'month' $$;
create or replace function pg_temp.nf() returns jsonb language sql as $$ select jsonb_build_array(f -> 'n', f -> 'f') from public.tested_mine() f $$;
create or replace function pg_temp.bad(q text) returns jsonb language plpgsql as $$ begin execute q; return '"let through"'; exception when others then return to_jsonb(sqlerrm); end $$;
\t on
\pset format unaligned
select now() at time zone 'utc' as n \gset
select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as ts, to_char(now() - interval '400 days', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as past \gset
select pg_temp.me(5) \g /dev/null
select pg_temp.ok('nobody has tested anything: noughts', pg_temp.fig(), '{"n":0,"f":0,"mn":0,"mf":0,"yn":0,"yf":0,"old":0,"t":[]}');
select pg_temp.put(5, 'a', jsonb_build_array(pg_temp.it('a1', :'ts', 'pass', 'Kettle'), pg_temp.it('a2', :'ts', 'fail', 'Kettle'), pg_temp.it('a3', :'past', 'pass', 'Drill'))) \g /dev/null
select pg_temp.ok('three items, one of them from last year or before', pg_temp.fig(), '{"n":3,"f":1,"mn":2,"mf":1,"yn":2,"yf":1,"old":0,"t":[["Kettle",2],["Drill",1]]}');
select pg_temp.put(5, 'a', jsonb_build_array(pg_temp.it('a1', :'ts', 'pass', 'Kettle'), pg_temp.it('a2', :'ts', 'pass', 'Kettle'))) \g /dev/null
select pg_temp.ok('an item taken off, a fail put right', pg_temp.nf(), '[2,0]');
select pg_temp.put(5, 'imp', jsonb_build_array(pg_temp.it('i1', null, 'pass', 'Lamp'), pg_temp.it('i2', :'ts', 'pass', 'Lamp')), '{"name":"Imported: Mill"}') \g /dev/null
select pg_temp.ok('6B an imported file: only the item logged after it', pg_temp.nf(), '[3,0]');
select pg_temp.put(5, 'imp2', jsonb_build_array(pg_temp.it('i3', null, 'pass', 'Lamp', '{"imp":true}'), pg_temp.it('i4', :'ts', 'fail', 'Lamp', '{"imp":true}'))) \g /dev/null
select pg_temp.ok('…the mark is enough, whatever the job is called', pg_temp.nf(), '[3,0]');
select pg_temp.put(5, 'old', jsonb_build_array(pg_temp.it('o1', null, 'pass', 'Fan')), '{"date":"2024-05-02"}') \g /dev/null
select pg_temp.ok('one from before items carried a time counts, by its job’s date', jsonb_build_array(f -> 'n', f -> 'mn', f -> 'yn'), '[4,3,3]') from public.tested_mine() f;
select pg_temp.put(5, 'old', jsonb_build_array(pg_temp.it('o1', null, 'pass', 'Fan'))) \g /dev/null
select pg_temp.ok('…this month’s, when its job is', f -> 'mn', '4') from public.tested_mine() f;
select pg_temp.put(5, 'ex', jsonb_build_array(pg_temp.it('e1', :'ts', 'pass', 'Fan')), '{"isExample":true}') \g /dev/null
select pg_temp.ok('the example job doesn’t', pg_temp.nf(), '[4,0]');
-- copies
select pg_temp.put(5, 'dup', jsonb_build_array(pg_temp.it('d1', :'ts', 'pass', 'Kettle', '{"copyOf":"a1"}'), pg_temp.it('d2', :'ts', 'pass', 'Kettle', '{"copyOf":"a2"}'))) \g /dev/null
select pg_temp.ok('a duplicated job adds nothing', pg_temp.nf(), '[4,0]');
select pg_temp.put(5, 'a', jsonb_build_array(pg_temp.it('a1', :'ts', 'pass', 'Kettle'))) \g /dev/null
select pg_temp.put(5, 'dup', jsonb_build_array(pg_temp.it('d2', :'ts', 'pass', 'Kettle', '{"copyOf":"a2"}'))) \g /dev/null
select pg_temp.ok('each half trimmed: the same two tests', pg_temp.nf(), '[4,0]');
select pg_temp.put(5, 'dup3', jsonb_build_array(pg_temp.it('d4', :'ts', 'pass', 'Kettle', '{"copyOf":"a2"}'), pg_temp.it('d5', null, 'pass', 'Lamp', '{"copyOf":"i1"}'))) \g /dev/null
select pg_temp.ok('two copies of one are one; a copy of an import is none', pg_temp.nf(), '[4,0]');
-- deleting
select public.bin_job('10000000-0000-4000-8000-000000000005', 'a') is not null as x \g /dev/null
select pg_temp.ok('2A deleted: still counts', pg_temp.nf(), '[4,0]');
select pg_temp.put(5, 'a', jsonb_build_array(pg_temp.it('a1', :'ts', 'pass', 'Kettle'), pg_temp.it('a9', :'ts', 'fail', 'Kettle'))) \g /dev/null
select pg_temp.ok('work sent late into a deleted job counts', pg_temp.nf(), '[5,1]');
select public.bin_restore(max(n)) from public.job_bin where id = 'a' \g /dev/null
select pg_temp.ok('put back: once, not twice', pg_temp.nf(), '[5,1]');
select public.bin_job('10000000-0000-4000-8000-000000000005', 'a') \g /dev/null
select public.bin_forget(max(n)) from public.job_bin where id = 'a' \g /dev/null
select pg_temp.ok('deleted for good: still counts', pg_temp.nf(), '[5,1]');
update public.sessions set deleted = true, doc = '{}', fp = null where id = 'old' and user_id = '10000000-0000-4000-8000-000000000005';
select pg_temp.ok('an older phone’s delete, which empties the job: still counts', pg_temp.nf(), '[5,1]');
-- 5A
select pg_temp.me(1) \g /dev/null
select pg_temp.ok('5A somebody else sees only their own', pg_temp.nf(), '[0,0]');
select pg_temp.me(0) \g /dev/null
select pg_temp.ok('signed out: refused', pg_temp.bad('select public.tested_mine()'), '"patgo_tested_signed_out"');
set role authenticated;
select pg_temp.me(1) \g /dev/null
select pg_temp.ok('the table is closed', pg_temp.bad('select * from public.tested_jobs'), '"permission denied for table tested_jobs"');
select pg_temp.ok('…and the old figures', pg_temp.bad('insert into public.tested_before (user_id, n) values (auth.uid(), 5)'), '"permission denied for table tested_before"');
select pg_temp.ok('…and the counter', pg_temp.bad($$select public._tested_put(auth.uid(), 'x', '{}')$$), '"permission denied for function _tested_put"');
reset role;
-- 1A: Tom, two devices
select pg_temp.me(3) \g /dev/null
select pg_temp.put(3, 'k1', jsonb_build_array(pg_temp.it('k1a', :'ts', 'pass', 'Kettle'), pg_temp.it('k1b', :'ts', 'fail', 'Drill'))) \g /dev/null
select pg_temp.put(3, 'k2', jsonb_build_array(pg_temp.it('k2a', :'ts', 'pass', 'Kettle'))) \g /dev/null
select pg_temp.ok('a device that let one cloud job go had 100 older', to_jsonb(public.tested_seed('{"items":102,"fails":11,"types":{"Kettle":61,"Drill":1,"Fan":40}}', '["k2"]')), '100');
select pg_temp.ok('…on top of what the cloud has', pg_temp.fig() - 'mn' - 'mf' - 'yn' - 'yf', '{"n":103,"f":11,"old":100,"t":[["Kettle",62],["Fan",40],["Drill",1]]}');
select pg_temp.ok('a second device with fewer', to_jsonb(public.tested_seed('{"items":32,"fails":2,"types":{}}', '["k1","k2"]')), '32');
select pg_temp.ok('…isn’t added', pg_temp.nf(), '[103,11]');
select pg_temp.ok('the first again changes nothing', to_jsonb(public.tested_seed('{"items":102,"fails":11,"types":{"Kettle":61,"Drill":1,"Fan":40}}', '["k2"]')), '100');
select pg_temp.ok('a third with more takes its place', to_jsonb(public.tested_seed('{"items":150,"fails":20,"types":{"Fan":150}}', '["k1","k2"]')), '150');
select pg_temp.ok('…never added together', pg_temp.nf(), '[153,21]');
select pg_temp.ok('a device with nothing of its own: nothing', to_jsonb(public.tested_seed('{"items":3,"fails":1,"types":{}}', '[]')), '0');
select pg_temp.me(7) \g /dev/null
select pg_temp.put(7, 'r1', jsonb_build_array(pg_temp.it('r1a', :'ts', 'pass', 'Kettle'), pg_temp.it('r1b', :'ts', 'pass', 'Kettle'))) \g /dev/null
insert into public.job_bin (user_id, id, doc, restored_at) values ('10000000-0000-4000-8000-000000000007', 'r1', '{}', now());
select pg_temp.ok('deleted and put back: on the device AND in its old count, so taken off', to_jsonb(public.tested_seed('{"items":2,"fails":0,"types":{"Kettle":2}}', '["r1"]')), '0');
select pg_temp.ok('nonsense refused', jsonb_build_array(pg_temp.bad($$select public.tested_seed('{"items":-1,"fails":0}', '[]')$$), pg_temp.bad($$select public.tested_seed('[]', '[]')$$), pg_temp.bad($$select public.tested_seed('{"items":1,"fails":0}', '{}')$$), pg_temp.bad($$select public.tested_seed('{"items":99999999,"fails":0}', '[]')$$)), '["patgo_tested_bad","patgo_tested_bad","patgo_tested_bad","patgo_tested_bad"]');
-- a job with nonsense in it still arrives
select pg_temp.put(7, 'odd', '[3, null, {"id": 7, "ts": "2026-02-31T10:00:00.000Z", "result": {"x":1}, "itemType": 9}]') \g /dev/null
select pg_temp.ok('nonsense inside a job: it arrives, and counts what it can', jsonb_build_array((select count(*) from public.sessions where id = 'odd'), pg_temp.nf()), '[1,[3,0]]');
create or replace function public._tested_tally(doc jsonb, out n integer, out f integer, out m jsonb, out t jsonb, out ks bigint[], out cp jsonb) language plpgsql stable as $$ begin raise exception 'broken'; end $$;
select pg_temp.put(7, 'still', '[]') \g /dev/null
select pg_temp.ok('the counter broken: the job still goes up', to_jsonb((select count(*) from public.sessions where id = 'still')), '1');

\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function pg_temp.me(n int) returns void language sql as $$ select set_config('request.jwt.claims', case when n = 0 then '' else json_build_object('sub','10000000-0000-4000-8000-00000000000'||n,'role','authenticated','session_id',(select id from auth.sessions where user_id=('10000000-0000-4000-8000-00000000000'||n)::uuid limit 1))::text end, false) $$;
create or replace function pg_temp.err(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return coalesce(r,'(null)'); exception when others then return 'ERR '||sqlerrm; end $$;
create or replace function pg_temp.t(n text, got text, want text) returns text language sql as $$ select case when got is not distinct from want then 'ok   ' else 'BAD  ' end || n || case when got is not distinct from want then '' else '   got '||coalesce(got,'null')||'   want '||want end $$;
select id as o from organisations where name='Birchley Testing' \gset
select '10000000-0000-4000-8000-000000000001' as p1, '10000000-0000-4000-8000-000000000002' as p2 \gset
begin;
-- numbers
select pg_temp.me(1); update cert_settings set settings='{}' where org_id=:'o';
select public.cert_settings_save(:'o','{"enabled":true,"certEnabled":true,"certPrefix":"BT-"}',null) is not null;
select pg_temp.t('first set-up is one line', (select d::text from history where k='certset' order by n desc limit 1), '{"first": true}');
select pg_temp.t('takes 1', cert_take(:'o','BT-')::text,'1');
update sessions set doc=doc||'{"certNo":"BT-0001"}' where id='PJ2';
select pg_temp.t('takes 2', cert_take(:'o','BT-')::text,'2');
update sessions set doc=doc||'{"certNo":"BT-0002"}' where id='PJ3';
select pg_temp.t('numbered line', (select string_agg(k||' '||(d->>'no'),',' order by n) from history where k='numbered'),'numbered BT-0001,numbered BT-0002');
update sessions set doc=doc||jsonb_build_object('reportAt',to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) where id='PJ3';
select pg_temp.t('made takes the numbered line''s place', (select string_agg(k,',' order by n) from history where job='PJ3' and grp='cert'),'cert');
select pg_temp.t('lowest', cert_lowest(:'o','BT-')::text,'3');
select public.cert_settings_save(:'o','{"enabled":true,"certEnabled":true,"certPrefix":"BT-"}',1) is not null;
select pg_temp.t('a lower next is lifted to 3', (select next_no::text from cert_settings where org_id=:'o'),'3');
select public.cert_settings_save(:'o','{"enabled":true,"certEnabled":true,"certPrefix":"BT-"}',50) is not null;
select pg_temp.t('raised to 50 and in History', (select d::text from history where k='certnum' order by n desc limit 1),'{"x": 3, "y": 50, "pre": "BT-"}');
select public.cert_settings_save(:'o','{"enabled":true,"certEnabled":true,"certPrefix":"BT-"}',10) is not null;
select pg_temp.t('back to 10: nothing given between', (select next_no::text from cert_settings where org_id=:'o'),'10');
update cert_settings set next_no=1 where org_id=:'o';
select pg_temp.t('forced low, still never a repeat', cert_take(:'o','BT-')::text,'3');
select pg_temp.t('…and the counter follows', (select next_no::text from cert_settings where org_id=:'o'),'4');
update cert_settings set next_no=1 where org_id=:'o';
select pg_temp.t('another prefix starts at 1', cert_take(:'o','NEW-')::text,'1');
update cert_settings set next_no=2, settings=settings||'{"certPrefix":"Y{year}-"}' where org_id=:'o';
update sessions set doc=doc||'{"certNo":"Y2020-0002"}' where id='PJ4';
select pg_temp.t('another year''s number stepped over', cert_take(:'o','Y2020-')::text,'3');
select pg_temp.t('…this year''s counter left alone', (select next_no::text from cert_settings where org_id=:'o'),'2');
update cert_settings set next_no=1 where org_id=:'o';
select pg_temp.t('an old phone, no prefix: as before', cert_take(:'o')::text,'1');
select pg_temp.me(4); select pg_temp.t('the Office may ask the lowest', cert_lowest(:'o','BT-')::text,'3');
select pg_temp.t('the Office saves the settings', (cert_settings_save(:'o','{"enabled":true,"certPrefix":"BT-","companyName":"X"}',null) is not null)::text,'true');
select pg_temp.me(3); select pg_temp.t('a Team leader may not', pg_temp.err(format('select public.cert_lowest(%L,%L)',:'o','BT-')),'ERR patgo_cert_not_allowed');
select pg_temp.t('…but takes one', cert_take(:'o','BT-')::text,'3');
select pg_temp.me(2); select pg_temp.t('an Engineer neither', pg_temp.err(format('select public.cert_take(%L,%L)',:'o','BT-')),'ERR patgo_cert_not_allowed');
select pg_temp.me(5); select pg_temp.t('nor somebody outside', pg_temp.err(format('select public.cert_lowest(%L,%L)',:'o','BT-')),'ERR patgo_cert_not_allowed');
rollback;
begin; -- combined
select pg_temp.me(1); select cert_settings_save(:'o','{"enabled":true,"certEnabled":true,"certPrefix":"BT-"}',null) is not null;
update sessions set doc=doc||'{"certNo":"BT-0001","tester":{"make":"x"}}' where id in ('EJ2'); update sessions set doc=doc||'{"tester":{"make":"x"}}' where id='TJ1';
update sessions set doc=jsonb_set(doc,'{items}',(select jsonb_agg(e||jsonb_build_object('assetNo','T'||(e->>'assetNo'))) from jsonb_array_elements(doc->'items') e)) where id='TJ1';
select combine_save(:'o',jsonb_build_array(jsonb_build_object('u',:'p2','id','EJ2'),jsonb_build_object('u','10000000-0000-4000-8000-000000000003','id','TJ1')),'BT-',4,true)->>'no' as cno \gset
select pg_temp.t('a combined one steps over it too', :'cno','BT-0002');
select pg_temp.t('numbered, not sent: in History', (select d->>'no' from history where k='numbered' and d ? 'id'),'BT-0002');
select today_counts(:'o') as c0 \gset
select pg_temp.t('c3: those two no longer need one', (:'c0'::jsonb->>'redo'),'0');
select (:'c0'::jsonb->>'cert')::int as need \gset
update combined_certs set made_at=now() where org_id=:'o';
select pg_temp.t('sent: one line', (select string_agg(k,',') from history where grp='cert' and d ? 'id'),'combined');
update sessions set doc=jsonb_set(doc,'{combined,at}',to_jsonb(to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) where id in ('EJ2','TJ1');
select pg_temp.t('c4: nothing to redo', today_counts(:'o')->>'redo','0');
select correct_job(:'p2','EJ2',:'o',jsonb_build_array(jsonb_build_object('field','name','from',(select coalesce(doc->>'name','') from sessions where id='EJ2'),'to','zz')),null) is not null;
update sessions set doc=doc||jsonb_build_object('correctedAt',to_char((now()+interval '1 min') at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) where id='EJ2';
select pg_temp.t('c4: one corrected, both to redo', today_counts(:'o')->>'redo','2');
rollback;
begin; -- today
select pg_temp.me(1); select cert_settings_save(:'o','{"enabled":true}',null) is not null;
select today_counts(:'o')->>'cert' as c1 \gset
update sessions set doc=doc||'{"date":"2025-01-05","lockedAt":"2025-01-05T10:00:00.000Z"}' where id='PJ2'; alter table sessions disable trigger user; update sessions set updated_at=now()-interval '300 days' where id='PJ2'; alter table sessions enable trigger user;
select pg_temp.t('c2: an old one still counts', today_counts(:'o')->>'cert', :'c1');
update sessions set doc=doc||'{"lockedAt":"2026-12-01T10:00:00.000Z","reportAt":"2026-12-01T11:00:00.000Z","certNo":"A1"}' where id='PJ3';
select pg_temp.t('made: one fewer', today_counts(:'o')->>'cert', (:'c1'::int-1)::text);
update sessions set doc=doc||'{"lockedAt":"2026-12-02T10:00:00.000Z"}' where id='PJ3';
select pg_temp.t('b3: locked again since: to redo', today_counts(:'o')->>'redo','1');
rollback;
begin; -- rename, retest, history
select pg_temp.me(1);
select id as acme from business_places where org_id=:'o' and kind='client' and key='acme ltd' \gset
\if :{?acme}
\else
select _places_seed(:'o');
select id as acme from business_places where org_id=:'o' and kind='client' and key='acme ltd' \gset
\endif
select pg_temp.t('before: Annexe is on the due list', (select count(*)::text from jsonb_array_elements(retest_due(:'o')->'rows') r where r->>'n'='Annexe'),'1');
select place_edit(:'o',:'acme','Acme Group');
select pg_temp.t('u7: still there after the rename', (select string_agg(r->>'c',',') from jsonb_array_elements(retest_due(:'o')->'rows') r where r->>'n'='Annexe'),'Acme Group');
select pg_temp.t('the old name is behind it', (select aka::text from business_places where id=:'acme'),'{"acme ltd"}');
select place_edit(:'o',:'acme','ACME Ltd'); select pg_temp.t('named back: its own name isn''t also an old one', (select key||' '||aka::text from business_places where id=:'acme'),'acme ltd {"acme group"}');
select pg_temp.t('a rename is a rename in History', (select string_agg(k,',') from (select k from history where grp='place' order by n desc limit 2) z),'place,place');
rollback; begin; select pg_temp.me(1);
insert into business_places(org_id,kind,name,key) values (:'o','client','Zed Limited','zed limited'),(:'o','client','Zed Ltd','zed ltd');
select id as z1 from business_places where key='zed limited' \gset
select id as z2 from business_places where key='zed ltd' \gset
savepoint a; select places_merge(:'o',:'z1',:'z2','Zed Ltd') is not null; select pg_temp.t('c14: merged, the other''s name kept', (select string_agg(k||':'||coalesce(d->>'x','')||'>'||(d->>'w'),',') from history where grp='place' and at=now()),'merged:Zed Limited>Zed Ltd');
rollback to a; select places_merge(:'o',:'z1',:'z2','Zed Limited') is not null; select pg_temp.t('merged, its own name kept', (select string_agg(k||':'||coalesce(d->>'x','')||'>'||(d->>'w'),',') from history where grp='place' and at=now()),'merged:Zed Ltd>Zed Limited');
rollback;
begin; -- planned
select pg_temp.me(4);
insert into assigned_jobs(id,org_id,job,client,site,engineer) values(gen_random_uuid(),:'o','AJ1','C','S',:'p2');
update assigned_jobs set engineer=null where job='AJ1'; update assigned_jobs set engineer='10000000-0000-4000-8000-000000000007' where job='AJ1'; update assigned_jobs set engineer='10000000-0000-4000-8000-000000000003' where job='AJ1';
select pg_temp.t('c14: planned, taken back, given, moved', (select string_agg(coalesce(d->>'fw','-')||'>'||coalesce(d->>'w','-')||coalesce(d->>'up',''),' ' order by n) from history where k='planned'),'->Eddie Marsh Eddie Marsh>-true ->Mo Khantrue Mo Khan>Tom Whitfieldtrue');
rollback;
begin; -- bin
select pg_temp.me(1); select bin_job(:'p2','EJ2',:'o') is not null; 
select pg_temp.me(4); select pg_temp.t('c12: the Office sees it', (select count(*)::text from bin_list()),'1'); select n as bn from bin_list() \gset
select pg_temp.t('…and can''t put it back', pg_temp.err(format('select public.bin_restore(%s)::text',:'bn')),'ERR patgo_bin_not_allowed'); select pg_temp.t('…nor delete it for good', pg_temp.err(format('select public.bin_forget(%s)::text',:'bn')),'ERR patgo_bin_not_allowed');
select pg_temp.me(3); select pg_temp.t('a Team leader sees nothing', (select count(*)::text from bin_list()),'0'); select pg_temp.me(2); select pg_temp.t('nor an Engineer', (select count(*)::text from bin_list()),'0'); select pg_temp.me(5); select pg_temp.t('nor anybody else', (select count(*)::text from bin_list()),'0');
select pg_temp.me(1); select pg_temp.t('the Owner puts it back', (left(pg_temp.err(format('select public.bin_restore(%s)::text',:'bn')),3)<>'ERR')::text,'true');
rollback;

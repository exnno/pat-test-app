-- V227: the error report, case by case. (c) 2026 Peter Birchley. All rights reserved.
-- After README step 1. Every line must start ok.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
begin;
insert into auth.users(id, email) values ('00000000-0000-4000-8000-00000000f227', 'f227@x.test');
update public.bin_settings set files_url = 'https://x.supabase.co/functions/v1/bin-files' where id = 1;
delete from public.faults; update public.fault_mail set mailed_at = null;
create or replace function pg_temp.ck(ok boolean, what text) returns text language sql as $$ select case when ok then 'ok ' else 'FAILED ' end || what $$;
create or replace function pg_temp.rep(r jsonb) returns text language plpgsql as $$ begin return public.fault_report(r)::text; exception when others then return sqlerrm; end $$;
select pg_temp.ck(public.faults_tick() = 'nothing new', 'nothing: no email asked for');
select pg_temp.ck(public.fault_mail_due() is null, '...and nothing to send');
set local role authenticated;
select pg_temp.ck(pg_temp.rep('{"k":"tap","m":"x"}') = 'patgo_fault_signed_out', 'signed out: refused');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000f227","role":"authenticated","email":"f227@x.test"}', true) \g /dev/null
select pg_temp.ck(pg_temp.rep(jsonb_build_object('k', 'tap', 'm', 'open-retests: boom', 'w', 'retests.js:12', 'v', 'V227', 'p', 'retests', 'tk', 3.2, 'day', current_date, 'user', 'f227@x.test',
  'd', '{"dev":"iPhone, Safari 26.1","scr":"402 × 874","email":"f227@x.test","uid":"00000000-0000-4000-8000-00000000f227"}'::jsonb)) = 'true', 'one is taken');
select pg_temp.ck(pg_temp.rep(jsonb_build_object('k', 'tap', 'm', 'open-retests: boom', 'w', 'retests.js:19', 'v', 'V228', 'p', 'retests', 'day', current_date - 3)) = 'true', 'the same, on another line of another version');
select pg_temp.ck(pg_temp.rep('{"k":"hello","m":"x"}') = 'false', 'a kind there isn''t: not kept');
select pg_temp.ck(pg_temp.rep('{"k":"tap","m":"  "}') = 'false', 'no words: not kept');
select pg_temp.ck(pg_temp.rep('{"k":"tap","m":"odd","w":"<b>x</b>","v":"zz","p":"a b","tk":"lots","day":"yesterday-ish","d":[1]}') = 'true', 'nonsense beside good words: taken');
select pg_temp.ck(pg_temp.rep('{"k":"tap","m":"to a@b.co now","day":"1999-01-01"}') = 'true', 'an old day');
select pg_temp.ck(pg_temp.rep('"text"') = 'false' and pg_temp.rep('[]') = 'false', 'not even an object');
reset role;
select pg_temp.ck((select n = 2 and first_on = current_date - 3 and last_on = current_date and first_v = 'V227' and last_v = 'V228' and place = 'retests.js:19' from public.faults where words = 'open-retests: boom'), 'counted as one fault, twice');
select pg_temp.ck((select count(*) = 1 from public.fault_seen where took = 3.2 and page = 'retests' and d = '{"dev":"iPhone, Safari 26.1","scr":"402 × 874"}'), 'the device kept, and nothing it wasn''t asked for');
select pg_temp.ck(not exists (select 1 from public.fault_seen x where x::text ~ 'f227') and not exists (select 1 from public.faults x where x::text ~ 'f227'), 'nothing anywhere says who');
select pg_temp.ck((select s.v = '' and s.page = '' and s.took is null and s.on_day = current_date and s.d = '{}' and f.place = '' from public.fault_seen s join public.faults f using (sig) where f.words = 'odd'), 'the nonsense is dropped');
select pg_temp.ck((select words = 'to … now' and last_on = current_date from public.faults where words like 'to %'), 'an address taken out; a day too long ago is today');
select pg_temp.ck(public.faults_tick() = 'asked', 'something new: the email is asked for');
select set_config('t.due', public.fault_mail_due()::text, false) \g /dev/null
select pg_temp.ck(jsonb_array_length(current_setting('t.due')::jsonb -> 'faults') = 3 and current_setting('t.due')::jsonb ->> 'to' = 'hello@patgo.co.uk', 'all three, to the right address');
select pg_temp.ck(current_setting('t.due')::jsonb -> 'faults' -> 0 ->> 'n' = '2' and current_setting('t.due')::jsonb -> 'faults' -> 0 -> 'devices' = '["iPhone, Safari 26.1"]', 'the most reported first, with its devices');
select pg_temp.ck(public.fault_mail_due() is null, 'asked again at once: nothing, one an hour');
select public.fault_mail_done(array(select sig from public.faults), false, 'email 500') \g /dev/null
select pg_temp.ck((select count(*) = 3 from public.faults where not told), 'it didn''t go: still to be told');
update public.fault_mail set mailed_at = now() - interval '61 minutes';
select pg_temp.ck(public.fault_mail_due() is not null, 'an hour later it is tried again');
select public.fault_mail_done(array(select sig from public.faults), true, 'sent') \g /dev/null
update public.fault_mail set mailed_at = null;
select pg_temp.ck(public.fault_mail_due() is null and public.faults_tick() = 'nothing new', 'told: never emailed again');
set local role authenticated;
select pg_temp.rep(jsonb_build_object('k', 'tap', 'm', 'open-retests: boom', 'w', 'retests.js:19', 'v', 'V228')) \g /dev/null
reset role;
select pg_temp.ck((select n = 3 and told from public.faults where words = 'open-retests: boom'), 'again: counted, not emailed');
update public.fault_seen set on_day = current_date - 91; update public.faults set last_on = current_date - 91 where words = 'odd';
select public.faults_tick() \g /dev/null
select pg_temp.ck(not exists (select 1 from public.fault_seen) and (select count(*) = 2 from public.faults), '90 days: the reports go, and a fault not seen since');
set local role authenticated;
select count(pg_temp.rep(jsonb_build_object('k', 'tap', 'm', 'flood', 'day', current_date))) from generate_series(1, 520) \g /dev/null
select count(pg_temp.rep(jsonb_build_object('k', 'tap', 'm', 'kind ' || g))) from generate_series(1, 150) g \g /dev/null
reset role;
select pg_temp.ck((select count(*) = 500 from public.fault_seen) and (select n = 520 from public.faults where words = 'flood'), 'a flood: 500 kept, the rest only counted');
select pg_temp.ck((select count(*) <= 101 from public.faults), '...and no more than 100 new kinds a day');
rollback;

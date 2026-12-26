-- PATGo test rig — V217's five faults, case by case. (c) 2026 Peter Birchley. All rights reserved.
-- On a database made by README step 1. Every line it prints must start ok. Nothing is kept.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function pg_temp.me(who int) returns void language sql as $$
  select set_config('request.jwt.claims', case when who = 0 then '' else json_build_object('sub', '10000000-0000-4000-8000-00000000000' || who, 'role', 'authenticated')::text end, false) $$;
create or replace function pg_temp.u(who int) returns uuid language sql as $$ select ('10000000-0000-4000-8000-00000000000' || who)::uuid $$;
create or replace function pg_temp.bad(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return coalesce(r, '(null)'); exception when others then return 'ERR ' || sqlerrm; end $$;
create or replace function pg_temp.t(what text, got text, want text) returns text language sql as $$
  select case when got is not distinct from want then 'ok   ' else 'BAD  ' end || what || case when got is not distinct from want then '' else '   got ' || coalesce(got, '(null)') || '   want ' || coalesce(want, '(null)') end $$;
begin;
select m.org_id as o from public.memberships m where m.user_id = pg_temp.u(1) and m.role = 'owner' \gset
select m.org_id as sam from public.memberships m where m.user_id = pg_temp.u(5) and m.role = 'owner' \gset
insert into public.memberships (org_id, user_id, role, name) values (:'o', pg_temp.u(2), 'engineer', 'Eddie'), (:'o', pg_temp.u(3), 'team_leader', 'Tom'), (:'o', pg_temp.u(4), 'office', 'Una') \g /dev/null
update public.organisations set plan = 'comped' where id in (:'o', :'sam') \g /dev/null
delete from public.business_places where org_id = :'o' \g /dev/null
create or replace function pg_temp.job(who int, o uuid, id text, site text, asset text, more jsonb default '{}') returns void language sql as $$
  insert into public.sessions (user_id, id, org_id, doc, last_modified) values (pg_temp.u(who), id, o,
    jsonb_build_object('id', id, 'name', 'J', 'site', site, 'date', to_char(now(), 'YYYY-MM-DD'), 'locked', true, 'lockedAt', '2026-01-01T10:00:00.000Z', 'clientId', '', 'siteId', '',
      'tester', '{"make":"Seaward","model":"X"}'::jsonb, 'items', jsonb_build_array(jsonb_build_object('id', 'i1', 'assetNo', asset, 'result', 'pass'))) || more, now()) $$;
create or replace function pg_temp.at_site(o uuid, job text) returns text language sql as $$
  select coalesce(c.name || ' > ', '') || p.name from public._retest_links(o) l left join public.business_places p on p.id::text = l.site left join public.business_places c on c.id = p.client_id where l.job = $2 $$;
create or replace function pg_temp.site(o uuid, n text) returns uuid language sql as $$ select id from public.business_places where org_id = o and kind = 'site' and name = n order by added_at limit 1 $$;
select pg_temp.me(1) \g /dev/null

-- 1. certificate numbers
select public.cert_settings_save(:'o', '{"enabled":true,"certEnabled":true,"certPrefix":"Y{year}-"}', 2) \g /dev/null
select pg_temp.job(1, :'o', 'N1', 'Yard', 'n1', '{"certNo":"Y2020-0002"}') \g /dev/null
select pg_temp.t('an earlier year''s job: the used number is stepped over', public.cert_take(:'o', 'Y2020-')::text, '3');
select pg_temp.t('a second at the same moment gets its own', public.cert_take(:'o', 'Y2020-')::text, '4');
select pg_temp.t('and a third', public.cert_take(:'o', 'Y2020-')::text, '5');
select pg_temp.t('another year isn''t held up by it', public.cert_take(:'o', 'Y2019-')::text, '2');
select pg_temp.t('the lowest free one knows them too', public.cert_lowest(:'o', 'Y2020-')::text, '6');
select pg_temp.t('this year goes on from the counter', public.cert_take(:'o', 'Y' || to_char(now(), 'YYYY') || '-')::text, '3');

-- 2. two names for one place
select pg_temp.me(1) \g /dev/null
select public.place_add(:'o', 'Acme', 'HQ') \g /dev/null
select public.place_add(:'o', 'Acme Ltd', 'Head Office') \g /dev/null
select pg_temp.job(2, :'o', 'A1', 'Acme — HQ', '1') \g /dev/null
select pg_temp.job(3, :'o', 'A2', 'Acme Ltd — Head Office', '2') \g /dev/null
select pg_temp.job(3, :'o', 'A3', 'Other — HQ', '3') \g /dev/null
select pg_temp.me(2) \g /dev/null
select pg_temp.t('before a merge they are two places', jsonb_array_length(public.site_also(:'o', 'A1') -> 'rows')::text, '0');
select pg_temp.me(1) \g /dev/null
select public.places_merge(:'o', (select id from public.business_places where org_id = :'o' and kind = 'client' and key = 'acme'), (select id from public.business_places where org_id = :'o' and kind = 'client' and key = 'acme ltd'), 'Acme') \g /dev/null
select public.places_merge(:'o', pg_temp.site(:'o', 'HQ'), pg_temp.site(:'o', 'Head Office'), 'HQ') \g /dev/null
select pg_temp.me(2) \g /dev/null
select pg_temp.t('Also here: the teammate under the other name', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(public.site_also(:'o', 'A1') -> 'rows') r), 'A2');
select pg_temp.t('…and their job opens', (public.site_also_job(:'o', 'A1', pg_temp.u(3), 'A2') -> 'doc' ->> 'id'), 'A2');
select pg_temp.t('…another client''s HQ doesn''t', pg_temp.bad(format('select public.site_also_job(%L, ''A1'', %L, ''A3'')', :'o', pg_temp.u(3))), 'ERR patgo_also_gone');
select pg_temp.me(3) \g /dev/null
select pg_temp.t('…and the other way round', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(public.site_also(:'o', 'A2') -> 'rows') r), 'A1');
select public.assign_save(:'o', gen_random_uuid(), null, jsonb_build_object('u', pg_temp.u(3), 'c', 'Acme', 's', 'Head Office')) \g /dev/null
select pg_temp.me(2) \g /dev/null
select pg_temp.t('a job planned under a mixed name is there too', jsonb_array_length(public.site_also(:'o', 'A1') -> 'plans')::text, '1');
select pg_temp.me(4) \g /dev/null
select pg_temp.t('the combined certificate lists both', (select string_agg(r ->> 'id' || coalesce(' as ' || (r ->> 'other'), ''), ', ' order by r ->> 'id') from jsonb_array_elements(public.combine_list(pg_temp.u(2), 'A1', :'o') -> 'rows') r), 'A1, A2 as Acme Ltd — Head Office');
select public.combine_save(:'o', jsonb_build_array(jsonb_build_object('u', pg_temp.u(3), 'id', 'A2'), jsonb_build_object('u', pg_temp.u(2), 'id', 'A1')), 'C-', 4, true) as c \gset
select pg_temp.t('…and makes one, under the list''s name', (:'c'::jsonb) ->> 'site', 'Acme — HQ');
select pg_temp.t('…kept so on the Certificates page', (select site from public.combined_certs where id = ((:'c'::jsonb) ->> 'id')::uuid), 'Acme — HQ');
select pg_temp.t('a job somewhere else is still refused', pg_temp.bad(format('select public.combine_save(%L, %L, ''C-'', 4, true)', :'o', jsonb_build_array(jsonb_build_object('u', pg_temp.u(2), 'id', 'A1'), jsonb_build_object('u', pg_temp.u(3), 'id', 'A3')))), 'ERR patgo_combine_site:2');
select pg_temp.job(2, :'o', 'A4', 'Acme Ltd — Head Office', '4') \g /dev/null
select public.combine_save(:'o', jsonb_build_array(jsonb_build_object('u', pg_temp.u(3), 'id', 'A2'), jsonb_build_object('u', pg_temp.u(2), 'id', 'A4')), 'C-', 4, true) as c \gset
select pg_temp.t('jobs that all say the same name print it, as before', (:'c'::jsonb) ->> 'site', 'Acme Ltd — Head Office');
select pg_temp.me(1) \g /dev/null
insert into public.business_places (org_id, kind, client_id, name, key) select :'o', 'site', c.id, 'Head Office', 'head office' from public.business_places c where c.org_id = :'o' and c.kind = 'client' and c.key = 'acme' \g /dev/null
select pg_temp.me(2) \g /dev/null
select pg_temp.t('a name another site has as its own is that site''s', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(public.site_also(:'o', 'A1') -> 'rows') r), null);
delete from public.business_places where org_id = :'o' and key = 'head office' \g /dev/null
select pg_temp.job(2, :'o', 'P1', 'Acme', 'p1') \g /dev/null
select pg_temp.job(3, :'o', 'P2', 'Acme Ltd', 'p2') \g /dev/null
select pg_temp.t('a job for a client alone, by its other name', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(public.site_also(:'o', 'P1') -> 'rows') r), 'P2');

-- 3. a corrected site
select pg_temp.me(1) \g /dev/null
select public.place_add(:'o', 'Bolt', 'Unit 1') \g /dev/null
select public.place_add(:'o', 'Bolt', 'Unit 2') \g /dev/null
select pg_temp.job(2, :'o', 'B1', 'Bolt — Unit 1', 'b1', jsonb_build_object('siteId', pg_temp.site(:'o', 'Unit 1'), 'clientId', (select id from public.business_places where org_id = :'o' and key = 'bolt'))) \g /dev/null
select pg_temp.me(4) \g /dev/null
select public.correct_job(pg_temp.u(2), 'B1', :'o', '[{"field":"site","from":"Bolt — Unit 1","to":"Bolt — Unit 2"}]') -> 'doc' as d \gset
select pg_temp.t('corrected: linked to the right site', (:'d'::jsonb) ->> 'siteId', pg_temp.site(:'o', 'Unit 2')::text);
select pg_temp.t('…so its retest is that site''s', pg_temp.at_site(:'o', 'B1'), 'Bolt > Unit 2');
select pg_temp.t('…where it was linked is kept with the change', (:'d'::jsonb) #>> '{corrections,0,changes,0,l,s}', pg_temp.site(:'o', 'Unit 1')::text);
select pg_temp.t('…History says it as before', (select d -> 'c' -> 0 ->> 'y' from public.history where job = 'B1' and k = 'corrected'), 'Bolt — Unit 2');
select public.correct_job(pg_temp.u(2), 'B1', :'o', '[{"field":"site","from":"Bolt — Unit 2","to":"Bolt — Unit 9"}]') -> 'doc' as d \gset
select pg_temp.t('a site not on the list yet is put on it', pg_temp.at_site(:'o', 'B1'), 'Bolt > Unit 9');
select public.correct_job(pg_temp.u(2), 'B1', :'o', '[{"field":"site","from":"Bolt — Unit 9","to":"Bolt"}]') -> 'doc' as d \gset
select pg_temp.t('a client alone: the client, and no site', ((:'d'::jsonb) ->> 'siteId') || '|' || (select name from public.business_places where id::text = (:'d'::jsonb) ->> 'clientId'), '|Bolt');
select pg_temp.t('…and no made-up site', (select count(*)::text from public.business_places where org_id = :'o' and kind = 'site' and key = 'bolt'), '0');
select public.correct_job(pg_temp.u(2), 'B1', :'o', '[{"field":"name","from":"J","to":"K"}]') -> 'doc' as d \gset
select pg_temp.t('another correction leaves the link alone', ((:'d'::jsonb) #> '{corrections,3,changes,0,l}')::text, null);
select pg_temp.me(2) \g /dev/null
select pg_temp.t('an engineer still can''t correct', left(pg_temp.bad(format('select public.correct_job(%L, ''A2'', %L, ''[{"field":"site","from":"x","to":"y"}]'')', pg_temp.u(3), :'o')), 30), 'ERR patgo_correct_not_allowed');
select pg_temp.me(5) \g /dev/null
select pg_temp.job(5, :'sam', 'S1', 'Old — Shed', 's1', '{"siteId":"site_a","clientId":"client_a"}') \g /dev/null
select public.correct_job(pg_temp.u(5), 'S1', :'sam', '[{"field":"site","from":"Old — Shed","to":"New — Shed"}]') -> 'doc' as d \gset
select pg_temp.t('no shared list: the old link goes, nothing is added', ((:'d'::jsonb) ->> 'siteId') || '|' || (select count(*) from public.business_places where org_id = :'sam'), '|0');

-- 4. a site moved to another client
select pg_temp.me(1) \g /dev/null
select public.place_add(:'o', 'Crane', 'Depot') \g /dev/null
select public.place_add(:'o', 'Dover', 'Office') \g /dev/null
select pg_temp.job(2, :'o', 'C1', 'Crane — Depot', 'c1') \g /dev/null
select public.place_edit(:'o', pg_temp.site(:'o', 'Depot'), 'Depot', (select id from public.business_places where org_id = :'o' and key = 'dover')) \g /dev/null
select pg_temp.t('moved: its older job still finds it', pg_temp.at_site(:'o', 'C1'), 'Dover > Depot');
select pg_temp.t('…so its retest is still listed', (select r ->> 'c' from jsonb_array_elements(public.retest_due(:'o') -> 'rows') r where r ->> 'n' = 'Depot'), 'Dover');
select pg_temp.job(3, :'o', 'C2', 'Dover — Depot', 'c2') \g /dev/null
select pg_temp.t('…and goes on one certificate with a newer one', (select count(*)::text from jsonb_array_elements(public.combine_list(pg_temp.u(3), 'C2', :'o') -> 'rows')), '2');
select pg_temp.t('…the phones hear of it', (select r -> 'un' from jsonb_array_elements(public.business_places()) r where r ->> 'n' = 'Depot')::text, '["crane"]');
select public.place_details(:'o', (select id from public.business_places where org_id = :'o' and key = 'dover'), '{"x":"no"}', '{}') \g /dev/null
select (public.today_counts(:'o') ->> 'cert')::int as n \gset
select pg_temp.job(2, :'o', 'C3', 'Crane — Depot', 'c3') \g /dev/null
select pg_temp.t('…and its new client''s No certificates covers it', ((public.today_counts(:'o') ->> 'cert')::int - :n)::text, '0');
select public.place_add(:'o', 'Crane', 'Depot') \g /dev/null
select pg_temp.t('a new job typed the old way is a site of its own', pg_temp.at_site(:'o', 'C1'), 'Crane > Depot');
delete from public.business_places p using public.business_places c where p.client_id = c.id and p.org_id = :'o' and p.key = 'depot' and c.key = 'crane' \g /dev/null
select public.place_edit(:'o', pg_temp.site(:'o', 'Depot'), 'Depot', (select id from public.business_places where org_id = :'o' and key = 'crane')) \g /dev/null
select pg_temp.t('moved back: only the other one is behind it', (select under::text from public.business_places where org_id = :'o' and key = 'depot'), '{dover}');
select pg_temp.t('…both its jobs are its own', pg_temp.at_site(:'o', 'C1') || ', ' || pg_temp.at_site(:'o', 'C2'), 'Crane > Depot, Crane > Depot');
select public.place_edit(:'o', pg_temp.site(:'o', 'Depot'), 'The Depot', null) \g /dev/null
select pg_temp.t('renamed and left with no client in one go', pg_temp.at_site(:'o', 'C1'), 'The Depot');
select public.place_edit(:'o', pg_temp.site(:'o', 'The Depot'), 'The Depot', (select id from public.business_places where org_id = :'o' and key = 'dover')) \g /dev/null
select public.places_merge(:'o', pg_temp.site(:'o', 'Office'), pg_temp.site(:'o', 'The Depot'), 'Office') \g /dev/null
select pg_temp.t('merged after a move: still found', pg_temp.at_site(:'o', 'C1'), 'Dover > Office');

-- 5. certificates switched off
select pg_temp.me(3) \g /dev/null
select pg_temp.t('certificates on: a Team leader is told nothing', (:'o' = any(public.business_certs_off()))::text, 'false');
update public.cert_settings set settings = settings || '{"enabled":false}' where org_id = :'o' \g /dev/null
select pg_temp.t('switched off: told', (:'o' = any(public.business_certs_off()))::text, 'true');
select pg_temp.t('…as Today counts them', public.today_counts(:'o') ->> 'cert', '0');
select pg_temp.me(4) \g /dev/null
select pg_temp.t('…the Office too', (:'o' = any(public.business_certs_off()))::text, 'true');
select pg_temp.me(2) \g /dev/null
select pg_temp.t('…an Engineer isn''t', (:'o' = any(public.business_certs_off()))::text, 'false');
select pg_temp.me(0) \g /dev/null
select pg_temp.t('…nor anybody signed out', public.business_certs_off()::text, '{}');

-- 6. the two rules still say what they said
select pg_temp.me(2) \g /dev/null
set local role authenticated;
select pg_temp.t('a person reads their own profile only', (select count(*)::text from public.profiles), '1');
reset role;
rollback;

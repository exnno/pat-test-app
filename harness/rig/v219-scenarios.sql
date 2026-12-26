-- V219: a new team's client list starts by itself. Run by psql on a throwaway database with stub.sql,
-- schema.sql and people.sql in it. Every line says ok. (c) 2026 Peter Birchley. All rights reserved.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(n text, b boolean) returns text language sql as $$ select case when b then 'ok   ' else 'WRONG ' end || n $$;
create or replace function pg_temp.u(k integer) returns uuid language sql immutable as $$ select ('10000000-0000-4000-8000-0000000000' || lpad(k::text, 2, '0'))::uuid $$;
create or replace function pg_temp.names(o uuid) returns text language sql stable as $$
  select coalesce(string_agg(p.kind || ':' || coalesce(c.name || '/', '') || p.name, ', ' order by p.kind, coalesce(c.name, ''), p.name), '') from public.business_places p left join public.business_places c on c.id = p.client_id where p.org_id = o $$;
create or replace function pg_temp.job(who uuid, o uuid, i text, site text, extra jsonb default '{}') returns void language sql as $$
  insert into public.sessions (user_id, id, org_id, doc, last_modified) values (who, i, o, jsonb_build_object('id', i, 'site', site, 'date', '2026-12-20', 'locked', true, 'lockedAt', '2026-12-20T10:00:00.000Z', 'items', '[{"id": "a", "assetNo": "1", "itemType": "Kettle", "result": "pass"}]'::jsonb) || extra, now()) $$;
begin;
select m.org_id as o from public.memberships m where m.user_id = pg_temp.u(1) and m.role = 'owner' \gset
select m.org_id as solo from public.memberships m where m.user_id = pg_temp.u(5) and m.role = 'owner' \gset
delete from public.business_places where org_id in (:'o', :'solo'); delete from public.history; delete from public.sessions;
delete from public.memberships where org_id = :'o' and role <> 'owner';
insert into public.memberships (org_id, user_id, role) values (:'o', pg_temp.u(2), 'engineer');
select pg_temp.ok('a team with no jobs: no list yet', pg_temp.names(:'o') = '');
select pg_temp.job(pg_temp.u(2), :'o', 'A1', 'Alpha Ltd — North Road');
select pg_temp.ok('an engineer’s first job starts it: ' || pg_temp.names(:'o'), pg_temp.names(:'o') = 'client:Alpha Ltd, site:Alpha Ltd/North Road');
select pg_temp.job(pg_temp.u(2), :'o', 'A2', 'Beta Ltd — South Road'); select pg_temp.job(pg_temp.u(2), :'o', 'A3', 'alpha  LTD — north road');
select pg_temp.ok('more sent before the phone knew: each goes on, the same one once: ' || pg_temp.names(:'o'), pg_temp.names(:'o') = 'client:Alpha Ltd, client:Beta Ltd, site:Alpha Ltd/North Road, site:Beta Ltd/South Road');
select pg_temp.job(pg_temp.u(2), :'o', 'A4', 'Loose Site'); select pg_temp.job(pg_temp.u(2), :'o', 'A5', 'Gamma', '{"clientId": "client_x"}');
select pg_temp.ok('one name: a site, or a client when that is what was typed', pg_temp.names(:'o') like '%client:Gamma%' and pg_temp.names(:'o') like '%site:Loose Site%' and pg_temp.names(:'o') not like '%site:Gamma%');
select pg_temp.job(pg_temp.u(2), :'o', 'A6', 'Gamma'); select pg_temp.ok('…and a job for a client that is there makes no site', pg_temp.names(:'o') not like '%site:Gamma%');
select count(*) as n from public.business_places where org_id = :'o' \gset
update public.sessions set doc = doc || '{"notes": "x"}', last_modified = now() where id = 'A1'; select pg_temp.ok('an ordinary save changes nothing', (select count(*) from public.business_places where org_id = :'o') = :n);
update public.sessions set doc = doc || '{"site": "Alpha Ltd — Annexe"}', last_modified = now() where id = 'A3'; select pg_temp.ok('a site changed in Job settings goes on', pg_temp.names(:'o') like '%Alpha Ltd/Annexe%');
select pg_temp.job(pg_temp.u(2), :'o', 'A7', 'Delta — Yard', '{"clientId": "aaaaaaaa-0000-4000-8000-000000000001", "siteId": "aaaaaaaa-0000-4000-8000-000000000002"}');
select pg_temp.ok('the ids the phone gave them are kept', (select count(*) from public.business_places where id in ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002')) = 2);
select pg_temp.job(pg_temp.u(2), :'o', 'A8', 'Echo — ' || repeat('x', 400)); select pg_temp.ok('a name far too long: the job still arrives', exists (select 1 from public.sessions where id = 'A8'));
select pg_temp.job(pg_temp.u(2), :'o', 'A9', ' — '); select pg_temp.ok('nothing but a dash: the job arrives', exists (select 1 from public.sessions where id = 'A9'));
-- renamed, moved, merged
update public.business_places set name = 'Alpha Group', key = public._place_key('Alpha Group'), aka = array['alpha ltd'] where org_id = :'o' and kind = 'client' and name = 'Alpha Ltd';
select pg_temp.job(pg_temp.u(2), :'o', 'B1', 'Alpha Ltd — North Road'); select pg_temp.ok('a client renamed since: found by its old name', pg_temp.names(:'o') not like '%Alpha Ltd%');
update public.business_places set client_id = (select id from public.business_places where org_id = :'o' and name = 'Beta Ltd'), under = array['alpha ltd', 'alpha group'] where org_id = :'o' and name = 'North Road';
select pg_temp.job(pg_temp.u(2), :'o', 'B4', 'Alpha Ltd — North Road'); select pg_temp.ok('a site moved to another client: its old line makes no second one', (select count(*) from public.business_places where org_id = :'o' and name = 'North Road') = 1);
-- a full list
insert into public.business_places (org_id, kind, name, key) select :'o', 'site', 'Full ' || g, public._place_key('Full ' || g) from generate_series(1, 5000) g;
select pg_temp.job(pg_temp.u(2), :'o', 'B5', 'Zed — Late'); select pg_temp.ok('a full list: the job still arrives, its place left off', exists (select 1 from public.sessions where id = 'B5') and pg_temp.names(:'o') not like '%Zed%');
-- emptied on purpose
delete from public.business_places where org_id = :'o'; select pg_temp.ok('its removal is in History', exists (select 1 from public.history where org_id = :'o' and k = 'place_gone'));
select pg_temp.job(pg_temp.u(2), :'o', 'B2', 'Fox — Den'); select pg_temp.ok('a list somebody emptied: only the new place, not every old one: ' || pg_temp.names(:'o'), pg_temp.names(:'o') = 'client:Fox, site:Fox/Den');
-- who it is not for
select pg_temp.job(pg_temp.u(5), :'solo', 'S1', 'Solo Co — Shop'); select pg_temp.ok('a business of one keeps its own list', pg_temp.names(:'solo') = '');
select pg_temp.job(pg_temp.u(2), :'o', 'B3', 'Gone — Site', '{}'); update public.sessions set deleted = true where id = 'B3'; delete from public.business_places where org_id = :'o' and name in ('Site', 'Gone');
update public.sessions set last_modified = now(), doc = doc || '{"notes": "y"}' where id = 'B3'; select pg_temp.ok('a deleted job puts nothing back', pg_temp.names(:'o') not like '%Gone%');
-- Retests: what the Owner saw empty
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(1)::text, true);
select pg_temp.ok('Retests has the site', public.retest_due(:'o')::text like '%Den%');
rollback;

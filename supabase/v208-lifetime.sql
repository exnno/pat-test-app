-- PATGo cloud — V208: lifetime stats follow the account
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before the V208 app files go up: Dashboard → SQL Editor →
-- New query → paste this whole file → Run. If the editor asks about RLS, choose "Run without
-- RLS" (the file switches it on for its own two tables). Safe to run again. A new project gets
-- the same from schema.sql (its last section).
--
-- No job, setting or photo is changed. The result is a short table of checks. Every row must
-- say PASS.

do $need$
begin
  if to_regprocedure('public.cert_lowest(uuid, text)') is null then
    raise exception 'Run supabase/v206-full-test.sql first';
  end if;
end $need$;

-- ================================================================ V208
-- Lifetime stats follow the account. KEEP IN STEP with supabase/v208-lifetime.sql (the same,
-- plus self-checks M1–M7). Kept in step by harness 155.
--
-- Round R113 (24 Dec, Peter: 1A 2A 3A 4A 5A 6B). "Your lifetime of testing across PATGo on any
-- device": what a person logged themselves, for any business (3A), seen by nobody else (5A).
--
--   tested_jobs    one small line a job, written by the database whenever the job arrives or
--       changes. A job that is deleted keeps its line, so its items still count (2A); one put
--       back just goes on using the same line, so it can never count twice. No names, sites,
--       notes or asset numbers: only how many, in which month, of what kind.
--   tested_before  what a device had counted from jobs deleted before V208: the largest one
--       device can show, never added together (1A).
--
-- An IMPORTED item doesn't count (6B): `imp` on the item (from V208), or, for older files, an
-- item with no time on it in a job still called "Imported: …".
-- A COPY (a duplicated job's item, `copyOf`) is the same test as its original (V102): it counts
-- only when the original was never here, and once however many copies there are.
create table if not exists public.tested_jobs (
  user_id  uuid not null references auth.users(id) on delete cascade,
  id       text not null,
  n        integer not null default 0,
  f        integer not null default 0,
  m        jsonb not null default '{}'::jsonb,    -- {"2026-12": [items, fails]}
  t        jsonb not null default '{}'::jsonb,    -- {"Kettle": 12}
  ks       bigint[] not null default '{}',        -- its own items, as numbers: what a copy is a copy of
  cp       jsonb not null default '[]'::jsonb,    -- its copies: [{k, f, m, t}]
  primary key (user_id, id)
);
create table if not exists public.tested_before (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  n        integer not null default 0,
  f        integer not null default 0,
  t        jsonb not null default '{}'::jsonb,
  at       timestamptz not null default now()
);
alter table public.tested_jobs enable row level security;
alter table public.tested_before enable row level security;
revoke all on public.tested_jobs, public.tested_before from anon, authenticated;

-- The UK month an item was logged in; one from before every item carried a time goes by its
-- job's date. '' when neither can be read.
create or replace function public._tested_month(ts text, d text)
returns text language plpgsql stable set search_path = '' as $$
begin
  if public._today_text(ts) <> '' then
    begin
      return to_char(ts::timestamptz at time zone 'Europe/London', 'YYYY-MM');
    exception when others then null;
    end;
  end if;
  return case when d ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-' then left(d, 7) else '' end;
end;
$$;

-- One job's line, worked out from the job.
create or replace function public._tested_tally(doc jsonb, out n integer, out f integer, out m jsonb, out t jsonb, out ks bigint[], out cp jsonb)
language sql stable set search_path = '' as $$
  with i as (
    select hashtextextended(case when coalesce(it ->> 'copyOf', '') <> '' then it ->> 'copyOf' else it ->> 'id' end, 0) as k,
           coalesce(it ->> 'copyOf', '') <> '' as copy,
           coalesce(it ->> 'id', '') <> '' as named,
           coalesce(it ->> 'imp', '') = 'true'
             or (public._today_text(it ->> 'ts') = '' and coalesce(doc ->> 'name', '') like 'Imported: %') as imp,
           it ->> 'result' = 'fail' as bad,
           public._tested_month(it ->> 'ts', doc ->> 'date') as mo,
           left(btrim(coalesce(it ->> 'itemType', '')), 100) as ty
      from jsonb_array_elements(case when jsonb_typeof(doc -> 'items') = 'array' and coalesce(doc ->> 'isExample', '') <> 'true'
                                     then doc -> 'items' else '[]'::jsonb end) it
     where jsonb_typeof(it) = 'object'
  ), own as (select * from i where not copy and not imp)
  select (select count(*)::int from own),
         (select count(*)::int from own where bad),
         (select coalesce(jsonb_object_agg(q.mo, jsonb_build_array(q.a, q.b)), '{}'::jsonb)
            from (select mo, count(*) as a, count(*) filter (where bad) as b from own where mo <> '' group by mo) q),
         (select coalesce(jsonb_object_agg(q.ty, q.a), '{}'::jsonb)
            from (select ty, count(*) as a from own where ty <> '' group by ty) q),
         -- an imported item is listed too, so a copy of it isn't taken for a test
         (select coalesce(array_agg(k), '{}') from i where not copy and named),
         (select coalesce(jsonb_agg(jsonb_build_object('k', k::text, 'f', coalesce(bad, false), 'm', mo, 't', ty)), '[]'::jsonb) from i where copy and not imp)
$$;

create or replace function public._tested_put(u uuid, job text, doc jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.tested_jobs as x (user_id, id, n, f, m, t, ks, cp)
  select u, job, q.n, q.f, q.m, q.t, q.ks, q.cp from public._tested_tally(doc) q
  on conflict (user_id, id) do update
    set n = excluded.n, f = excluded.f, m = excluded.m, t = excluded.t, ks = excluded.ks, cp = excluded.cp
$$;

-- ⚠ Runs on every job a phone sends. A fault in it is a warning in the log, never a refused
-- job. A deleted job is left exactly as it was last counted.
create or replace function public.tested_note()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'sessions' then
    if (to_jsonb(new) -> 'deleted') = 'true'::jsonb then return null; end if;
    if tg_op = 'UPDATE' and old.doc is not distinct from new.doc then return null; end if;
  elsif new.doc is null or new.restored_at is not null then return null;   -- emptied, or no longer the job
  end if;
  begin
    perform public._tested_put(new.user_id, new.id, new.doc);
  exception when others then
    raise warning 'patgo tested_note: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists tested_note on public.sessions;
create trigger tested_note after insert or update of doc, deleted on public.sessions
  for each row execute function public.tested_note();
-- Work a phone hadn't sent when its job was deleted lands in Recently deleted (V172): it counts.
drop trigger if exists tested_note on public.job_bin;
create trigger tested_note after insert or update of doc on public.job_bin
  for each row execute function public.tested_note();

-- tested_mine() → {month, n, f, mn, mf, yn, yf, old, t: [[kind, how many] × 5]}
--   the caller's own, and only theirs. About 200 bytes.
create or replace function public.tested_mine()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); mon text; a record; c record; b record; ty jsonb;
begin
  if me is null then raise exception 'patgo_tested_signed_out'; end if;
  mon := to_char(now() at time zone 'Europe/London', 'YYYY-MM');
  select coalesce(sum(x.n), 0)::int as n, coalesce(sum(x.f), 0)::int as f,
         coalesce(sum((x.m -> mon ->> 0)::int), 0)::int as mn, coalesce(sum((x.m -> mon ->> 1)::int), 0)::int as mf,
         coalesce(bool_or(x.cp <> '[]'::jsonb), false) as cps into a
    from public.tested_jobs x where x.user_id = me;
  select coalesce(sum((e.value ->> 0)::int), 0)::int as yn, coalesce(sum((e.value ->> 1)::int), 0)::int as yf into b
    from public.tested_jobs x cross join lateral jsonb_each(x.m) e
   where x.user_id = me and left(e.key, 4) = left(mon, 4);
  -- the copies whose original was never here, once each (nothing is unpacked when there are none)
  with own as (select distinct unnest(x.ks) as k from public.tested_jobs x where a.cps and x.user_id = me),
       cps as (select distinct on (y.k) y.k, y.f, y.m, y.t
                 from public.tested_jobs x cross join lateral jsonb_to_recordset(x.cp) as y(k bigint, f boolean, m text, t text)
                where a.cps and x.user_id = me and not exists (select 1 from own where own.k = y.k)
                order by y.k, x.id)
  select count(*)::int as n, (count(*) filter (where q.f))::int as f,
         (count(*) filter (where q.m = mon))::int as mn, (count(*) filter (where q.m = mon and q.f))::int as mf,
         (count(*) filter (where left(q.m, 4) = left(mon, 4)))::int as yn, (count(*) filter (where left(q.m, 4) = left(mon, 4) and q.f))::int as yf,
         coalesce(jsonb_agg(q.t) filter (where q.t <> ''), '[]'::jsonb) as t into c
    from cps q;
  select coalesce(jsonb_agg(jsonb_build_array(q.k, q.v) order by q.v desc, q.k), '[]'::jsonb) into ty from (
    select z.k, sum(z.v)::int as v from (
      select e.key as k, (e.value)::int as v from public.tested_jobs x cross join lateral jsonb_each_text(x.t) e where x.user_id = me
      union all select e.key, (e.value)::int from public.tested_before x cross join lateral jsonb_each_text(x.t) e where x.user_id = me
      union all select e.value, 1 from jsonb_array_elements_text(c.t) e) z
    group by z.k order by v desc, z.k limit 5) q;
  return (select jsonb_build_object('month', mon, 'n', a.n + c.n + coalesce(o.n, 0), 'f', a.f + c.f + coalesce(o.f, 0),
            'mn', a.mn + c.mn, 'mf', a.mf + c.mf, 'yn', b.yn + c.yn, 'yf', b.yf + c.yf, 'old', coalesce(o.n, 0), 't', ty)
            from (select 1) one left join public.tested_before o on o.user_id = me);
end;
$$;

-- tested_seed(had, here) — one device's own count of jobs that have left it, sent once.
--   had   {items, fails, types}: every job that ever left the device, however it left.
--   here  the ids of the jobs on it now.
-- Most of `had` is jobs the cloud still knows, so they are taken off: every job of mine that
-- isn't on the device now, and any that was deleted and put back (that device counted it as
-- gone). What is left was deleted before V208. It can come out low (a job this device never
-- had is taken off too), never high; the largest of any device stands (1A).
create or replace function public.tested_seed(had jsonb, here jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); hn int; hf int; kn int; kf int; ty jsonb; rn int; rf int;
begin
  if me is null then raise exception 'patgo_tested_signed_out'; end if;
  if jsonb_typeof(had) is distinct from 'object' or jsonb_typeof(here) is distinct from 'array'
     or coalesce(had ->> 'items', '') !~ '^[0-9]{1,7}$' or coalesce(had ->> 'fails', '') !~ '^[0-9]{1,7}$'
     or jsonb_array_length(here) > 20000 or octet_length(had::text) > 20000 then
    raise exception 'patgo_tested_bad';
  end if;
  hn := (had ->> 'items')::int; hf := (had ->> 'fails')::int;
  with ids as (select e.value as id from jsonb_array_elements_text(here) e),
  back as (select distinct j.id from public.job_bin j where j.user_id = me and j.restored_at is not null),
  live as (
    select distinct on (coalesce(nullif(it ->> 'copyOf', ''), it ->> 'id')) it ->> 'result' = 'fail' as bad, left(btrim(coalesce(it ->> 'itemType', '')), 100) as ty
      from public.sessions s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.doc -> 'items') = 'array' then s.doc -> 'items' else '[]'::jsonb end) it
     where s.user_id = me and not s.deleted and jsonb_typeof(it) = 'object'
       and (s.id not in (select ids.id from ids) or s.id in (select back.id from back))
     order by coalesce(nullif(it ->> 'copyOf', ''), it ->> 'id')),
  gone as (
    select x.n, x.f, x.t from public.tested_jobs x
     where x.user_id = me and not exists (select 1 from public.sessions s where s.user_id = me and s.id = x.id and not s.deleted)),
  known as (
    select q.k, sum(q.v)::int as v from (
      select l.ty as k, 1 as v from live l
      union all select e.key, (e.value)::int from gone cross join lateral jsonb_each_text(gone.t) e) q
    group by q.k)
  select (select count(*) from live)::int + coalesce((select sum(gone.n) from gone), 0)::int,
         (select count(*) filter (where live.bad) from live)::int + coalesce((select sum(gone.f) from gone), 0)::int,
         coalesce((select jsonb_object_agg(e.key, (e.value)::int - coalesce(known.v, 0))
                     from jsonb_each_text(case when jsonb_typeof(had -> 'types') = 'object' then had -> 'types' else '{}'::jsonb end) e
                     left join known on known.k = e.key
                    where e.value ~ '^[0-9]{1,7}$' and length(e.key) between 1 and 100 and (e.value)::int > coalesce(known.v, 0)), '{}'::jsonb)
    into kn, kf, ty;
  rn := greatest(0, hn - kn); rf := least(rn, greatest(0, hf - kf));
  if rn > 0 then
    insert into public.tested_before as x (user_id, n, f, t) values (me, rn, rf, ty)
    on conflict (user_id) do update set n = excluded.n, f = excluded.f, t = excluded.t, at = now() where excluded.n > x.n;
  end if;
  return rn;
end;
$$;

revoke all on function public._tested_month(text, text), public._tested_tally(jsonb), public._tested_put(uuid, text, jsonb), public.tested_note() from public, anon, authenticated;
revoke all on function public.tested_mine(), public.tested_seed(jsonb, jsonb) from public, anon;
grant execute on function public.tested_mine(), public.tested_seed(jsonb, jsonb) to authenticated;

-- Every job already in the cloud, and every one still whole in Recently deleted, once.
do $fill$
declare r record;
begin
  for r in select s.user_id, s.id, s.doc from public.sessions s where not s.deleted
           union all
           select b.user_id, b.id, b.doc from public.job_bin b
            where b.doc is not null and b.restored_at is null and b.gone_at is null loop
    begin
      perform public._tested_put(r.user_id, r.id, r.doc);
    exception when others then raise warning 'patgo tested fill %: %', r.id, sqlerrm;
    end;
  end loop;
end $fill$;
-- ================================================================ end V208

-- ================================================================ self-checks
create or replace function pg_temp._v208_refused(q text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = 'patgo_tested_signed_out';
end;
$$;

select 'M1' as check, 'the two tables are closed to the app' as check_name,
  case when bool_and(c.relrowsecurity and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete'))
       and count(*) = 2 then 'PASS' else 'FAIL' end as result
  from pg_class c where c.oid in ('public.tested_jobs'::regclass, 'public.tested_before'::regclass)
union all
select 'M2', 'signed-in people can use the two functions; signed-out people can''t',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end
  from unnest(array['public.tested_mine()', 'public.tested_seed(jsonb, jsonb)']) f
union all
select 'M3', 'the parts behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._tested_put(uuid, text, jsonb)', 'public._tested_tally(jsonb)', 'public._tested_month(text, text)', 'public.tested_note()']) f
union all
select 'M4', 'jobs, and Recently deleted, are counted as they change',
  case when count(*) = 2 then 'PASS' else 'FAIL' end
  from pg_trigger g where g.tgname = 'tested_note' and not g.tgisinternal and g.tgenabled = 'O' and g.tgrelid in ('public.sessions'::regclass, 'public.job_bin'::regclass)
union all
select 'M5', 'every job in the cloud has been counted',
  case when exists (select 1 from public.sessions s where not s.deleted
                     and not exists (select 1 from public.tested_jobs x where x.user_id = s.user_id and x.id = s.id)) then 'FAIL' else 'PASS' end
union all
select 'M6', 'imports don''t count, a copy waits for its original, a UK month',
  case when (select q.n = 1 and q.f = 1 and q.m = '{"2026-07": [1, 1]}'::jsonb and cardinality(q.ks) = 2 and jsonb_array_length(q.cp) = 1
               from public._tested_tally('{"date":"2026-06-30","items":[{"id":"a","ts":"2026-06-30T23:30:00.000Z","result":"fail","itemType":"Kettle"},{"id":"b","imp":true,"result":"pass"},{"id":"c","copyOf":"a","result":"fail"}]}'::jsonb) q)
       then 'PASS' else 'FAIL' end
union all
select 'M7', 'with nobody signed in they show nothing',
  case when pg_temp._v208_refused('select public.tested_mine()') and pg_temp._v208_refused('select public.tested_seed(''{}'', ''[]'')') then 'PASS' else 'FAIL' end
order by 1;

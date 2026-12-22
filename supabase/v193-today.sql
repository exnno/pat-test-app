-- PATGo cloud — V193: the Today page
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V193 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). It makes no table, so the editor shouldn't ask
-- about RLS; if it does, choose "Run without RLS".
--
-- It only adds two ways to read. No job, setting or photo is changed. The result is a short
-- table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.retest_list(uuid, text)') is null then
    raise exception 'Run supabase/v191-retest-phone.sql first';
  end if;
end $need$;

-- ================================================================ V193
-- The Today page: who is testing now, what was done today, what waits. KEEP IN STEP with
-- supabase/v193-today.sql (the same, plus self-checks T1–T5). Kept in step by harness 138.
--
-- Round R101 (22 Dec, Peter: 4 a computer opens on Today; 9B "testing now" is heard from
-- within one hour; 10A a button on a phone). Two reads, for the Owner, a Team leader or the
-- Office of the business (a business of one: its Owner). Nothing is written or kept.
--
--   today_board(org, have)  — about once a minute while the page is open, so it reads only the
--       jobs that reached the cloud today (sessions_org_updated). The same answer as last time
--       is "same" and nothing else.
--   today_counts(org)       — when the page opens and every few minutes: jobs waiting for a
--       certificate, and the month's figures.
--
-- "Today" is the day in the UK. An item counts on the day it was logged (its `ts`, which every
-- phone writes as UTC text, 2026-12-22T14:06:00.000Z), so a job carried on from yesterday
-- counts only today's items, and one sent late counts on the day the work was done.
-- `at` is when the cloud last heard about the job: its own clock, never the phone's.

-- Who may look: refused patgo_today_signed_out, patgo_today_role.
create or replace function public._today_gate(o uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'patgo_today_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_today_role';
  end if;
end;
$$;

-- A moment as the phones write one, and only that: anything else is '' and never "today".
create or replace function public._today_text(v text)
returns text language sql immutable set search_path = '' as $$
  select case when v ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then v else '' end collate "C"
$$;

-- The start of a UK day, written the same way, so the two compare as text.
create or replace function public._today_from(d date)
returns text language sql stable set search_path = '' as $$
  select to_char((d::timestamp at time zone 'Europe/London') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') collate "C"
$$;

-- today_board(org, have) → {stamp, now, day, jobs, people}, or {same, now}
--   jobs    [{u, id, w who, s site line, g planned row, n items, f fails, ti / tf today's, at heard,
--             lk locked, la locked at}] — worked on, dated or locked today; 200 at most
--   people  [{u, n}] — everyone who tests there
create or replace function public.today_board(o uuid, have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; a text; z text; jobs jsonb; people jsonb; st text;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  a := public._today_from(d);
  z := public._today_from(d + 1);
  select coalesce(jsonb_agg(q.j order by q.at desc, q.id), '[]'::jsonb) into jobs from (
    select s.updated_at as at, s.id, jsonb_strip_nulls(jsonb_build_object(
             'u', s.user_id, 'id', s.id,
             'w', left(coalesce(nullif(btrim(m.name), ''), nullif(btrim(x.engineer), ''), 'Someone'), 80),
             's', left(coalesce(nullif(btrim(x.site), ''), nullif(btrim(x.name), ''), ''), 250),
             'g', x.given ->> 'id',
             'n', coalesce(s.n_items, 0), 'f', coalesce(s.n_fails, 0), 'ti', c.ti, 'tf', c.tf, 'at', s.updated_at,
             'lk', case when x.locked = 'true' then true end,
             'la', case when x.locked = 'true' then nullif(public._today_text(x."lockedAt"), '') end)) as j
      from public.sessions s
      left join public.memberships m on m.org_id = s.org_id and m.user_id = s.user_id
      -- the job's own fields, taken out of it once
      cross join lateral jsonb_to_record(s.doc) as x(site text, name text, engineer text, date text, locked text, "lockedAt" text, given jsonb, items jsonb)
      cross join lateral (
        select count(*)::int as ti, (count(*) filter (where it ->> 'result' = 'fail'))::int as tf
          from jsonb_array_elements(case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end) it
         where jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= a and public._today_text(it ->> 'ts') < z) c
     where s.org_id = o and not s.deleted and s.updated_at >= (d::timestamp at time zone 'Europe/London')
       and coalesce(s.n_items, 0) > 0
       and (c.ti > 0
            or left(x.date, 10) = to_char(d, 'YYYY-MM-DD')
            or (x.locked = 'true' and public._today_text(x."lockedAt") >= a and public._today_text(x."lockedAt") < z))
     order by s.updated_at desc, s.id limit 200) q;
  select coalesce(jsonb_agg(jsonb_build_object('u', m.user_id,
             'n', left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80))
           order by lower(coalesce(nullif(btrim(m.name), ''), u.email)), m.user_id), '[]'::jsonb) into people
    from public.memberships m join auth.users u on u.id = m.user_id
   where m.org_id = o and m.role in ('owner','team_leader','engineer');
  st := md5(d::text || jobs::text || people::text);
  if coalesce(have, '') = st then return jsonb_build_object('same', true, 'now', now()); end if;
  return jsonb_build_object('stamp', st, 'now', now(), 'day', d, 'jobs', jobs, 'people', people);
end;
$$;

-- today_counts(org) → {cert, redo, open, mi, mf}
--   cert  locked in the last 30 days with no certificate since, its own or a combined one
--   redo  corrected, or opened again, since its certificate — touched in the last 90 days
--   open  dated in the last 30 days, not locked, nothing sent today
--   mi mf items and fails logged this month
-- The certificate rules are the Jobs list's own (sync.js _syncCertBits, session.js). Older
-- jobs aren't counted: plenty are finished with a CSV, and would stand here for ever.
create or replace function public.today_counts(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; a text; since text; mon text; out_ jsonb;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  a := public._today_from(d);
  since := public._today_from(d - 30);
  mon := public._today_from(date_trunc('month', d)::date);
  with j as (
    select coalesce(s.n_items, 0) as n, s.updated_at,
           x.locked = 'true' as lk, public._today_text(x."lockedAt") as la, left(coalesce(x.date, ''), 10) as dt,
           coalesce(x."certNo", '') <> '' as cn, coalesce(x.combined ->> 'at', '') <> '' as cb,
           public._today_text(x."reportAt") as rp, public._today_text(x."correctedAt") as co, public._today_text(x.combined ->> 'at') as ca,
           case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end as items
      from public.sessions s
      cross join lateral jsonb_to_record(s.doc) as x(date text, locked text, "lockedAt" text, "certNo" text, "reportAt" text, "correctedAt" text, combined jsonb, items jsonb)
     where s.org_id = o and not s.deleted and s.updated_at >= ((d - 90)::timestamp at time zone 'Europe/London')
  ), k as (
    select j.*, coalesce(j.lk, false) as locked,
           j.rp <> '' and j.rp >= j.la as made,   -- numbering switched off: made, with no number
           (j.rp <> '' and j.co > j.rp) or (j.ca <> '' and (j.co > j.ca or j.la > j.ca)) as again
      from j
  )
  select jsonb_build_object(
      'cert', count(*) filter (where k.locked and not k.again and not k.cn and not k.cb and not k.made and k.n > 0
                                 and case when k.la <> '' then k.la >= since else k.dt >= to_char(d - 30, 'YYYY-MM-DD') end),
      'redo', count(*) filter (where k.locked and k.again),
      'open', count(*) filter (where not k.locked and k.n > 0 and k.dt >= to_char(d - 30, 'YYYY-MM-DD') and k.dt < to_char(d, 'YYYY-MM-DD')
                                 and k.updated_at < (d::timestamp at time zone 'Europe/London')),
      'mi', coalesce(sum(i.n), 0), 'mf', coalesce(sum(i.f), 0)) into out_
    from k cross join lateral (
      select count(*)::int as n, (count(*) filter (where it ->> 'result' = 'fail'))::int as f
        from jsonb_array_elements(k.items) it
       where jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= mon) i;
  return out_;
end;
$$;

revoke all on function public._today_gate(uuid), public._today_text(text), public._today_from(date) from public, anon, authenticated;
revoke all on function public.today_board(uuid, text), public.today_counts(uuid) from public, anon;
grant execute on function public.today_board(uuid, text), public.today_counts(uuid) to authenticated;
-- ================================================================ end V193

-- ================================================================ self-checks
-- (No table is made for the answers: that is what sets off the editor's RLS question.)
create or replace function pg_temp._v193_refused(q text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = 'patgo_today_signed_out';
end;
$$;

select 'T1' as check, 'signed-in people can use the two functions; signed-out people can''t' as check_name,
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end as result
  from unnest(array['public.today_board(uuid, text)', 'public.today_counts(uuid)']) f
union all
select 'T2', 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._today_gate(uuid)', 'public._today_text(text)', 'public._today_from(date)']) f
union all
select 'T3', 'both ask who it is before reading anything, and neither can write',
  case when bool_and(p.provolatile = 's' and strpos(p.prosrc, '_today_gate(o)') > 0
                     and strpos(p.prosrc, '_today_gate(o)') < strpos(p.prosrc, 'public.sessions')) then 'PASS' else 'FAIL' end
  from pg_proc p where p.oid in ('public.today_board(uuid, text)'::regprocedure, 'public.today_counts(uuid)'::regprocedure)
union all
select 'T4', 'the day is the UK''s, summer and winter',
  case when public._today_from('2026-12-22') = '2026-12-22T00:00:00.000Z' and public._today_from('2026-07-01') = '2026-06-30T23:00:00.000Z' then 'PASS' else 'FAIL' end
union all
select 'T5', 'with nobody signed in they show nothing',
  case when pg_temp._v193_refused('select public.today_board(gen_random_uuid())') and pg_temp._v193_refused('select public.today_counts(gen_random_uuid())') then 'PASS' else 'FAIL' end
order by 1;

-- PATGo cloud — V187: teammates' jobs at the same site
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V187 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). Needs V181's and V185's.
--
-- No job, rule, setting or photo is changed, and nothing is added to what is stored. A
-- business's rules gain one setting, on to start, so every business sees teammates' jobs
-- until someone switches it off. The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public._rules_doc(jsonb)') is null or to_regclass('public.assigned_jobs') is null
     or to_regprocedure('public._site_key(text)') is null then
    raise exception 'Run supabase/v181-simpler-mode.sql, v183-combined-certificates.sql and v185-give-out-jobs.sql first';
  end if;
end $need$;

-- ================================================================ V187
-- Teammates' jobs at the same site. KEEP IN STEP with supabase/v187-teammates-site.sql (the
-- same, plus self-checks V1-V7). Kept in step by harness 132.
--
-- Round R96 (20 Dec, Peter — 1A 2A 3A 4A 5A 6A, the defaults). R3: an engineer sees their
-- own jobs and, look-only, teammates' jobs at the same site. Until now an Engineer could read
-- nobody else's job, and that stays so: the row rules are not loosened. Two functions answer
-- for one of the caller's OWN jobs, so "the same site" is always the site of a job they hold.
--
--   1A  same client and site, from the last 30 days. A job keeps its place as one line,
--       "Client — Site" (clients.js composeSiteSnapshot), so that line is what's matched,
--       capitals and spacing aside, as the combined certificate does (_site_key)
--   2A  a line on the job's Overview; a name opens that job look-only
--   3A  items and results, never photos (they're another table, and stay closed)
--   4A  one tick on the business's Rules page (`also`), on to start
--   5A  each teammate's asset numbers, so the phone can show their runs
--   6A  planned jobs not started yet, at the same client and site
--
-- Not a rule (nothing is asked for): the tick lives in the rules row only because that is
-- where a business's settings for its engineers already are. _rules_doc and rules_save are
-- V181's, re-made whole. ⚠ Re-running v179-business-rules.sql or v181-simpler-mode.sql puts
-- the older ones back: run v187-teammates-site.sql again after. A phone before V187 saves
-- rules without `also`: what the row already says is kept.

create or replace function public._rules_doc(d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare need jsonb; hide jsonb; e text := d ->> 'earth';
begin
  if d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  select coalesce(jsonb_agg(k order by i), '[]'::jsonb) into need
    from unnest(array['earth','insulation','leakage','polarity']) with ordinality t(k, i)
   where jsonb_typeof(d -> 'need') = 'array' and (d -> 'need') ? k;
  if e is null or e !~ '^0\.[0-9]{1,2}$' or e::numeric not between 0.10 and 0.50 then e := '0.15'; end if;
  -- Never set: how each one starts (simple.js SIMPLE_THINGS says the same).
  if jsonb_typeof(d -> 'hide') is distinct from 'array' then
    hide := '["cert","reports","import","clients","retest","lists","setup","delete"]'::jsonb;
  else
    select coalesce(jsonb_agg(k order by i), '[]'::jsonb) into hide
      from unnest(array['cert','reports','csv','import','clients','retest','lists','words','setup','delete','copy','renumber','calc']) with ordinality t(k, i)
     where (d -> 'hide') ? k;
  end if;
  return jsonb_build_object(
    'readings', coalesce(d -> 'readings' = 'true'::jsonb, false),
    'need',     need,
    'blank',    coalesce(d -> 'blank' = 'true'::jsonb, false),
    'earth',    to_char(e::numeric, 'FM0.00'),
    'photo',    coalesce(d -> 'photo' = 'true'::jsonb, false),
    'reason',   coalesce(d -> 'reason' = 'true'::jsonb, false),
    'place',    coalesce(d -> 'place' = 'true'::jsonb, false),
    'simple',   coalesce(d -> 'simple' = 'true'::jsonb, false),
    'hide',     hide,
    'also',     (d -> 'also') is distinct from 'false'::jsonb);   -- 4A: on unless switched off
end;
$$;

create or replace function public.rules_save(o uuid, doc jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_rules; body jsonb := rules_save.doc;
begin
  who := public._place_gate(o, true);
  perform pg_advisory_xact_lock(hashtextextended('patgo_rules:' || o::text, 0));   -- one change at a time
  if body is null or jsonb_typeof(body) <> 'object' then raise exception 'patgo_rules_bad'; end if;
  select * into r from public.business_rules x where x.org_id = o;
  if r.rev is distinct from was then
    return jsonb_build_object('changed', true, 'row', case when r.org_id is null then null else public._rules_row(r) end);
  end if;
  if r.org_id is not null then   -- an older phone doesn't name them: kept as they are
    if not body ? 'simple' and r.doc ? 'simple' then body := body || jsonb_build_object('simple', r.doc -> 'simple'); end if;
    if not body ? 'hide' and r.doc ? 'hide' then body := body || jsonb_build_object('hide', r.doc -> 'hide'); end if;
    if not body ? 'also' and r.doc ? 'also' then body := body || jsonb_build_object('also', r.doc -> 'also'); end if;
  end if;
  body := public._rules_doc(body);
  insert into public.business_rules as x (org_id, doc, changed_at, changed_by, changed_name)
    values (o, body, clock_timestamp(), auth.uid(), who)
    on conflict (org_id) do update set doc = excluded.doc, rev = x.rev + 1,
      changed_at = excluded.changed_at, changed_by = excluded.changed_by, changed_name = excluded.changed_name
    returning * into r;
  return jsonb_build_object('changed', false, 'row', public._rules_row(r));
end;
$$;

-- The gate both functions share: signed in, in the business, the business has other people
-- and hasn't switched it off, and `mine` is the caller's own job there, with a place. Answers
-- the key of that job's place, or raises. Asked in this order so nobody outside the
-- business learns anything about its jobs: not a member → refused before any job is read.
create or replace function public._also_gate(o uuid, mine text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare s record; ks text;
begin
  if auth.uid() is null then raise exception 'patgo_also_signed_out'; end if;
  if o is null or public.my_role(o) is null then raise exception 'patgo_also_not_allowed'; end if;
  if public.org_size(o) < 2 then raise exception 'patgo_also_solo'; end if;
  if exists (select 1 from public.business_rules r where r.org_id = o and r.doc -> 'also' = 'false'::jsonb) then
    raise exception 'patgo_also_off';
  end if;
  select x.org_id, x.deleted, x.doc into s from public.sessions x where x.user_id = auth.uid() and x.id = mine;
  if not found or s.deleted or s.org_id is distinct from o then raise exception 'patgo_also_nojob'; end if;
  ks := public._site_key(s.doc ->> 'site');
  if ks = '' then raise exception 'patgo_also_nosite'; end if;
  return ks;
end;
$$;

-- 1A: a teammate's job counts when it is at the same place, not deleted, has an
-- item, and is from the last 30 days (by the job's own date, which the app writes as
-- YYYY-MM-DD; anything else never counts). A leaver's jobs count: the work is the business's.
create or replace function public._also_counts(x public.sessions, o uuid, k text)
returns boolean language sql stable set search_path = '' as $$
  select x.org_id = o and not x.deleted and x.user_id is distinct from auth.uid()
     and coalesce(x.n_items, 0) > 0
     and public._site_key(x.doc ->> 'site') = k
     and coalesce(x.doc ->> 'date', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
     and left(x.doc ->> 'date', 10) >= to_char((now() at time zone 'Europe/London')::date - 30, 'YYYY-MM-DD')
$$;

-- site_also(org, mine) — who else is at the place of my job `mine`: {rows, plans}.
--   rows   [{u, id, who, date, items, fails, locked, assets}] — 30 at most, newest first;
--          assets: the asset numbers on it, as typed (5A — the phone works out the runs)
--   plans  [{who, on}] — given out, not started, not cancelled, to someone else (6A)
-- No photos, no notes, no readings: the line needs none of them.
create or replace function public.site_also(o uuid, mine text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k text; rows jsonb; plans jsonb;
begin
  k := public._also_gate(o, mine);
  select coalesce(jsonb_agg(to_jsonb(q) order by q.date desc, q.who, q.id), '[]'::jsonb) into rows from (
    select x.user_id as u, x.id, left(x.doc ->> 'date', 10) as date,
           left(coalesce(nullif(btrim(x.doc ->> 'engineer'), ''), nullif(btrim(m.name), ''), 'Someone'), 80) as who,
           x.n_items as items, x.n_fails as fails, (x.doc -> 'locked') is not distinct from 'true'::jsonb as locked,
           (select coalesce(jsonb_agg(left(btrim(it ->> 'assetNo'), 40)), '[]'::jsonb)
              from jsonb_array_elements(case when jsonb_typeof(x.doc -> 'items') = 'array' then x.doc -> 'items' else '[]'::jsonb end) it
             where jsonb_typeof(it) = 'object' and coalesce(btrim(it ->> 'assetNo'), '') <> '') as assets
      from public.sessions x
      left join public.memberships m on m.org_id = x.org_id and m.user_id = x.user_id
     where public._also_counts(x, o, k)
     order by left(x.doc ->> 'date', 10) desc, x.user_id, x.id
     limit 30) q;
  select coalesce(jsonb_agg(jsonb_build_object('who', q.who, 'on', q.on_date) order by q.on_date nulls last, q.who), '[]'::jsonb) into plans from (
    select left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80) as who, a.on_date
      from public.assigned_jobs a
      join public.memberships m on m.org_id = a.org_id and m.user_id = a.engineer
      join auth.users u on u.id = a.engineer
     where a.org_id = o and a.started_at is null and a.ended_at is null and a.engineer is distinct from auth.uid()
       and public._site_key(btrim(a.client) || ' — ' || btrim(a.site)) = k   -- as the job will say once started
       and (a.on_date is null or a.on_date >= (now() at time zone 'Europe/London')::date - 30)
     limit 30) q;
  return jsonb_build_object('rows', rows, 'plans', plans);
end;
$$;

-- site_also_job(org, mine, holder, job) — one of those jobs, to look at (2A): the job itself,
-- by the same test, so a job the line couldn't show can't be read either. Without its
-- signature picture and the office's note to its engineer (never theirs to read).
create or replace function public.site_also_job(o uuid, mine text, holder uuid, job text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k text; x public.sessions;
begin
  k := public._also_gate(o, mine);
  select * into x from public.sessions s where s.user_id = holder and s.id = job;
  if not found or not public._also_counts(x, o, k) then raise exception 'patgo_also_gone'; end if;
  return jsonb_build_object('doc', x.doc - 'sig' - 'given', 'org', x.org_id);
end;
$$;

revoke all on function public._also_gate(uuid, text), public._also_counts(public.sessions, uuid, text) from public, anon, authenticated;
revoke all on function public.site_also(uuid, text), public.site_also_job(uuid, text, uuid, text) from public, anon;
grant execute on function public.site_also(uuid, text), public.site_also_job(uuid, text, uuid, text) to authenticated;
revoke all on function public._rules_doc(jsonb) from public, anon, authenticated;
revoke all on function public.rules_save(uuid, jsonb, integer) from public, anon;
grant execute on function public.rules_save(uuid, jsonb, integer) to authenticated;
-- ================================================================ end V187

drop table if exists pg_temp._v187_result;
create temp table _v187_result (n int, check_name text, result text);
insert into _v187_result
select 1, 'signed-in people may call the two new functions; nobody signed out',
  case when (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
               from unnest(array['public.site_also(uuid, text)', 'public.site_also_job(uuid, text, uuid, text)', 'public.rules_save(uuid, jsonb, integer)']) f)
       then 'PASS' else 'FAIL' end
union all
select 2, 'the helpers can''t be called from the app',
  case when not has_function_privilege('authenticated', 'public._also_gate(uuid, text)', 'execute')
        and not has_function_privilege('authenticated', 'public._also_counts(public.sessions, uuid, text)', 'execute') then 'PASS' else 'FAIL' end
union all
select 3, 'each runs with a fixed, empty search path',
  case when (select count(*) = 4 and bool_and(p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=""%')
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('site_also','site_also_job','_also_gate','rules_save')) then 'PASS' else 'FAIL' end
union all
select 4, 'teammates'' jobs are on unless a business switches them off',
  case when (public._rules_doc('{}'::jsonb) ->> 'also') = 'true' and (public._rules_doc('{"also": false}'::jsonb) ->> 'also') = 'false'
        and (public._rules_doc('{"also": "no"}'::jsonb) ->> 'also') = 'true' then 'PASS' else 'FAIL' end
union all
select 5, 'an older phone saving the rules keeps the setting',
  case when (select p.prosrc like '%not body ? ''also'' and r.doc ? ''also''%' from pg_proc p
             where p.oid = 'public.rules_save(uuid, jsonb, integer)'::regprocedure) then 'PASS' else 'FAIL' end
union all
select 6, 'the jobs are still closed to anyone outside their own (no new read rule)',
  case when not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'sessions' and policyname ilike '%also%')
       then 'PASS' else 'FAIL' end
union all
select 7, 'with nobody signed in it answers nothing', 'FAIL';   -- proved below

do $v7$
begin
  perform public.site_also(gen_random_uuid(), 'x');
exception when others then
  if sqlerrm = 'patgo_also_signed_out' then update _v187_result set result = 'PASS' where n = 7; end if;
end
$v7$;
select 'V' || n as check, check_name, result from _v187_result order by n;

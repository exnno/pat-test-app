-- PATGo cloud — V198: the People page
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V198 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). It makes no table, so the editor shouldn't ask
-- about RLS; if it does, choose "Run without RLS".
--
-- It only adds two ways to read. No job, person or setting is changed. The result is a short
-- table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.today_board(uuid, text)') is null then
    raise exception 'Run supabase/v193-today.sql first';
  end if;
end $need$;

-- ================================================================ V198
-- The People page: who is in the business, what each is doing, and their work. KEEP IN STEP
-- with supabase/v198-people.sql (the same, plus self-checks P1–P5). Kept in step by harness 144.
--
-- Round R104 (23 Dec, Peter: 1A 2B 3A 4A 5A 6A). Two reads, for the Owner, a Team leader or the
-- Office of the business. An Engineer gets neither. Nothing is written or kept.
--
--   people_summary(org, have)  — when the page opens: a line a person. The same answer as last
--       time is "same" and nothing else.
--   people_jobs(org, person)   — when a person is opened: their ten newest jobs.
--
-- The month is the UK's, and an item counts in the month it was logged (V193's `ts` rule), so
-- the figures agree with Today. A job counts in a month when an item was logged on it then.

-- Who may look: refused patgo_people_signed_out, patgo_people_role.
create or replace function public._people_gate(o uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'patgo_people_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_people_role';
  end if;
end;
$$;

-- people_summary(org, have) → {stamp, now, month, people}, or {same, now}
--   people  [{u, n name, r role, g gone, gd the day they left, t jobs held in all,
--             j i f  this month's jobs, items, fails, pj pi pf  last month's,
--             l the job last tested: {ts last item, at heard, s site line, lk locked}}]
-- Members, and anyone who has left while the business holds jobs of theirs (6A). Noughts are
-- left out. The last job is found among the twenty of theirs the cloud heard about last: a
-- correction or a certificate touches an old job, but its items keep their own moments.
create or replace function public.people_summary(o uuid, have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; mon text; pre text; st text; ppl jsonb;
begin
  perform public._people_gate(o);
  d := date_trunc('month', now() at time zone 'Europe/London')::date;
  mon := public._today_from(d);
  pre := public._today_from((d - interval '1 month')::date);
  with who as (
    select m.user_id as u, m.role as r, left(btrim(coalesce(m.name, '')), 80) as n, false as gone
      from public.memberships m where m.org_id = o
    union all
    select h.user_id, null, '', true
      from (select distinct s.user_id from public.sessions s where s.org_id = o and not s.deleted) h
     where not exists (select 1 from public.memberships m where m.org_id = o and m.user_id = h.user_id)
  ), held as (
    select s.user_id as u, count(*)::int as t from public.sessions s where s.org_id = o and not s.deleted group by 1
  ), recent as (
    -- an item logged since then reached the cloud since then, so older rows are never opened
    select s.user_id as u, c.*
      from public.sessions s
      cross join lateral (select s.doc -> 'items' as items offset 0) x   -- a big job is unpacked once
      cross join lateral (
        select (count(*) filter (where q.ts >= mon))::int as i, (count(*) filter (where q.ts >= mon and q.bad))::int as f,
               (count(*) filter (where q.ts < mon))::int as pi, (count(*) filter (where q.ts < mon and q.bad))::int as pf
          from (select public._today_text(it ->> 'ts') as ts, coalesce(it ->> 'result' = 'fail', false) as bad
                  from jsonb_array_elements(case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end) it
                 where jsonb_typeof(it) = 'object' offset 0) q   -- offset 0: each moment is worked out once, not five times
         where q.ts >= pre) c
     where s.org_id = o and not s.deleted and coalesce(s.n_items, 0) > 0
       and s.updated_at >= ((d - interval '1 month') at time zone 'Europe/London')
  ), figs as (
    select r.u, (count(*) filter (where r.i > 0))::int as j, sum(r.i)::int as i, sum(r.f)::int as f,
           (count(*) filter (where r.pi > 0))::int as pj, sum(r.pi)::int as pi, sum(r.pf)::int as pf
      from recent r group by 1
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'u', w.u, 'r', w.r, 'g', case when w.gone then true end,
           'n', left(coalesce(nullif(w.n, ''), case when w.gone then nullif(btrim(l.eng), '') end, ''), 80),
           'gd', case when w.gone then to_char(dp.at at time zone 'Europe/London', 'YYYY-MM-DD') end,
           't', nullif(h.t, 0), 'j', nullif(g.j, 0), 'i', nullif(g.i, 0), 'f', nullif(g.f, 0),
           'pj', nullif(g.pj, 0), 'pi', nullif(g.pi, 0), 'pf', nullif(g.pf, 0),
           'l', case when l.ts <> '' then jsonb_build_object('ts', l.ts, 'at', l.at, 's', l.s, 'lk', case when l.lk then true end) end))
         order by w.gone, w.u), '[]'::jsonb) into ppl
    from who w
    left join held h on h.u = w.u
    left join figs g on g.u = w.u
    left join public.departures dp on dp.org_id = o and dp.user_id = w.u
    left join lateral (
      select z.at, y.ts, coalesce(z.doc ->> 'locked' = 'true', false) as lk, z.doc ->> 'engineer' as eng,
             left(coalesce(nullif(btrim(z.doc ->> 'site'), ''), nullif(btrim(z.doc ->> 'name'), ''), ''), 250) as s
        from (select s.doc, s.updated_at as at from public.sessions s
               where s.org_id = o and s.user_id = w.u and not s.deleted
               order by s.updated_at desc, s.id limit 20) z
        cross join lateral (
          select coalesce(max(public._today_text(it ->> 'ts')), '') as ts
            from jsonb_array_elements(case when jsonb_typeof(z.doc -> 'items') = 'array' then z.doc -> 'items' else '[]'::jsonb end) it
           where jsonb_typeof(it) = 'object') y
       order by y.ts desc, z.at desc limit 1) l on true;
  st := md5(d::text || ppl::text);
  if coalesce(have, '') = st then return jsonb_build_object('same', true, 'now', now()); end if;
  return jsonb_build_object('stamp', st, 'now', now(), 'month', to_char(d, 'YYYY-MM'), 'people', ppl);
end;
$$;

-- people_jobs(org, person) → {jobs}: the ten newest by their own date, with the names and
-- fields the Jobs list reads (sync.js _SYNC_CLOUD_JOB_COLS), so a row says the same in both.
create or replace function public.people_jobs(o uuid, u uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare out_ jsonb;
begin
  perform public._people_gate(o);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', q.id, 'site', left(q.doc ->> 'site', 250), 'name', left(q.doc ->> 'name', 120), 'date', q.dt, 'engineer', left(q.doc ->> 'engineer', 80),
           'locked', q.doc ->> 'locked', 'certNo', q.doc ->> 'certNo', 'n_items', q.n_items, 'n_fails', q.n_fails,
           'rep', q.doc ->> 'reportAt', 'cor', q.doc ->> 'correctedAt', 'lk', q.doc ->> 'lockedAt',
           'comb', q.doc -> 'combined' ->> 'no', 'combAt', q.doc -> 'combined' ->> 'at',
           'photos', nullif((select count(*)::int from public.photos ph where ph.user_id = u and ph.session_id = q.id and not ph.deleted), 0)))
         order by q.dt desc, q.at desc, q.id), '[]'::jsonb) into out_
    from (select s.id, s.doc, s.n_items, s.n_fails, s.updated_at as at,
                 case when s.doc ->> 'date' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}' then left(s.doc ->> 'date', 10) else '' end collate "C" as dt
            from public.sessions s
           where s.org_id = o and s.user_id = u and not s.deleted
           order by dt desc, s.updated_at desc, s.id limit 10) q;
  return jsonb_build_object('jobs', out_);
end;
$$;

revoke all on function public._people_gate(uuid) from public, anon, authenticated;
revoke all on function public.people_summary(uuid, text), public.people_jobs(uuid, uuid) from public, anon;
grant execute on function public.people_summary(uuid, text), public.people_jobs(uuid, uuid) to authenticated;
-- ================================================================ end V198

-- ================================================================ self-checks
-- (No table is made for the answers: that is what sets off the editor's RLS question.)
create or replace function pg_temp._v198_refused(q text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = 'patgo_people_signed_out';
end;
$$;

select 'P1' as check, 'signed-in people can use the two functions; signed-out people can''t' as check_name,
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end as result
  from unnest(array['public.people_summary(uuid, text)', 'public.people_jobs(uuid, uuid)']) f
union all
select 'P2', 'the check behind them is closed to the app',
  case when has_function_privilege('authenticated', 'public._people_gate(uuid)', 'execute') then 'FAIL' else 'PASS' end
union all
select 'P3', 'both ask who it is before reading anything, and neither can write',
  case when bool_and(p.provolatile = 's' and strpos(p.prosrc, '_people_gate(o)') > 0
                     and strpos(p.prosrc, '_people_gate(o)') < strpos(p.prosrc, 'public.sessions')) then 'PASS' else 'FAIL' end
  from pg_proc p where p.oid in ('public.people_summary(uuid, text)'::regprocedure, 'public.people_jobs(uuid, uuid)'::regprocedure)
union all
select 'P4', 'an Engineer isn''t among those who may look',
  case when strpos(p.prosrc, 'engineer') = 0 and strpos(p.prosrc, 'team_leader') > 0 then 'PASS' else 'FAIL' end
  from pg_proc p where p.oid = 'public._people_gate(uuid)'::regprocedure
union all
select 'P5', 'with nobody signed in they show nothing',
  case when pg_temp._v198_refused('select public.people_summary(gen_random_uuid())') and pg_temp._v198_refused('select public.people_jobs(gen_random_uuid(), gen_random_uuid())') then 'PASS' else 'FAIL' end
order by 1;

-- PATGo cloud — V190: the retest planner page (marks, a site's jobs, a past job to look at)
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V189's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V190 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.retest_due(uuid)') is null then
    raise exception 'Run supabase/v189-site-links.sql first — V190 builds on it.';
  end if;
end
$need$;

-- ================================================================ V190
-- The retest planner page: marks, a site's jobs, a past job to look at.
-- KEEP IN STEP with supabase/v190-retests.sql (the same, plus self-checks
-- F1–F6). Kept in step by harness 135.
--
-- Round R97 18A–23A (the page), R99 (21 Dec, Peter: 1A–7A).
--   15A marks: Booked (4A: an optional date), Not now (remind on a date), Declined
--       (back next cycle), Lost customer (stops for good, 6A: the Regular tick left as
--       it is); an optional note; who and when. Kept here, apart from every job (6A of
--       R97): a mark never writes into anyone's job. `clear` undoes the latest. Every
--       mark is a row — the site page shows the history.
--   A mark belongs to the retest cycle it was made in (`due`, YYYY-MM): once a newer
--   job moves the due month on, Booked / Not now / Declined no longer apply. Lost
--   applies whatever the cycle. The phone decides that; the cloud keeps the rows.
--   1A Owner, Team leader and Office (a business of one: its Owner) — as retest_due.
--   retest_page(org): retest_due's answer plus `marks` (the latest per site, unless
--   cleared). retest_site(org, site): every job at the site (link, then name, as
--   retest_due) and its marks. retest_job(org, holder, job): one of those jobs, to look
--   at — without its signature picture and the office's note to its engineer.
-- ⚠ _retest_links repeats retest_due's own matching (V189). Change one, change both
--   (harness 135e compares them).

create table if not exists public.retest_marks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organisations(id) on delete cascade,
  site        text not null check (length(site) between 1 and 80),
  k           text not null check (k in ('booked','notnow','declined','lost','clear')),
  due         text check (due ~ '^[0-9]{4}-[0-9]{2}$'),
  on_date     date,
  note        text not null default '' check (length(note) <= 300),
  by_user     uuid,
  by_name     text not null default '',
  made_at     timestamptz not null default clock_timestamp()
);
create index if not exists retest_marks_site on public.retest_marks (org_id, site, made_at desc);
alter table public.retest_marks enable row level security;
revoke all on public.retest_marks from public, anon, authenticated;

-- Who is asking: signed in, and the Owner, a Team leader or the Office. Returns the name
-- a mark is signed with.
create or replace function public._retest_gate(o uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare who text;
begin
  if auth.uid() is null then raise exception 'patgo_retest_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_retest_role';
  end if;
  select left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80) into who
    from public.memberships m left join auth.users u on u.id = m.user_id
   where m.org_id = o and m.user_id = auth.uid();
  return coalesce(who, 'Someone');
end;
$$;

-- Is `site` one of the business's sites: its shared list when it has one, else its Owner's own.
create or replace function public._retest_site_ok(o uuid, site text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.business_places p where p.org_id = o)
    then exists (select 1 from public.business_places p where p.org_id = o and p.kind = 'site' and p.id::text = site)
    else exists (select 1 from public.records x
                  where x.user_id = (select m.user_id from public.memberships m where m.org_id = o and m.role = 'owner'
                                      order by m.created_at, m.user_id limit 1)
                    and x.kind = 'site' and x.id = site and not x.deleted) end
$$;

create or replace function public._retest_mark_json(r public.retest_marks)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', r.id, 's', r.site, 'k', r.k, 'due', r.due,
    'on', to_char(r.on_date, 'YYYY-MM-DD'), 'n', nullif(r.note, ''), 'by', r.by_name,
    'at', to_char(r.made_at at time zone 'Europe/London', 'YYYY-MM-DD"T"HH24:MI')))
$$;

-- retest_mark(org, site, k, due, on, note) — one mark (15A). Refused (nothing written):
-- not the Owner / TL / Office, a site not on the list, a bad kind, month or note, Not now
-- without a date, a date on Declined / Lost / clear.
create or replace function public.retest_mark(o uuid, site text, k text, due text, on_d date, note text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.retest_marks;
begin
  who := public._retest_gate(o);
  if site is null or length(site) not between 1 and 80 or not public._retest_site_ok(o, site) then raise exception 'patgo_retest_site'; end if;
  if k is null or k not in ('booked','notnow','declined','lost','clear') then raise exception 'patgo_retest_bad'; end if;
  if due is not null and due !~ '^[0-9]{4}-[0-9]{2}$' then raise exception 'patgo_retest_bad'; end if;
  if k = 'notnow' and on_d is null then raise exception 'patgo_retest_bad'; end if;
  if k in ('declined','lost','clear') and on_d is not null then raise exception 'patgo_retest_bad'; end if;
  if on_d is not null and (on_d < date '2020-01-01' or on_d > (now() at time zone 'Europe/London')::date + 1100) then raise exception 'patgo_retest_bad'; end if;
  if length(coalesce(note, '')) > 300 then raise exception 'patgo_retest_bad'; end if;
  if (select count(*) from public.retest_marks m where m.org_id = o) >= 50000 then raise exception 'patgo_retest_full'; end if;
  insert into public.retest_marks (org_id, site, k, due, on_date, note, by_user, by_name)
  values (o, site, k, due, on_d, btrim(coalesce(note, '')), auth.uid(), who)
  returning * into r;
  return public._retest_mark_json(r);
end;
$$;

-- retest_page(org) — retest_due's answer, plus the latest mark per site (not a cleared one).
create or replace function public.retest_page(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d jsonb; mk jsonb;
begin
  perform public._retest_gate(o);
  d := public.retest_due(o);
  select coalesce(jsonb_object_agg(z.site, public._retest_mark_json(z)), '{}'::jsonb) into mk from (
    select distinct on (m.site) m.* from public.retest_marks m
     where m.org_id = o order by m.site, m.made_at desc, m.id desc) z
   where z.k <> 'clear';
  return d || jsonb_build_object('marks', mk);
end;
$$;

-- Every job in the business with the site it belongs to — retest_due's own matching
-- (its link first, then its name or a name merged into the site).
create or replace function public._retest_links(o uuid)
returns table (site text, job text, holder uuid, d date, locked boolean, eng text, items integer, fails integer)
language sql stable security definer set search_path = '' as $$
  with own as (
    select m.user_id from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1
  ),
  sh as (select exists (select 1 from public.business_places p where p.org_id = o) as on_),
  pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.key, p.aka
      from public.business_places p, sh where sh.on_ and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''),
           public._place_key(x.doc ->> 'name'),
           array(select public._place_key(e.v) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) as e(v))
      from public.records x, sh
     where not sh.on_ and x.user_id = (select user_id from own) and x.kind in ('client', 'site') and not x.deleted
  ),
  jb as (
    select s.user_id, s.id, s.n_items, s.n_fails, public._due_date(s.doc ->> 'date') as d,
           coalesce((s.doc -> 'locked') = 'true'::jsonb, false) as locked,
           btrim(coalesce(s.doc ->> 'engineer', '')) as eng,
           btrim(coalesce(s.doc ->> 'siteId', '')) as sid, k.ck, k.sk
      from public.sessions s
      cross join lateral public._job_place_keys(s.doc ->> 'site') k
     where s.org_id = o and not s.deleted
  )
  select (
      select p.id from pl p
       where p.kind = 'site'
         and (p.id = jb.sid
              or (jb.sk <> '' and (p.key = jb.sk or jb.sk = any(p.aka))
                  and case when jb.ck = '' then p.cid is null
                           else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid
                                          and (c.key = jb.ck or jb.ck = any(c.aka))) end))
       order by (p.id = jb.sid) desc, (p.key = jb.sk) desc, p.id
       limit 1),
    jb.id, jb.user_id, jb.d, jb.locked, jb.eng, coalesce(jb.n_items, 0), coalesce(jb.n_fails, 0)
  from jb where jb.d is not null
$$;

-- retest_site(org, site) — the site page: every job there, newest first (up to 60), and its
-- marks (up to 50, newest first).
create or replace function public.retest_site(o uuid, site text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare jobs jsonb; mk jsonb;
begin
  perform public._retest_gate(o);
  if site is null or length(site) not between 1 and 80 then raise exception 'patgo_retest_site'; end if;
  select coalesce(jsonb_agg(z.j order by z.d desc, z.job desc), '[]'::jsonb) into jobs from (
    select l.d, l.job, jsonb_strip_nulls(jsonb_build_object('id', l.job, 'u', l.holder, 'on', to_char(l.d, 'YYYY-MM-DD'),
             'who', left(coalesce(nullif(l.eng, ''), nullif(btrim(mm.name), ''), 'Someone'), 80),
             'items', l.items, 'fails', l.fails, 'lk', case when l.locked then true end)) as j
      from public._retest_links(o) l
      left join public.memberships mm on mm.org_id = o and mm.user_id = l.holder
     where l.site = retest_site.site
     order by l.d desc, l.job desc limit 60) z;
  select coalesce(jsonb_agg(public._retest_mark_json(z) order by z.made_at desc, z.id desc), '[]'::jsonb) into mk from (
    select * from public.retest_marks m where m.org_id = o and m.site = retest_site.site
     order by m.made_at desc, m.id desc limit 50) z;
  return jsonb_build_object('jobs', jobs, 'marks', mk);
end;
$$;

-- retest_job(org, holder, job) — one job of the business, to look at.
create or replace function public.retest_job(o uuid, holder uuid, job text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare x public.sessions;
begin
  perform public._retest_gate(o);
  select * into x from public.sessions s where s.user_id = holder and s.id = job and s.org_id = o and not s.deleted;
  if not found then raise exception 'patgo_retest_gone'; end if;
  return jsonb_build_object('doc', x.doc - 'sig' - 'given', 'org', x.org_id);
end;
$$;

revoke all on function public._retest_gate(uuid), public._retest_site_ok(uuid, text),
  public._retest_mark_json(public.retest_marks), public._retest_links(uuid) from public, anon, authenticated;
revoke all on function public.retest_mark(uuid, text, text, text, date, text), public.retest_page(uuid),
  public.retest_site(uuid, text), public.retest_job(uuid, uuid, text) from public, anon;
grant execute on function public.retest_mark(uuid, text, text, text, date, text), public.retest_page(uuid),
  public.retest_site(uuid, text), public.retest_job(uuid, uuid, text) to authenticated;
-- ================================================================ end V190

-- ================================================================ self-checks
drop table if exists _v190_result;
create temp table _v190_result (n int, check_name text, result text);
insert into _v190_result
select 1, 'the marks table is there, closed to everyone but these functions',
  case when to_regclass('public.retest_marks') is not null
        and (select relrowsecurity from pg_class where oid = 'public.retest_marks'::regclass)
        and not has_table_privilege('authenticated', 'public.retest_marks', 'select')
        and not has_table_privilege('anon', 'public.retest_marks', 'select')
       then 'PASS' else 'FAIL' end
union all
select 2, 'signed-in people can call the four; nobody signed out can',
  case when has_function_privilege('authenticated', 'public.retest_mark(uuid, text, text, text, date, text)', 'execute')
        and has_function_privilege('authenticated', 'public.retest_page(uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.retest_site(uuid, text)', 'execute')
        and has_function_privilege('authenticated', 'public.retest_job(uuid, uuid, text)', 'execute')
        and not has_function_privilege('anon', 'public.retest_page(uuid)', 'execute')
        and not has_function_privilege('anon', 'public.retest_mark(uuid, text, text, text, date, text)', 'execute')
        and not has_function_privilege('authenticated', 'public._retest_links(uuid)', 'execute')
       then 'PASS' else 'FAIL' end
union all
select 3, 'only the four kinds of mark and clear',
  case when (select pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid = 'public.retest_marks'::regclass and c.conname = 'retest_marks_k_check')
            like '%booked%notnow%declined%lost%clear%'
       then 'PASS' else 'FAIL' end
union all
select 4, 'the site page matches jobs to sites as the due list does',
  case when (select prosrc from pg_proc where oid = 'public._retest_links(uuid)'::regprocedure) like '%order by (p.id = jb.sid) desc, (p.key = jb.sk) desc, p.id%'
       then 'PASS' else 'FAIL' end
union all
select 5, 'nothing here writes into a job',
  case when not exists (select 1 from pg_proc where proname in ('retest_mark','retest_page','retest_site','retest_job','_retest_links','_retest_gate')
                          and prosrc ilike '%update public.sessions%')
       then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes and shows nothing', 'PASS';   -- proved below

do $f6$
begin
  begin
    perform public.retest_page(gen_random_uuid());
    update _v190_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_retest_signed_out' then update _v190_result set result = 'FAIL' where n = 6; end if;
  end;
  begin
    perform public.retest_mark(gen_random_uuid(), 'x', 'lost', null, null, '');
    update _v190_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_retest_signed_out' then update _v190_result set result = 'FAIL' where n = 6; end if;
  end;
end
$f6$;

select 'F' || n as check, check_name, result from _v190_result order by n;

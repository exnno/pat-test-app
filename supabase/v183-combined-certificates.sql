-- PATGo cloud — V183: the combined certificate
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V183 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). Needs V170's, V171.1's and V172's.
--
-- No job, setting or photo is touched. The result is a short table of checks. Every row
-- must say PASS.

do $need$
begin
  if to_regprocedure('public._cert_row(uuid)') is null or to_regprocedure('public.cert_tester(uuid, text, uuid)') is null
     or to_regprocedure('public._bin_who(uuid)') is null then
    raise exception 'Run supabase/v170-certificates.sql, v171-1-tester.sql and v172-recently-deleted.sql first';
  end if;
end $need$;

-- ================================================================ V183
-- The combined certificate. KEEP IN STEP with supabase/v183-combined-certificates.sql
-- (the same, plus self-checks Y1–Y6). Kept in step by harness 128.
--
-- Round R92 (19 Dec, Peter — 0A 1A 2A 3B 4A 5A 6A 7B 8B, 9A 10A 11A). Several engineers'
-- locked jobs at one client and site, one certificate: its own number from the business's
-- series (V170's counter), remembered here so it is made again with the same number.
--
-- The SET of jobs is the certificate: the same jobs → the same row and number, whoever
-- makes it; a different set → a new one. Closed to the app: read and written only through
-- the functions below, which check the caller's role in the business first.
-- Refusals are patgo_combine_<what>, with :<n> where one job in the list is why (1 = the first).
create table if not exists public.combined_certs (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organisations(id) on delete cascade,
  set_key      text not null,
  cert_no      text,
  site         text not null default '',
  jobs         jsonb not null default '[]'::jsonb,
  sign         text not null default 'business' check (sign in ('business','own')),
  created_at   timestamptz not null default now(),
  created_by   uuid,
  created_name text not null default '',
  made_at      timestamptz,
  made_by      uuid,
  made_name    text not null default '',
  made_role    text not null default '',
  unique (org_id, set_key)
);
alter table public.combined_certs enable row level security;
revoke all on public.combined_certs from anon, authenticated;

-- One client and site, whatever the capitals or spacing. '' = no site: never combined.
create or replace function public._site_key(t text)
returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')))
$$;

-- 1A: the Owner, a Team leader or the Office, in a business of more than one. Asked before
-- anything else, so nobody outside learns whether a job exists.
create or replace function public._combine_may(o uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'patgo_combine_signed_out'; end if;
  if o is null or coalesce(public.my_role(o), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_combine_not_allowed';
  end if;
  if public.org_size(o) < 2 then raise exception 'patgo_combine_solo'; end if;
end;
$$;

-- The jobs at the same client and site as this one, newest first (200 at most), the open
-- ones marked; and the combined certificate this job is on, if it is on one. No items.
create or replace function public.combine_list(holder uuid, job text, org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s record; k text; rows jsonb; c public.combined_certs; cid text;
begin
  perform public._combine_may(org);
  select x.org_id, x.deleted, x.doc into s from public.sessions x where x.user_id = holder and x.id = job;
  if not found or s.deleted then raise exception 'patgo_combine_gone'; end if;
  if s.org_id is distinct from org then raise exception 'patgo_combine_moved'; end if;
  k := public._site_key(s.doc ->> 'site');
  if k = '' then raise exception 'patgo_combine_nosite'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.date desc nulls last, q."user", q.id), '[]'::jsonb) into rows from (
    select x.user_id as "user", x.id, x.doc ->> 'date' as date, x.doc ->> 'name' as name,
           left(coalesce(nullif(btrim(x.doc ->> 'engineer'), ''), nullif(btrim(m.name), ''), 'Someone'), 80) as who,
           x.n_items as items, x.n_fails as fails, (x.doc -> 'locked') is not distinct from 'true'::jsonb as locked,
           x.doc ->> 'certNo' as cert, x.doc -> 'combined' ->> 'no' as comb
      from public.sessions x
      left join public.memberships m on m.org_id = x.org_id and m.user_id = x.user_id
     where x.org_id = org and not x.deleted and public._site_key(x.doc ->> 'site') = k
     order by (x.user_id = holder and x.id = job) desc, x.doc ->> 'date' desc nulls last, x.user_id, x.id
     limit 200) q;
  cid := s.doc -> 'combined' ->> 'id';
  if cid is not null then
    select * into c from public.combined_certs y where y.org_id = org and y.id::text = cid;
  end if;
  return jsonb_build_object('site', s.doc ->> 'site', 'rows', rows,
    'cert', case when c.id is null then null else jsonb_build_object('id', c.id, 'no', c.cert_no, 'at', c.created_at,
      'made_at', c.made_at, 'made_name', c.made_name, 'sign', c.sign, 'jobs', c.jobs) end);
end;
$$;

-- combine_save(org, jobs, …) — check the jobs, give the certificate its number, write it on
-- each job, and answer with the jobs themselves: what is printed is what was checked, in one
-- step. looking = true: check and answer only, nothing written (which numbers are twice).
--   jobs     [{u, id}], 2–40, in the order the caller shows them
--   prefix, pad   how the business writes its numbers; numbered = false: it has numbers off
--   own      signed by the person making it (9A); false = the business's signature
-- Refused: bad, gone, moved, unlocked, site, tester (each names the job), twice (8B — the
-- same asset number on two items). A refusal uses no number.
create or replace function public.combine_save(org uuid, jobs jsonb, prefix text, pad integer, numbered boolean,
                                               own boolean default false, looking boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n integer; i integer; got integer;
  e jsonb; s record; d jsonb; k text; k1 text;
  docs jsonb := '[]'::jsonb; kept jsonb := '[]'::jsonb;
  c public.combined_certs; key text; nm text; rl text; no text; whole jsonb;
  stamp timestamptz := clock_timestamp();
begin
  perform public._combine_may(org);
  if jsonb_typeof(jobs) is distinct from 'array' then raise exception 'patgo_combine_bad'; end if;
  n := jsonb_array_length(jobs);
  if n < 2 or n > 40 or pad is null or pad < 0 or pad > 12 or length(coalesce(prefix, '')) > 50
     or (select count(distinct (x ->> 'u', x ->> 'id')) from jsonb_array_elements(jobs) x) <> n
     or exists (select 1 from jsonb_array_elements(jobs) x
                where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') = ''
                   or coalesce(x ->> 'u', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') then
    raise exception 'patgo_combine_bad';
  end if;
  -- Always locked in one order, so two people at it wait for each other and never deadlock.
  perform 1 from public.sessions x join jsonb_array_elements(jobs) j on x.user_id = (j ->> 'u')::uuid and x.id = j ->> 'id'
    order by x.user_id, x.id for update of x;
  for i in 1..n loop
    e := jobs -> (i - 1);
    select x.org_id, x.deleted, x.doc into s from public.sessions x where x.user_id = (e ->> 'u')::uuid and x.id = e ->> 'id';
    if not found or s.deleted then raise exception 'patgo_combine_gone:%', i; end if;
    if s.org_id is distinct from org then raise exception 'patgo_combine_moved:%', i; end if;
    d := s.doc;
    if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
      raise exception 'patgo_combine_unlocked:%', i;
    end if;
    k := public._site_key(d ->> 'site');
    if i = 1 then k1 := k; end if;
    if k = '' or k <> k1 then raise exception 'patgo_combine_site:%', i; end if;
    -- The tester as it was when the job was locked; an older job's is filled in by V171.1.
    if jsonb_typeof(d -> 'tester') is distinct from 'object' then
      begin d := public.cert_tester((e ->> 'u')::uuid, e ->> 'id', org) -> 'doc';
      exception when others then
        if sqlerrm like 'patgo_certtester_none%' then raise exception 'patgo_combine_tester:%', i; end if;
        raise;
      end;
    end if;
    select coalesce(nullif(btrim(d ->> 'engineer'), ''), nullif(btrim(m.name), ''), 'Someone') into nm
      from (select 1) z left join public.memberships m on m.org_id = org and m.user_id = (e ->> 'u')::uuid;
    docs := docs || jsonb_build_array(jsonb_build_object('u', e ->> 'u', 'id', e ->> 'id', 'who', left(nm, 80), 'doc', d));
    kept := kept || jsonb_build_array(jsonb_build_object('u', lower(e ->> 'u'), 'id', e ->> 'id', 'who', left(nm, 80), 'date', d ->> 'date'));
  end loop;
  if looking then return jsonb_build_object('jobs', docs); end if;

  if exists (select 1 from jsonb_array_elements(docs) x,
               jsonb_array_elements(case when jsonb_typeof(x -> 'doc' -> 'items') = 'array' then x -> 'doc' -> 'items' else '[]'::jsonb end) it
              where public._site_key(it ->> 'assetNo') <> ''
              group by public._site_key(it ->> 'assetNo') having count(*) > 1) then
    raise exception 'patgo_combine_twice';
  end if;

  -- The business's certificate row is the gate (V170): one at a time, so the same jobs are
  -- never two certificates and two certificates never one number.
  perform public._cert_row(org);
  perform 1 from public.cert_settings y where y.org_id = org for update;
  select md5(string_agg((x ->> 'u') || '/' || (x ->> 'id'), '|' order by (x ->> 'u') collate "C", (x ->> 'id') collate "C"))
    into key from jsonb_array_elements(kept) x;
  select w.nm, w.rl into nm, rl from public._bin_who(org) w;
  select * into c from public.combined_certs y where y.org_id = org and y.set_key = key;
  if not found then
    insert into public.combined_certs (org_id, set_key, created_by, created_name)
      values (org, key, me, left(coalesce(nm, 'Someone'), 80)) returning * into c;
  end if;
  if numbered is true and c.cert_no is null then
    update public.cert_settings y set next_no = y.next_no + 1 where y.org_id = org returning y.next_no - 1 into got;
    no := coalesce(prefix, '') || case when length(got::text) >= pad then got::text else lpad(got::text, pad, '0') end;
    if no !~ '^[^[:cntrl:]]{1,60}$' then raise exception 'patgo_combine_bad'; end if;
  else
    no := c.cert_no;
  end if;
  update public.combined_certs y set cert_no = no, jobs = kept, site = left(docs -> 0 -> 'doc' ->> 'site', 400),
         sign = case when own is true then 'own' else 'business' end
    where y.id = c.id returning * into c;
  -- Written on each job (4A): which certificate, and how many jobs. `at` is added when it has
  -- left the maker's device (combine_made). A job already saying so is left alone.
  update public.sessions x
     set doc = x.doc || jsonb_build_object('combined', (case when x.doc -> 'combined' ->> 'id' = c.id::text then x.doc -> 'combined' else '{}'::jsonb end)
               || jsonb_build_object('id', c.id, 'no', c.cert_no, 'n', n)),
         last_modified = now()
    from jsonb_array_elements(kept) j
   where x.user_id = (j ->> 'u')::uuid and x.id = j ->> 'id'
     and (x.doc -> 'combined' ->> 'id' is distinct from c.id::text or x.doc -> 'combined' ->> 'no' is distinct from c.cert_no);
  return jsonb_build_object('id', c.id, 'no', c.cert_no, 'signed', c.created_at, 'read', stamp, 'name', left(coalesce(nm, 'Someone'), 80), 'jobs', docs);
end;
$$;

-- It has left the maker's device (Download or Share). Each job on it says when and by whom.
-- at = when its jobs were READ (combine_save's answer), so a correction made while the
-- preview was open still shows the certificate as out of date. Never in the future, and
-- never back before one already noted.
create or replace function public.combine_made(cert uuid, at timestamptz)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare c public.combined_certs; nm text; rl text; t timestamptz; w text;
begin
  if auth.uid() is null then raise exception 'patgo_combine_signed_out'; end if;
  select * into c from public.combined_certs y where y.id = cert;
  if not found then raise exception 'patgo_combine_not_allowed'; end if;
  perform public._combine_may(c.org_id);
  perform 1 from public.sessions x join jsonb_array_elements(c.jobs) j on x.user_id = (j ->> 'u')::uuid and x.id = j ->> 'id'
    order by x.user_id, x.id for update of x;
  select * into c from public.combined_certs y where y.id = cert for update;
  t := greatest(least(coalesce(at, now()), clock_timestamp()), coalesce(c.made_at, '-infinity'::timestamptz));
  select q.nm, q.rl into nm, rl from public._bin_who(c.org_id) q;
  update public.combined_certs y set made_at = t, made_by = auth.uid(), made_name = left(coalesce(nm, 'Someone'), 80), made_role = coalesce(rl, '')
    where y.id = cert;
  w := to_char(t at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  update public.sessions x
     set doc = x.doc || jsonb_build_object('combined', (x.doc -> 'combined')
               || jsonb_build_object('at', w, 'by', auth.uid(), 'name', left(coalesce(nm, 'Someone'), 80), 'role', coalesce(rl, ''))),
         last_modified = now()
    from jsonb_array_elements(c.jobs) j
   where x.user_id = (j ->> 'u')::uuid and x.id = j ->> 'id' and x.org_id = c.org_id and not x.deleted
     and x.doc -> 'combined' ->> 'id' = cert::text;
  return true;
end;
$$;

revoke all on function public._site_key(text), public._combine_may(uuid) from public, anon, authenticated;
revoke all on function public.combine_list(uuid, text, uuid), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean),
  public.combine_made(uuid, timestamptz) from public, anon;
grant execute on function public.combine_list(uuid, text, uuid), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean),
  public.combine_made(uuid, timestamptz) to authenticated;
-- ================================================================ end V183

-- ================================================================ self-checks
drop table if exists pg_temp._v183_result;
create temp table _v183_result (n int, check_name text, result text);
insert into _v183_result
select 1, 'the combined certificates are closed to the app (functions only)',
  case when (select c.relrowsecurity from pg_class c where c.oid = 'public.combined_certs'::regclass)
        and not has_table_privilege('authenticated', 'public.combined_certs', 'select')
        and not has_table_privilege('authenticated', 'public.combined_certs', 'insert')
        and not has_table_privilege('authenticated', 'public.combined_certs', 'update')
        and not has_table_privilege('anon', 'public.combined_certs', 'select') then 'PASS' else 'FAIL' end
union all
select 2, 'signed-in people may call the three functions; nobody signed out; the helpers not at all',
  case when (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
               from unnest(array['public.combine_list(uuid, text, uuid)', 'public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean)',
                                 'public.combine_made(uuid, timestamptz)']) f)
        and not has_function_privilege('authenticated', 'public._combine_may(uuid)', 'execute')
        and not has_function_privilege('authenticated', 'public._site_key(text)', 'execute') then 'PASS' else 'FAIL' end
union all
select 3, 'each runs with a fixed, empty search path',
  case when (select count(*) = 4 and bool_and(p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=""%')
             from pg_proc p where p.pronamespace = 'public'::regnamespace
               and p.proname in ('_combine_may','combine_list','combine_save','combine_made')) then 'PASS' else 'FAIL' end
union all
select 4, 'one client and site whatever the capitals or spacing',
  case when public._site_key('  Acme  Ltd — Unit 4 ') = public._site_key('ACME Ltd — unit 4')
        and public._site_key('Acme — Unit 4') <> public._site_key('Acme — Unit 5') and public._site_key(null) = '' then 'PASS' else 'FAIL' end
union all
select 5, 'a closed business takes its combined certificates with it',
  case when exists (select 1 from pg_constraint where conrelid = 'public.combined_certs'::regclass
                    and contype = 'f' and confdeltype = 'c') then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it does nothing', 'FAIL';   -- proved below

do $y6$
begin
  perform public.combine_save(gen_random_uuid(), '[]'::jsonb, '', 4, true);
exception when others then
  if sqlerrm = 'patgo_combine_signed_out' then update _v183_result set result = 'PASS' where n = 6; end if;
end
$y6$;
select 'Y' || n as check, check_name, result from _v183_result order by n;

-- PATGo cloud — V184: the Certificates page
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V184 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). Needs V183's.
--
-- No job, certificate, setting or photo is touched, and nothing is added to what is stored.
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regclass('public.combined_certs') is null or to_regprocedure('public._combine_may(uuid)') is null then
    raise exception 'Run supabase/v183-combined-certificates.sql first';
  end if;
end $need$;

-- ================================================================ V184
-- The Certificates page. KEEP IN STEP with supabase/v184-certificates-page.sql (the same, plus
-- self-checks Z1-Z5). Kept in step by harness 129.
--
-- Round R93 (20 Dec, Peter — 1A 2A 3A 4A 5A 6A 7A). No table, no column, no index: an ordinary
-- certificate is found in the job list the phone already holds, so the only thing read here is
-- what that list can't say: the business's combined certificates.

-- certs_combined(org, have) — every combined certificate of a business, newest first (1,000 at
-- most), for its Owner, a Team leader or the Office: {stamp, rows, more}. `have` is the stamp
-- of what the phone holds: nothing changed -> {same: true} and nothing else is sent. A job on
-- one is [person, id, engineer, date], without names for the fields: they'd be most of it.
-- ⚠ Not _combine_may: a business down to one person can still look its old ones up.
create or replace function public.certs_combined(org uuid, have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; n integer; s text;
begin
  if auth.uid() is null then raise exception 'patgo_combine_signed_out'; end if;
  if org is null or coalesce(public.my_role(org), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_combine_not_allowed';
  end if;
  select count(*) into n from public.combined_certs c where c.org_id = org;
  select coalesce(jsonb_agg(q.r order by q.created_at desc, q.id), '[]'::jsonb) into rows from (
    select c.created_at, c.id, jsonb_build_object('id', c.id, 'no', c.cert_no, 'site', c.site, 'sign', c.sign,
             'at', to_char(c.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
             'made', to_char(c.made_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'by', c.made_name, 'role', c.made_role,
             'jobs', (select coalesce(jsonb_agg(jsonb_build_array(j ->> 'u', j ->> 'id', j ->> 'who', j ->> 'date') order by o), '[]'::jsonb)
                        from jsonb_array_elements(c.jobs) with ordinality z(j, o))) as r
      from public.combined_certs c where c.org_id = org
     order by c.created_at desc, c.id limit 1000) q;
  s := md5(org::text || n || rows::text);
  if s = have then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', s, 'rows', rows, 'more', n > 1000);
end;
$$;

-- combine_save RE-MADE (V183's, whole). Two things added, both marked V184: a job on a newer
-- certificate keeps naming the newer (6A), and the answer says which jobs name this one.
-- ⚠ Re-running supabase/v183-combined-certificates.sql puts the older one back: run
-- supabase/v184-certificates-page.sql again after it.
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
  -- V184 (6A): and so is a job that has since gone onto a NEWER one that was sent: this is an
  -- older certificate made again, and the job goes on naming the newer.
  update public.sessions x
     set doc = x.doc || jsonb_build_object('combined', (case when x.doc -> 'combined' ->> 'id' = c.id::text then x.doc -> 'combined' else '{}'::jsonb end)
               || jsonb_build_object('id', c.id, 'no', c.cert_no, 'n', n)),
         last_modified = now()
    from jsonb_array_elements(kept) j
   where x.user_id = (j ->> 'u')::uuid and x.id = j ->> 'id'
     and (x.doc -> 'combined' ->> 'id' is distinct from c.id::text or x.doc -> 'combined' ->> 'no' is distinct from c.cert_no)
     and not exists (select 1 from public.combined_certs y where y.org_id = org and y.id::text = x.doc -> 'combined' ->> 'id'
                       and y.made_at is not null and y.created_at > c.created_at);
  -- on: whether the job names this certificate, so the phone needn't read it all again.
  select coalesce(jsonb_agg(q.x || jsonb_build_object('on', coalesce(s2.doc -> 'combined' ->> 'id' = c.id::text, false)) order by q.ord), '[]'::jsonb) into docs
    from jsonb_array_elements(docs) with ordinality q(x, ord)
    left join public.sessions s2 on s2.user_id = (q.x ->> 'u')::uuid and s2.id = q.x ->> 'id';
  return jsonb_build_object('id', c.id, 'no', c.cert_no, 'signed', c.created_at, 'read', stamp, 'name', left(coalesce(nm, 'Someone'), 80), 'jobs', docs);
end;
$$;

revoke all on function public.certs_combined(uuid, text), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean) from public, anon;
grant execute on function public.certs_combined(uuid, text), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean) to authenticated;
-- ================================================================ end V184

-- ================================================================ self-checks
drop table if exists pg_temp._v184_result;
create temp table _v184_result (n int, check_name text, result text);
insert into _v184_result
select 1, 'signed-in people may call the two functions; nobody signed out',
  case when (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
               from unnest(array['public.certs_combined(uuid, text)', 'public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean)']) f)
       then 'PASS' else 'FAIL' end
union all
select 2, 'each runs with a fixed, empty search path',
  case when (select count(*) = 2 and bool_and(p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=""%')
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('certs_combined','combine_save')) then 'PASS' else 'FAIL' end
union all
select 3, 'the combined certificates are still closed to the app (functions only)',
  case when not has_table_privilege('authenticated', 'public.combined_certs', 'select')
        and not has_table_privilege('anon', 'public.combined_certs', 'select') then 'PASS' else 'FAIL' end
union all
select 4, 'a job on a newer certificate keeps naming the newer',
  case when (select p.prosrc like '%y.made_at is not null and y.created_at > c.created_at%' from pg_proc p
             where p.oid = 'public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean)'::regprocedure) then 'PASS' else 'FAIL' end
union all
select 5, 'with nobody signed in it answers nothing', 'FAIL';   -- proved below

do $z5$
begin
  perform public.certs_combined(gen_random_uuid());
exception when others then
  if sqlerrm = 'patgo_combine_signed_out' then update _v184_result set result = 'PASS' where n = 5; end if;
end
$z5$;
select 'Z' || n as check, check_name, result from _v184_result order by n;

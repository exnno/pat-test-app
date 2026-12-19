-- PATGo cloud — V182: certificates signed by the engineer who tested
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V182 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). Needs V154's and V170's.
--
-- No job, setting or photo is touched. The result is a short table of checks. Every row
-- must say PASS.

do $need$
begin
  if to_regclass('public.cert_settings') is null or to_regprocedure('public.patgo_safe_picture(jsonb)') is null then
    raise exception 'Run supabase/v154-safe-ids.sql and supabase/v170-certificates.sql first';
  end if;
end $need$;

-- ================================================================ V182
-- Signed by the engineer who tested. KEEP IN STEP with supabase/v182-signatures.sql (the
-- same, plus self-checks W1–W4). Kept in step by harness 126.
--
-- Round R91 (19 Dec, Peter — 1A 2B 3A 4A 5B 6A 7B). The switch is `signBy` in the
-- business's certificate settings (V170: its Owner or Office), so there is no table here.
-- The engineer's signature is one of their own records ('settings_signature', a picture by
-- V154's rule); the copy in a job is `sig` {img, at}, written by their phone at lock.

-- Which of my businesses have the engineer sign. Any member: the phone asks for a missing
-- signature as a job is locked. Ids only — never the settings.
create or replace function public.business_signing()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.org_id order by m.org_id), '{}'::uuid[])
    from public.memberships m join public.cert_settings c on c.org_id = m.org_id
   where m.user_id = (select auth.uid()) and c.settings ->> 'signBy' = 'engineer'
$$;
revoke all on function public.business_signing() from public, anon;
grant execute on function public.business_signing() to authenticated;

-- V154's check on every job, re-made whole: and a signature in it is a small picture or
-- nothing (it prints on the office's certificate and shows on other people's screens).
-- The constraint (sessions_safe_ids) calls it by name; no job already stored has one.
-- ⚠ Re-running v154-safe-ids.sql puts the older one back: run v182-signatures.sql again.
create or replace function public.patgo_job_ok(job_id text, doc jsonb) returns boolean
language sql immutable as $$
  select public.patgo_safe_id(job_id)
     and (jsonb_typeof(doc -> 'items') is distinct from 'array'
          or not exists (
            select 1 from jsonb_array_elements(doc -> 'items') e
            where jsonb_typeof(e) = 'object' and not public.patgo_safe_item_id(e -> 'id')))
     and (doc -> 'sig' is null
          or (jsonb_typeof(doc -> 'sig') = 'object'
              and public.patgo_safe_picture(doc -> 'sig' -> 'img')
              and length(coalesce(doc #>> '{sig,img}', '')) <= 20000))
$$;
-- ================================================================ end V182

-- ================================================================ self-checks
drop table if exists pg_temp._v182_result;
create temp table _v182_result (n int, check_name text, result text);
insert into _v182_result
select 1, 'signed-in people may ask which businesses have the engineer sign; nobody signed out',
  case when has_function_privilege('authenticated', 'public.business_signing()', 'execute')
        and not has_function_privilege('anon', 'public.business_signing()', 'execute') then 'PASS' else 'FAIL' end
union all
select 2, 'it runs with a fixed, empty search path',
  case when (select p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=""%'
             from pg_proc p where p.oid = 'public.business_signing()'::regprocedure) then 'PASS' else 'FAIL' end
union all
select 3, 'a job may carry a signature only as a small picture',
  case when public.patgo_job_ok('a', '{"items":[]}')
        and public.patgo_job_ok('a', '{"sig":{"img":"data:image/png;base64,AAAA"}}')
        and not public.patgo_job_ok('a', '{"sig":{"img":"https://x/y.png"}}')
        and not public.patgo_job_ok('a', '{"sig":"x"}')
        and not public.patgo_job_ok('a', jsonb_build_object('sig', jsonb_build_object('img', 'data:image/png;base64,' || repeat('A', 20000))))
        and not public.patgo_job_ok('a b', '{}')
        and not public.patgo_job_ok('a', '{"items":[{"id":"a b"}]}') then 'PASS' else 'FAIL' end
union all
select 4, 'every job sent is still checked',
  case when exists (select 1 from pg_constraint where conname = 'sessions_safe_ids' and conrelid = 'public.sessions'::regclass
                    and pg_get_constraintdef(oid) like '%patgo_job_ok%') then 'PASS' else 'FAIL' end;
select 'W' || n as check, check_name, result from _v182_result order by n;

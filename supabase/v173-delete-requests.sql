-- PATGo cloud — V173: a Team leader's or the Office's delete, as a request the Owner approves
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, AFTER the V173 app files are up (and V172's SQL —
-- this needs Recently deleted): Dashboard → SQL Editor → New query → paste this
-- whole file → Run. Safe to run again. A new project gets the same from
-- schema.sql (its last section).
--
-- Locked 21 Nov (Peter — R84 "1A 2A 3A 4A 5A 6A 7A 8A"): a Team leader or the
-- Office asks; the job stays put; the Owner approves (the V172 delete — Recently
-- deleted for 30 days) or refuses (the asker is told once). The result is a short
-- table of checks. Every row must say PASS.

do $need$
begin
  if to_regclass('public.job_bin') is null then
    raise exception 'Run supabase/v172-recently-deleted.sql first — V173 builds on Recently deleted.';
  end if;
end
$need$;

-- ================================================================ V173
-- A Team leader's or the Office's delete: a request the Owner approves. KEEP IN
-- STEP with supabase/v173-delete-requests.sql (the same, plus self-checks L1–L6).
-- Kept in step by harness 115.
--
-- Round R84 (21 Nov, Peter — 1A 2A 3A 4A 5A 6A 7A 8A, the defaults): on someone
-- else's job in the business a Team leader or the Office ASKS (an optional
-- one-line reason, 7A); the job stays where it is. Only the Owner decides (2A):
-- on the Business page's "Waiting for your approval" (the Jobs list counts it) or
-- on the look-only job (1A). Approve = V172's own delete (bin_job — the full
-- confirm sheet, 6A), which closes the request as 'deleted'; Refuse = closed
-- 'refused' and the asker is told once (5A — told_at). The asker may take a
-- waiting request back (3A). The engineer's phone shows nothing (4A). In app
-- only — no email (8A).
-- HOW. One table (job_delete_requests), its rows kept for good — the trail of
-- who asked, why, who decided and when (O-e). No grants: read and written only
-- through the functions below. A request whose job leaves the business or is
-- deleted some other way is closed 'dropped' by a trigger on sessions.

create table if not exists public.job_delete_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,              -- the job's holder (no foreign key: the trail outlives them)
  session_id      text not null,
  org_id          uuid not null,
  reason          text not null default '',
  requested_by    uuid not null,
  requested_name  text not null default '',
  requested_role  text not null default '',
  requested_at    timestamptz not null default clock_timestamp(),
  status          text not null default 'waiting'
                  check (status in ('waiting','deleted','refused','cancelled','dropped')),
  decided_by      uuid,
  decided_name    text,
  decided_role    text,
  decided_at      timestamptz,
  told_at         timestamptz                 -- the asker has been told it was refused (5A)
);
-- One waiting request per job at a time.
create unique index if not exists job_delete_requests_one on public.job_delete_requests (user_id, session_id)
  where status = 'waiting';
create index if not exists job_delete_requests_org on public.job_delete_requests (org_id) where status = 'waiting';
create index if not exists job_delete_requests_asker on public.job_delete_requests (requested_by, requested_at desc);
alter table public.job_delete_requests enable row level security;
revoke all on public.job_delete_requests from anon, authenticated;

-- ---------------------------------------------------------------- asking
-- ask_job_delete(holder, job, org, reason) — a Team leader or the Office of the
-- job's business, on someone ELSE's job (their own goes straight to V172's delete).
-- Refused (raise — nothing written):
--   patgo_delreq_signed_out  nobody signed in
--   patgo_delreq_bad         no job named
--   patgo_delreq_role        not a Team leader / the Office there (the Owner just deletes) — checked first
--   patgo_delreq_gone        no such job in the cloud, deleted, or in Recently deleted
--   patgo_delreq_moved       the job is no longer in the business the caller was looking at
--   patgo_delreq_own         the caller's own job
--   patgo_delreq_waiting     a request for this job is already waiting
-- Answer: the request's id.
create or replace function public.ask_job_delete(holder uuid, job text, org uuid, reason text default '')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  nm text; rl text;
  rid uuid;
begin
  if me is null then raise exception 'patgo_delreq_signed_out'; end if;
  if holder is null or coalesce(job, '') = '' or org is null then raise exception 'patgo_delreq_bad'; end if;
  -- the role FIRST: nobody outside the business learns whether a job exists
  if coalesce(public.my_role(org) in ('team_leader','office'), false) is not true then
    raise exception 'patgo_delreq_role';
  end if;
  if holder = me then raise exception 'patgo_delreq_own'; end if;
  select x.org_id, x.deleted into s from public.sessions x where x.user_id = holder and x.id = job;
  if not found or s.deleted or public._bin_live(holder, job) then raise exception 'patgo_delreq_gone'; end if;
  if s.org_id is distinct from org then raise exception 'patgo_delreq_moved'; end if;
  select w.nm, w.rl into nm, rl from public._bin_who(org) w;
  begin
    insert into public.job_delete_requests (user_id, session_id, org_id, reason, requested_by, requested_name, requested_role)
    values (holder, job, org, left(btrim(regexp_replace(coalesce(reason, ''), '\s+', ' ', 'g')), 120),
            me, left(coalesce(nm, 'Someone'), 80), coalesce(rl, ''))
    returning id into rid;
  exception when unique_violation then
    raise exception 'patgo_delreq_waiting';
  end;
  return rid;
end;
$$;

-- Take it back (3A): only the person who asked, only while it waits. Answer: how
-- it stands now ('cancelled', or how it had already ended).
create or replace function public.cancel_job_delete(req uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); r record;
begin
  if me is null then raise exception 'patgo_delreq_signed_out'; end if;
  select * into r from public.job_delete_requests q where q.id = req for update;
  if not found or r.requested_by is distinct from me then raise exception 'patgo_delreq_not_yours'; end if;
  if r.status <> 'waiting' then return r.status; end if;
  update public.job_delete_requests
     set status = 'cancelled', decided_by = me, decided_name = r.requested_name,
         decided_role = r.requested_role, decided_at = clock_timestamp()
   where id = req;
  return 'cancelled';
end;
$$;

-- Refuse (2A, 5A): the Owner of the job's business, never the asker. Approve is
-- bin_job itself (below). Answer: 'refused', or how it had already ended.
create or replace function public.refuse_job_delete(req uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); r record; nm text; rl text;
begin
  if me is null then raise exception 'patgo_delreq_signed_out'; end if;
  select * into r from public.job_delete_requests q where q.id = req for update;
  if not found then raise exception 'patgo_delreq_gone'; end if;
  if r.requested_by = me or coalesce(public.my_role(r.org_id), '') <> 'owner' then
    raise exception 'patgo_delreq_owner';
  end if;
  if r.status <> 'waiting' then return r.status; end if;
  select w.nm, w.rl into nm, rl from public._bin_who(r.org_id) w;
  update public.job_delete_requests
     set status = 'refused', decided_by = me, decided_name = left(coalesce(nm, 'Someone'), 80),
         decided_role = coalesce(rl, ''), decided_at = clock_timestamp()
   where id = req;
  return 'refused';
end;
$$;

-- The asker has seen "refused" (5A — the toast once, on any of their phones).
create or replace function public.delete_requests_told(ids uuid[])
returns integer language sql volatile security definer set search_path = '' as $$
  with d as (
    update public.job_delete_requests q set told_at = clock_timestamp()
     where q.id = any(coalesce(ids, '{}'::uuid[])) and q.requested_by = auth.uid()
       and q.status = 'refused' and q.told_at is null
    returning 1)
  select count(*)::integer from d
$$;

-- ---------------------------------------------------------------- the phone's view
-- One read for both sides:
--   kind 'decide' — waiting requests the caller (the Owner) decides: the job still
--                   live in the business, asked by someone else.
--   kind 'mine'   — the caller's own requests: the latest per job, last 30 days,
--                   waiting or refused (what the look-only job and the toast need).
-- The job's details come with a 'decide' row so the Owner's confirm sheet (6A)
-- can be shown from the Business page without opening the job.
create or replace function public.delete_requests()
returns table (id uuid, kind text, business_id uuid, holder uuid, job_id text, job text, client text,
               job_date text, items integer, photos integer, cert text, locked boolean, engineer text,
               asker text, asker_role text, reason text, status text, requested_at timestamptz,
               decided_name text, decided_role text, decided_at timestamptz, told boolean)
language sql stable security definer set search_path = '' as $$
  select q.id, 'decide', q.org_id, q.user_id, q.session_id,
         left(coalesce(nullif(btrim(s.doc ->> 'site'), ''), nullif(btrim(s.doc ->> 'name'), ''), ''), 120),
         left(coalesce(btrim(s.doc ->> 'client'), ''), 120),
         left(coalesce(s.doc ->> 'date', ''), 10),
         case when jsonb_typeof(s.doc -> 'items') = 'array' then jsonb_array_length(s.doc -> 'items') else 0 end,
         (select count(*)::integer from public.photos p
           where p.user_id = q.user_id and p.session_id = q.session_id and not p.deleted),
         left(coalesce(s.doc ->> 'certNo', ''), 40),
         coalesce(s.doc ->> 'locked', '') = 'true',
         coalesce((select nullif(btrim(hm.name), '') from public.memberships hm
                    where hm.org_id = q.org_id and hm.user_id = q.user_id), ''),
         q.requested_name, q.requested_role, q.reason, q.status, q.requested_at,
         null::text, null::text, null::timestamptz, false
  from public.job_delete_requests q
  join public.sessions s on s.user_id = q.user_id and s.id = q.session_id
  where q.status = 'waiting'
    and not s.deleted and s.org_id = q.org_id
    and q.requested_by is distinct from auth.uid()
    and coalesce(public.my_role(q.org_id) = 'owner', false)
  union all
  select * from (
    select distinct on (q.user_id, q.session_id)
           q.id, 'mine', q.org_id, q.user_id, q.session_id,
           left(coalesce((select coalesce(nullif(btrim(s2.doc ->> 'site'), ''), nullif(btrim(s2.doc ->> 'name'), ''))
                            from public.sessions s2 where s2.user_id = q.user_id and s2.id = q.session_id and not s2.deleted), ''), 120),
           '', '', 0, 0, '', false, '',
           q.requested_name, q.requested_role, q.reason, q.status, q.requested_at,
           q.decided_name, q.decided_role, q.decided_at, q.told_at is not null
    from public.job_delete_requests q
    where q.requested_by = auth.uid() and q.requested_at > now() - interval '30 days'
    order by q.user_id, q.session_id, q.requested_at desc, q.id
  ) m
  where m.status in ('waiting','refused')
$$;

-- ---------------------------------------------------------------- the trail kept true
-- A job deleted some other way, or gone to another business, while a request
-- waits: the request is closed 'dropped' (nobody is asked to decide a job that
-- isn't there). bin_job closes its own as 'deleted' FIRST, so this finds none.
create or replace function public.delete_request_drop()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.job_delete_requests q
     set status = 'dropped', decided_at = clock_timestamp()
   where q.user_id = new.user_id and q.session_id = new.id and q.status = 'waiting';
  return null;
end;
$$;
drop trigger if exists delete_request_drop on public.sessions;
create trigger delete_request_drop after update of deleted, org_id on public.sessions
  for each row when ((new.deleted and not old.deleted) or new.org_id is distinct from old.org_id)
  execute function public.delete_request_drop();

-- ---------------------------------------------------------------- the delete, again
-- V172's bin_job, with one line more: a waiting request for the job is closed as
-- 'deleted' by whoever deleted it — so the Owner's Approve IS the delete (6A: the
-- same confirm sheet, the same checks), and the Owner deleting a job someone has
-- asked about closes the request too. Everything else exactly as V172.
create or replace function public.bin_job(holder uuid, job text, org uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  nm text; rl text;
  stamp text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  ph jsonb;
begin
  if me is null then raise exception 'patgo_bin_signed_out'; end if;
  if holder is null or coalesce(job, '') = '' then raise exception 'patgo_bin_bad'; end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted or public._bin_live(holder, job) then raise exception 'patgo_bin_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_bin_moved'; end if;
  if holder = me then
    if not public.can_wipe(s.org_id) then raise exception 'patgo_bin_not_allowed'; end if;
  elsif s.org_id is null or coalesce(public.my_role(s.org_id), '') <> 'owner' then
    raise exception 'patgo_bin_not_allowed';
  end if;
  select w.nm, w.rl into nm, rl from public._bin_who(s.org_id) w;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'path', p.storage_path) order by p.id), '[]'::jsonb)
    into ph from public.photos p
    where p.user_id = holder and p.session_id = job and not p.deleted;
  insert into public.job_bin (user_id, id, org_id, doc, fp, last_modified, photos,
                              binned_by, binned_name, binned_role)
  values (holder, job, s.org_id, s.doc, s.fp, s.last_modified, ph,
          me, left(coalesce(nm, 'Someone'), 80), coalesce(rl, ''));
  -- V173: a waiting request is answered by this delete (before the row turns marker).
  update public.job_delete_requests q
     set status = 'deleted', decided_by = me, decided_name = left(coalesce(nm, 'Someone'), 80),
         decided_role = coalesce(rl, ''), decided_at = clock_timestamp()
   where q.user_id = holder and q.session_id = job and q.status = 'waiting';
  update public.photos p set deleted = true, last_modified = now()
    where p.user_id = holder and p.session_id = job and not p.deleted;
  update public.sessions x
     set deleted = true, fp = null, last_modified = now(),
         doc = jsonb_build_object('binnedAt', stamp, 'binnedBy', left(coalesce(nm, 'Someone'), 80), 'binnedRole', coalesce(rl, ''))
   where x.user_id = holder and x.id = job;
  return jsonb_build_object('photos', jsonb_array_length(ph), 'at', stamp);
end;
$$;

revoke all on function public.ask_job_delete(uuid, text, uuid, text), public.cancel_job_delete(uuid),
  public.refuse_job_delete(uuid), public.delete_requests_told(uuid[]), public.delete_requests() from public, anon;
grant execute on function public.ask_job_delete(uuid, text, uuid, text), public.cancel_job_delete(uuid),
  public.refuse_job_delete(uuid), public.delete_requests_told(uuid[]), public.delete_requests() to authenticated;
revoke all on function public.delete_request_drop() from public, anon, authenticated;
revoke all on function public.bin_job(uuid, text, uuid) from public, anon;
grant execute on function public.bin_job(uuid, text, uuid) to authenticated;
-- ================================================================ end V173

-- ================================================================ self-checks
drop table if exists pg_temp._v173_result;
create temp table _v173_result (n int, check_name text, result text);
insert into _v173_result
select 1, 'the request functions are there for a signed-in person, closed to everyone else',
  case when has_function_privilege('authenticated', 'public.ask_job_delete(uuid, text, uuid, text)', 'execute')
        and has_function_privilege('authenticated', 'public.cancel_job_delete(uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.refuse_job_delete(uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.delete_requests()', 'execute')
        and has_function_privilege('authenticated', 'public.delete_requests_told(uuid[])', 'execute')
        and not has_function_privilege('anon', 'public.ask_job_delete(uuid, text, uuid, text)', 'execute')
        and not has_function_privilege('anon', 'public.refuse_job_delete(uuid)', 'execute')
        and not has_function_privilege('anon', 'public.delete_requests()', 'execute')
        and not has_function_privilege('authenticated', 'public.delete_request_drop()', 'execute')
       then 'PASS' else 'FAIL' end
union all
select 2, 'the requests can''t be read or changed directly by anyone signed in',
  case when (select relrowsecurity from pg_class where oid = 'public.job_delete_requests'::regclass)
        and not has_table_privilege('authenticated', 'public.job_delete_requests', 'select')
        and not has_table_privilege('authenticated', 'public.job_delete_requests', 'update')
        and not has_table_privilege('anon', 'public.job_delete_requests', 'select')
       then 'PASS' else 'FAIL' end
union all
select 3, 'only a Team leader or the Office asks; only the Owner refuses',
  case when (select prosrc from pg_proc where oid = 'public.ask_job_delete(uuid, text, uuid, text)'::regprocedure)
            like '%in (''team_leader'',''office'')%'
        and (select prosrc from pg_proc where oid = 'public.refuse_job_delete(uuid)'::regprocedure)
            like '%<> ''owner''%'
       then 'PASS' else 'FAIL' end
union all
select 4, 'the Owner''s delete answers a waiting request',
  case when (select prosrc from pg_proc where oid = 'public.bin_job(uuid, text, uuid)'::regprocedure)
            like '%set status = ''deleted''%'
       then 'PASS' else 'FAIL' end
union all
select 5, 'a job deleted or moved some other way closes its request',
  case when exists (select 1 from pg_trigger where tgname = 'delete_request_drop' and tgrelid = 'public.sessions'::regclass)
       then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes nothing', 'PASS';   -- proved below

-- L6, properly: called with nobody signed in, each refuses before reading anything.
do $l6$
begin
  begin
    perform public.ask_job_delete(gen_random_uuid(), 'x', gen_random_uuid(), '');
    update _v173_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_delreq_signed_out' then update _v173_result set result = 'FAIL' where n = 6; end if;
  end;
  begin
    perform public.cancel_job_delete(gen_random_uuid());
    update _v173_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_delreq_signed_out' then update _v173_result set result = 'FAIL' where n = 6; end if;
  end;
  begin
    perform public.refuse_job_delete(gen_random_uuid());
    update _v173_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_delreq_signed_out' then update _v173_result set result = 'FAIL' where n = 6; end if;
  end;
end
$l6$;

select 'L' || n as check, check_name, result from _v173_result order by n;

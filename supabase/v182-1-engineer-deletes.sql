-- PATGo cloud — V182.1: an engineer deletes in a team
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V182.1 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). Needs V173's.
--
-- No job, setting or photo is touched. The result is a short table of checks. Every row
-- must say PASS.

do $need$
begin
  if to_regprocedure('public.delete_requests()') is null then
    raise exception 'Run supabase/v173-delete-requests.sql first';
  end if;
end $need$;

-- ================================================================ V182.1
-- An engineer deletes in a team. KEEP IN STEP with supabase/v182-1-engineer-deletes.sql
-- (the same, plus self-checks X1–X6). Kept in step by harness 127.
--
-- Peter, 19 Dec — F1 A, F2 A. Since V113 the cloud has refused every delete an Engineer's
-- phone sent in a business of two or more, and the phone took that for a failed sync and
-- tried again for ever, holding up what came after it. Now:
--   F1  a job: the engineer ASKS, like a Team leader does (V173); the Owner decides. An
--       empty, unlocked job of their own simply goes (V181 5A said it always could).
--   F2  a photo of their own: theirs to take off until the job is locked.
-- ⚠ Re-running v113-organisations.sql puts wipe_guard and can_wipe_photo_file back as they
--   were, and v173-delete-requests.sql ask_job_delete: run this file again after either.

-- Was this job of u's still open at that moment? No live row = nothing to protect. A locked
-- one: open only for what was taken off BEFORE it was locked (off the phone with no signal,
-- then locked, then sent). A lock with no readable time counts as always locked.
create or replace function public._job_open_at(u uuid, j text, at timestamptz)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare d jsonb; t timestamptz;
begin
  select s.doc into d from public.sessions s where s.user_id = u and s.id = j and not s.deleted;
  if not found or (d -> 'locked') is distinct from 'true'::jsonb then return true; end if;
  if at is null then return false; end if;
  begin t := (d ->> 'lockedAt')::timestamptz; exception when others then return false; end;
  return t is not null and at < t;
end;
$$;
revoke all on function public._job_open_at(uuid, text, timestamptz) from public, anon, authenticated;

-- V113's guard, re-made: the same refusal, less the two things an engineer may do.
create or replace function public.wipe_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted and not old.deleted and not public.can_wipe(new.org_id) then
    if new.user_id = auth.uid() and public.my_role(new.org_id) is not null then
      if tg_table_name = 'photos' then
        if public._job_open_at(old.user_id, old.session_id, null)
           or coalesce(current_setting('patgo.photo_drop', true), '') = old.user_id::text || '/' || old.id then
          return new;
        end if;
      elsif tg_table_name = 'sessions' then
        if (to_jsonb(old) -> 'doc' -> 'locked') is distinct from 'true'::jsonb
           and public.job_item_count(to_jsonb(old) -> 'doc') = 0 then
          return new;
        end if;
      end if;
    end if;
    raise exception 'PATGo: only the business owner, a team leader or the office can delete this from the cloud'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- The photo's FILE goes after its row: once the row is marked deleted (the guard let it),
-- its own person may remove the file. A job in Recently deleted still keeps its files
-- (V172's restrictive rule).
create or replace function public.can_wipe_photo_file(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select bool_and(public.can_wipe(p.org_id) or (p.deleted and public.my_role(p.org_id) is not null))
       from public.photos p
      where p.user_id = auth.uid()
        and p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg'))),
    public.can_wipe(public.default_org(auth.uid())))
$$;

-- photos_drop(list) — the caller's own photos, each {id, at}: at = when it was taken off on
-- the phone. Each judged by itself, so one that must stay never holds up the rest. Answers
-- the ids that STAY (their job was locked first). 200 a call.
create or replace function public.photos_drop(list jsonb)
returns text[] language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); e jsonb; p record; t timestamptz; kept text[] := '{}';
begin
  if me is null then raise exception 'patgo_drop_signed_out'; end if;
  if jsonb_typeof(list) is distinct from 'array' or jsonb_array_length(list) > 200 then raise exception 'patgo_drop_bad'; end if;
  for e in select x from jsonb_array_elements(list) x loop
    select q.id, q.session_id, q.org_id into p from public.photos q
      where q.user_id = me and q.id = e ->> 'id' and not q.deleted for update;
    if not found then continue; end if;
    begin t := least((e ->> 'at')::timestamptz, now()); exception when others then t := null; end;
    if not public.can_wipe(p.org_id)
       and (public.my_role(p.org_id) is null or not public._job_open_at(me, p.session_id, t)) then
      kept := kept || p.id::text;
      continue;
    end if;
    perform set_config('patgo.photo_drop', me::text || '/' || p.id, true);
    update public.photos q set deleted = true, last_modified = now() where q.user_id = me and q.id = p.id;
    perform set_config('patgo.photo_drop', '', true);
  end loop;
  return kept;
end;
$$;

-- Asking, re-made: a Team leader or the Office about someone ELSE's job (V173), and now an
-- Engineer about their OWN. Still patgo_delreq_role for anyone else, checked first.
create or replace function public.ask_job_delete(holder uuid, job text, org uuid, reason text default '')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mine text;
  s record;
  nm text; rl text;
  rid uuid;
begin
  if me is null then raise exception 'patgo_delreq_signed_out'; end if;
  if holder is null or coalesce(job, '') = '' or org is null then raise exception 'patgo_delreq_bad'; end if;
  -- the role FIRST: nobody outside the business learns whether a job exists
  mine := coalesce(public.my_role(org), '');
  if not (mine in ('team_leader','office') or (mine = 'engineer' and holder = me)) then
    raise exception 'patgo_delreq_role';
  end if;
  if holder = me and public.can_wipe(org) then raise exception 'patgo_delreq_own'; end if;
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

-- job_drop(job) — a delete already made on the caller's phone, settled without ever being an
-- error: 'deleted' (theirs to delete — the ordinary marker), 'asked' (it stays; the Owner has
-- been asked, or already had been), 'gone' (not in the cloud), 'left' (not their business now).
create or replace function public.job_drop(job text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); s record;
begin
  if me is null then raise exception 'patgo_drop_signed_out'; end if;
  select x.* into s from public.sessions x where x.user_id = me and x.id = job for update;
  if not found or s.deleted then return 'gone'; end if;
  if public.my_role(s.org_id) is null then return 'left'; end if;
  if public.can_wipe(s.org_id)
     or ((s.doc -> 'locked') is distinct from 'true'::jsonb and public.job_item_count(s.doc) = 0) then
    update public.sessions x set deleted = true, doc = '{}'::jsonb, fp = null, last_modified = now()
      where x.user_id = me and x.id = job;
    return 'deleted';
  end if;
  begin
    perform public.ask_job_delete(me, job, s.org_id, '');
  exception when others then
    if sqlerrm <> 'patgo_delreq_waiting' then raise; end if;
  end;
  return 'asked';
end;
$$;

revoke all on function public.photos_drop(jsonb), public.job_drop(text),
  public.ask_job_delete(uuid, text, uuid, text) from public, anon;
grant execute on function public.photos_drop(jsonb), public.job_drop(text),
  public.ask_job_delete(uuid, text, uuid, text) to authenticated;
-- ================================================================ end V182.1

-- ================================================================ self-checks
drop table if exists pg_temp._v1821_result;
create temp table _v1821_result (n int, check_name text, result text);
insert into _v1821_result
select 1, 'signed-in people may settle a delete; nobody signed out',
  case when has_function_privilege('authenticated', 'public.job_drop(text)', 'execute')
        and has_function_privilege('authenticated', 'public.photos_drop(jsonb)', 'execute')
        and has_function_privilege('authenticated', 'public.ask_job_delete(uuid, text, uuid, text)', 'execute')
        and not has_function_privilege('anon', 'public.job_drop(text)', 'execute')
        and not has_function_privilege('anon', 'public.photos_drop(jsonb)', 'execute')
        and not has_function_privilege('anon', 'public.ask_job_delete(uuid, text, uuid, text)', 'execute') then 'PASS' else 'FAIL' end
union all
select 2, 'the helper is closed to the app',
  case when not has_function_privilege('authenticated', 'public._job_open_at(uuid, text, timestamptz)', 'execute')
        and not has_function_privilege('anon', 'public._job_open_at(uuid, text, timestamptz)', 'execute') then 'PASS' else 'FAIL' end
union all
select 3, 'each runs with a fixed, empty search path',
  case when (select count(*) = 6 from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('_job_open_at','wipe_guard','can_wipe_photo_file','photos_drop','ask_job_delete','job_drop')
             and p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=""%') then 'PASS' else 'FAIL' end
union all
select 4, 'deletes of jobs and photos are still guarded',
  case when (select count(*) = 2 from pg_trigger where tgname = 'wipe_guard' and not tgisinternal and tgenabled <> 'D'
             and tgrelid in ('public.sessions'::regclass, 'public.photos'::regclass)) then 'PASS' else 'FAIL' end
union all
select 5, 'an engineer may ask about their own job',
  case when (select prosrc from pg_proc where oid = 'public.ask_job_delete(uuid, text, uuid, text)'::regprocedure)
            like '%mine = ''engineer'' and holder = me%' then 'PASS' else 'FAIL' end
union all
select 6, 'a job in Recently deleted still keeps its photo files',
  case when exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and policyname = 'photo files in Recently deleted' and permissive = 'RESTRICTIVE') then 'PASS' else 'FAIL' end;
select 'X' || n as check, check_name, result from _v1821_result order by n;

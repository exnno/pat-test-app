-- PATGo cloud — V185: the office gives out jobs
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before or after the V185 app files go up: Dashboard → SQL
-- Editor → New query → paste this whole file → Run. Safe to run again. A new project gets
-- the same from schema.sql (its last section). Needs V184's.
--
-- No job, certificate, setting or photo is touched.
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.certs_combined(uuid, text)') is null or to_regprocedure('public._place_clean(text)') is null
     or to_regprocedure('public._bin_who(uuid)') is null then
    raise exception 'Run supabase/v184-certificates-page.sql first';
  end if;
end $need$;

-- ================================================================ V185
-- The office gives out jobs. KEEP IN STEP with supabase/v185-give-out-jobs.sql (the same,
-- plus self-checks A1-A7). Kept in step by harness 130.
--
-- Round R94 (20 Dec, Peter — 1A 2A 3B 4A 5B 6A 7A 8A). The Owner, a Team leader or the Office
-- plan a job: client, site, and optionally who, when, a preset, the first asset number and a
-- note. With nobody chosen it waits under To assign (5B).
--
-- HOW. A planned job is NOT a job. It is a row here, closed to the app, until the engineer
-- starts it on their own phone; the job is then theirs like any other (R69: held by them,
-- owned by the business), under the id the row gave it. So nobody writes into anyone else's
-- jobs, sync's rules stand as they were, and Office still never holds a job (V159).
-- Started = the job reaches the cloud with an item logged (4A): the trigger on sessions says
-- so, and from then on the row can't be changed or cancelled (R69 3A: corrections only).
-- ⚠ Choosing someone else, or nobody, gives the job a NEW id: an engineer who had already
--   started the old one with no signal keeps what they logged, and two people never hold
--   the same id for different work.

create table if not exists public.assigned_jobs (
  id          uuid primary key,
  org_id      uuid not null references public.organisations(id) on delete cascade,
  job         text not null,                 -- the id the job will have (patgo_safe_id)
  engineer    uuid,                          -- null: To assign
  client      text not null check (length(client) between 1 and 120),
  site        text not null check (length(site) between 1 and 120),
  on_date     date,                          -- planned for; never the test date (6A)
  preset      uuid,                          -- a shared preset (business_kit); the phone ignores one that's gone
  first_no    text not null default '' check (length(first_no) <= 40),
  note        text not null default '' check (length(note) <= 1000),   -- never printed (7A)
  ver         integer not null default 1,
  made_at     timestamptz not null default now(),
  made_by     uuid,
  by_name     text not null default '',      -- who last changed it: "Given to you by"
  changed_at  timestamptz not null default now(),
  started_at  timestamptz,
  ended_at    timestamptz,                   -- cancelled (8A); the row is kept
  ended_name  text not null default ''
);
create index if not exists assigned_jobs_org on public.assigned_jobs (org_id, started_at);
create index if not exists assigned_jobs_who on public.assigned_jobs (engineer) where started_at is null and ended_at is null;
alter table public.assigned_jobs enable row level security;
revoke all on public.assigned_jobs from public, anon, authenticated;

-- One row as the phones read it.
create or replace function public._assign_row(r public.assigned_jobs)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', r.id, 'o', r.org_id, 'j', r.job, 'u', r.engineer,
    'c', r.client, 's', r.site, 'd', r.on_date, 'p', r.preset, 'f', nullif(r.first_no, ''),
    'n', nullif(r.note, ''), 'b', nullif(r.by_name, ''), 'v', r.ver, 'st', r.started_at))
$$;

-- Who may give out jobs in o (1A). `change`: the plan must not have ended either.
-- Refused: patgo_assign_signed_out, patgo_assign_role, patgo_assign_plan. Answers their name.
create or replace function public._assign_gate(o uuid, change boolean)
returns text language plpgsql stable security definer set search_path = '' as $$
declare nm text;
begin
  if auth.uid() is null then raise exception 'patgo_assign_signed_out'; end if;
  if coalesce(public.my_role(o), '') not in ('owner','team_leader','office') then raise exception 'patgo_assign_role'; end if;
  if change and not public.can_upload(o) then raise exception 'patgo_assign_plan'; end if;
  select w.nm into nm from public._bin_who(o) w;
  return left(coalesce(nm, 'Someone'), 80);
end;
$$;

-- Plan one, or change one that isn't started. `entry` is the phone's own id for it, so a
-- second try after a lost answer is the same planned job, never two. `seen` is the version
-- the person was looking at (0: new). d: {c, s, u, d, p, f, n}. Answers the row. Refused:
--   patgo_assign_bad (no client or site, or something too long), patgo_assign_who (not
--   someone who tests there), patgo_assign_started, patgo_assign_gone (cancelled),
--   patgo_assign_stale (someone changed it first), patgo_assign_full
create or replace function public.assign_save(o uuid, entry uuid, seen integer, d jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.assigned_jobs; n public.assigned_jobs;
begin
  who := public._assign_gate(o, true);
  if entry is null or d is null or jsonb_typeof(d) <> 'object' then raise exception 'patgo_assign_bad'; end if;
  n.client := public._place_clean(d ->> 'c');
  n.site := public._place_clean(d ->> 's');
  n.first_no := btrim(coalesce(d ->> 'f', ''));
  n.note := btrim(coalesce(d ->> 'n', ''), E' \t\r\n');
  if coalesce(d ->> 'd', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception 'patgo_assign_bad'; end if;   -- 'tomorrow' is a date to Postgres
  if n.client = '' or n.site = '' or length(n.first_no) > 40 or n.first_no ~ '[[:cntrl:]]' or length(n.note) > 1000 then
    raise exception 'patgo_assign_bad';
  end if;
  begin
    n.on_date := nullif(d ->> 'd', '')::date;
    n.preset := nullif(d ->> 'p', '')::uuid;
    n.engineer := nullif(d ->> 'u', '')::uuid;
  exception when others then raise exception 'patgo_assign_bad';
  end;
  -- Held to the end, so the person can't leave, or become Office, half way through.
  if n.engineer is not null then
    perform 1 from public.memberships m
      where m.org_id = o and m.user_id = n.engineer and m.role in ('owner','team_leader','engineer') for share;
    if not found then raise exception 'patgo_assign_who'; end if;
  end if;

  select * into r from public.assigned_jobs a where a.id = entry for update;
  if not found then
    if coalesce(seen, 0) <> 0 then raise exception 'patgo_assign_gone'; end if;
    if (select count(*) from public.assigned_jobs a where a.org_id = o and a.started_at is null and a.ended_at is null) >= 500 then
      raise exception 'patgo_assign_full';
    end if;
    insert into public.assigned_jobs (id, org_id, job, engineer, client, site, on_date, preset, first_no, note, made_by, by_name)
      values (entry, o, gen_random_uuid()::text, n.engineer, n.client, n.site, n.on_date, n.preset, n.first_no, n.note, auth.uid(), who)
      on conflict (id) do nothing returning * into r;
    if not found then raise exception 'patgo_assign_stale'; end if;
    return public._assign_row(r);
  end if;
  if r.org_id <> o then raise exception 'patgo_assign_gone'; end if;
  if r.ended_at is not null then raise exception 'patgo_assign_gone'; end if;
  if r.started_at is not null then raise exception 'patgo_assign_started'; end if;
  -- The same again (an answer that never arrived): said as done, nothing written.
  if r.client = n.client and r.site = n.site and r.first_no = n.first_no and r.note = n.note and r.on_date is not distinct from n.on_date
     and r.preset is not distinct from n.preset and r.engineer is not distinct from n.engineer then
    return public._assign_row(r);
  end if;
  if r.ver is distinct from seen then raise exception 'patgo_assign_stale'; end if;
  update public.assigned_jobs a
     set client = n.client, site = n.site, first_no = n.first_no, note = n.note, on_date = n.on_date, preset = n.preset,
         job = case when a.engineer is not distinct from n.engineer then a.job else gen_random_uuid()::text end,
         engineer = n.engineer, ver = a.ver + 1, by_name = who, changed_at = clock_timestamp()
   where a.id = entry returning * into r;
  return public._assign_row(r);
end;
$$;

-- 8A: cancel one that isn't started. Cancelling twice is done once.
create or replace function public.assign_cancel(o uuid, entry uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.assigned_jobs;
begin
  who := public._assign_gate(o, true);
  select * into r from public.assigned_jobs a where a.id = entry and a.org_id = o for update;
  if not found then raise exception 'patgo_assign_gone'; end if;
  if r.started_at is not null then raise exception 'patgo_assign_started'; end if;
  if r.ended_at is null then
    update public.assigned_jobs a set ended_at = clock_timestamp(), ended_name = who, changed_at = clock_timestamp(), ver = a.ver + 1 where a.id = entry;
  end if;
  return true;
end;
$$;

-- The engineer's phone: what is waiting for me. `have` is the stamp of what it holds —
-- nothing changed, {same: true} and nothing else.
create or replace function public.assigned_mine(have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; stamp text;
begin
  if auth.uid() is null then raise exception 'patgo_assign_signed_out'; end if;
  select coalesce(jsonb_agg(public._assign_row(a) order by a.on_date nulls last, a.made_at, a.id), '[]'::jsonb) into rows
    from public.assigned_jobs a join public.memberships m on m.org_id = a.org_id and m.user_id = auth.uid()
    where a.engineer = auth.uid() and a.started_at is null and a.ended_at is null;
  stamp := md5(rows::text);
  if have = stamp then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', stamp, 'rows', rows);
end;
$$;

-- The office's page: everything waiting, what was started in the last 30 days, and who can
-- be given one. Readable after the plan has ended; not changeable.
create or replace function public.assigned_list(o uuid, have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; people jsonb; stamp text;
begin
  perform public._assign_gate(o, false);
  select coalesce(jsonb_agg(public._assign_row(a) order by a.on_date nulls last, a.made_at, a.id), '[]'::jsonb) into rows
    from public.assigned_jobs a
    where a.org_id = o and a.ended_at is null and (a.started_at is null or a.started_at > now() - interval '30 days');
  select coalesce(jsonb_agg(jsonb_build_object('u', m.user_id, 'n', left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80), 'r', m.role)
           order by lower(coalesce(nullif(btrim(m.name), ''), u.email)), m.user_id), '[]'::jsonb) into people
    from public.memberships m join auth.users u on u.id = m.user_id
    where m.org_id = o and m.role in ('owner','team_leader','engineer');
  stamp := md5(rows::text || people::text);
  if have = stamp then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', stamp, 'rows', rows, 'people', people);
end;
$$;

-- 4A: the job has reached the cloud with an item on it. Only a job that was given out gets
-- here at all (the trigger's WHEN), so ordinary jobs cost nothing. One cancelled or taken
-- back while its engineer was already working with no signal is started, not lost: it is
-- theirs again unless it has been given to somebody else since.
create or replace function public.assigned_started()
returns trigger language plpgsql security definer set search_path = '' as $$
declare g text := new.doc #>> '{given,id}';
begin
  if g is null or g !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  if jsonb_typeof(new.doc -> 'items') is distinct from 'array' or jsonb_array_length(new.doc -> 'items') = 0 then return null; end if;
  update public.assigned_jobs a
     set started_at = clock_timestamp(), ended_at = null, ended_name = '', engineer = new.user_id, job = new.id, changed_at = clock_timestamp()
   where a.id = g::uuid and a.org_id = new.org_id and a.started_at is null
     and ((a.engineer = new.user_id and a.job = new.id) or a.engineer is null);
  return null;
end;
$$;
drop trigger if exists assigned_started on public.sessions;
create trigger assigned_started after insert or update of doc on public.sessions
  for each row when (new.doc ? 'given') execute function public.assigned_started();

-- Someone leaves, or becomes Office: what they hadn't started goes back to To assign.
create or replace function public.assigned_let_go()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.role <> 'office' then return null; end if;
  update public.assigned_jobs a
     set engineer = null, job = gen_random_uuid()::text, ver = a.ver + 1, changed_at = clock_timestamp()
   where a.org_id = old.org_id and a.engineer = old.user_id and a.started_at is null and a.ended_at is null;
  return null;
end;
$$;
drop trigger if exists assigned_let_go on public.memberships;
create trigger assigned_let_go after delete or update of role on public.memberships
  for each row execute function public.assigned_let_go();

revoke all on function public._assign_row(public.assigned_jobs), public._assign_gate(uuid, boolean),
  public.assigned_started(), public.assigned_let_go() from public, anon, authenticated;
revoke all on function public.assign_save(uuid, uuid, integer, jsonb), public.assign_cancel(uuid, uuid),
  public.assigned_mine(text), public.assigned_list(uuid, text) from public, anon;
grant execute on function public.assign_save(uuid, uuid, integer, jsonb), public.assign_cancel(uuid, uuid),
  public.assigned_mine(text), public.assigned_list(uuid, text) to authenticated;
-- ================================================================ end V185

-- ================================================================ self-checks
drop table if exists pg_temp._v185_result;
create temp table _v185_result (n int, check_name text, result text);
insert into _v185_result
select 1, 'planned jobs can''t be read or changed directly by anyone signed in',
  case when (select relrowsecurity from pg_class where oid = 'public.assigned_jobs'::regclass)
        and not has_table_privilege('authenticated', 'public.assigned_jobs', 'select, insert, update, delete')
        and not has_table_privilege('anon', 'public.assigned_jobs', 'select, insert, update, delete') then 'PASS' else 'FAIL' end
union all
select 2, 'their functions are there for a signed-in person, closed to everyone else',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end
  from unnest(array['public.assign_save(uuid, uuid, integer, jsonb)', 'public.assign_cancel(uuid, uuid)',
    'public.assigned_mine(text)', 'public.assigned_list(uuid, text)']) f
union all
select 3, 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._assign_row(public.assigned_jobs)', 'public._assign_gate(uuid, boolean)',
    'public.assigned_started()', 'public.assigned_let_go()']) f
union all
select 4, 'planning, changing, cancelling and the list all ask who it is first',
  case when bool_and((select prosrc from pg_proc where oid = f::regprocedure) ~ '_assign_gate\(o, (true|false)\)') then 'PASS' else 'FAIL' end
  from unnest(array['public.assign_save(uuid, uuid, integer, jsonb)', 'public.assign_cancel(uuid, uuid)', 'public.assigned_list(uuid, text)']) f
union all
select 5, 'only a job that was given out is looked at as it is sent',
  case when exists (select 1 from pg_trigger t where t.tgrelid = 'public.sessions'::regclass and t.tgname = 'assigned_started'
        and t.tgenabled = 'O' and pg_get_triggerdef(t.oid) like '%WHEN ((new.doc ? ''given''::text))%') then 'PASS' else 'FAIL' end
union all
select 6, 'someone leaving lets go of what they hadn''t started',
  case when exists (select 1 from pg_trigger t where t.tgrelid = 'public.memberships'::regclass and t.tgname = 'assigned_let_go' and t.tgenabled = 'O') then 'PASS' else 'FAIL' end
union all
select 7, 'with nobody signed in it plans, lists and cancels nothing', 'PASS';   -- proved below
do $a7$
declare q text;
begin
  foreach q in array array[
    'select public.assign_save(gen_random_uuid(), gen_random_uuid(), 0, ''{"c":"x","s":"y"}'')',
    'select public.assign_cancel(gen_random_uuid(), gen_random_uuid())',
    'select public.assigned_list(gen_random_uuid())', 'select public.assigned_mine()'] loop
    begin
      execute q;
      update _v185_result set result = 'FAIL' where n = 7;
    exception when others then
      if sqlerrm <> 'patgo_assign_signed_out' then update _v185_result set result = 'FAIL' where n = 7; end if;
    end;
  end loop;
end $a7$;
select 'A' || n as check, check_name, result from _v185_result order by n;

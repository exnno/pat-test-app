-- PATGo cloud — V202: history (who changed what)
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before the V202 app files go up: Dashboard → SQL Editor →
-- New query → paste this whole file → Run. If it asks about RLS, choose "Run without RLS"
-- (the file switches it on itself). Safe to run again. A new project gets the same from
-- schema.sql (its last section).
--
-- No job, person or setting is changed. The result is a short table of checks. Every row
-- must say PASS.

do $need$
begin
  if to_regprocedure('public.cert_need(uuid, text, uuid, text)') is null then
    raise exception 'Run supabase/v200-no-certificate.sql first';
  end if;
end $need$;

-- ================================================================ V202
-- History: who changed what. KEEP IN STEP with supabase/v202-history.sql (the same, plus
-- self-checks H1–H7). Kept in step by harness 149.
--
-- Round R108 (24 Dec, Peter: 1A 2A 3A 4A 5A 6A). One line an event, written by triggers on the
-- tables where things happen, so no way of changing them misses it, from any version of PATGo.
--
-- ⚠ A HISTORY FAULT NEVER STOPS THE WORK. Every trigger does its writing inside an exception
--   block and lets the change through. Better a missing line than a phone that can't sync.
-- ⚠ Who did it is the signed-in person the database sees (auth.uid()), never a name in a job.
-- ⚠ Kept small (Peter, 24 Dec): nothing from a job that was never locked (3A); 40 changes a line
--   at most, 120 characters a value; no picture, contact detail or note about a place is copied.
-- ⚠ Nobody can change or remove a line: the table is closed, and only history_purge deletes,
--   after 7 years (6A).
--
--   grp job     k relocked changed corrected need asked refused taken binned restored gone deleted
--                 reopened move_ask moved move_no planned plan plan_off
--       cert    k cert combined
--       people  k invited uninvited declined joined role left removed
--       place   k place place_gone merged
--       setup   k rules certset
create table if not exists public.history (
  n        bigint generated always as identity primary key,
  org_id   uuid not null references public.organisations(id) on delete cascade,
  at       timestamptz not null default now(),   -- the cloud's clock: when it reached the cloud
  by_user  uuid,                                 -- null: PATGo itself, or the dashboard
  by_name  text not null default '',
  by_role  text not null default '',
  grp      text not null check (grp in ('job','cert','people','place','setup')),
  k        text not null,
  holder   uuid,                                 -- a job's: whose, and which
  job      text,
  title    text not null default '',             -- what the job was called then
  d        jsonb not null default '{}'::jsonb
);
create index if not exists history_org_at on public.history (org_id, at desc, n desc);
create index if not exists history_job on public.history (holder, job, org_id) where job is not null;
create index if not exists history_combined on public.history (org_id) where k = 'combined';
alter table public.history enable row level security;
revoke all on public.history from anon, authenticated;

-- A job reopened and not locked again yet: how it was, to compare with. One a job; gone when
-- it is locked again.
create table if not exists public.history_open (
  user_id  uuid not null,
  id       text not null,
  org_id   uuid not null references public.organisations(id) on delete cascade,
  at       timestamptz not null default now(),
  was      jsonb not null,
  primary key (user_id, id)
);
alter table public.history_open enable row level security;
revoke all on public.history_open from anon, authenticated;

-- ------------------------------------------------------------ writing a line
create or replace function public._history_add(o uuid, g text, what text, about jsonb,
  hold uuid default null, jb text default null, ttl text default '', who uuid default auth.uid(), nm text default null, rl text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare wn text := nm; wr text := rl;
begin
  if o is null or not exists (select 1 from public.organisations x where x.id = o) then return; end if;   -- a business being closed
  if who is not null and wn is null then
    select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), ''), m.role into wn, wr
      from auth.users u left join public.memberships m on m.user_id = u.id and m.org_id = o where u.id = who;
  end if;
  insert into public.history (org_id, by_user, by_name, by_role, grp, k, holder, job, title, d)
  values (o, who, left(coalesce(wn, ''), 80), left(coalesce(wr, ''), 20), g, what, hold, jb, left(coalesce(btrim(ttl), ''), 250), jsonb_strip_nulls(coalesce(about, '{}'::jsonb)));
end;
$$;

create or replace function public._history_title(doc jsonb)
returns text language sql immutable set search_path = '' as $$
  select left(coalesce(nullif(btrim(doc ->> 'site'), ''), nullif(btrim(doc ->> 'name'), ''), ''), 250)
$$;

-- What of a job is compared: what a certificate says. Its fields, then its items by id.
create or replace function public._history_slim(doc jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'j', jsonb_strip_nulls(jsonb_build_object('name', left(doc ->> 'name', 120), 'site', left(doc ->> 'site', 250), 'date', left(doc ->> 'date', 10),
                                              'engineer', left(doc ->> 'engineer', 80), 'notes', left(doc ->> 'notes', 1000))),
    'i', coalesce((select jsonb_object_agg(q.id, q.v) from (
      select distinct on (e.v ->> 'id') e.v ->> 'id' as id, jsonb_strip_nulls(jsonb_build_object(
               'assetNo', e.v ->> 'assetNo', 'itemType', e.v ->> 'itemType', 'location', e.v ->> 'location', 'result', e.v ->> 'result', 'notes', left(e.v ->> 'notes', 1000),
               'readings.class', e.v -> 'readings' ->> 'class', 'readings.earth', e.v -> 'readings' ->> 'earth', 'readings.insulation', e.v -> 'readings' ->> 'insulation',
               'readings.leakage', e.v -> 'readings' ->> 'leakage', 'readings.polarity', case when e.v -> 'readings' ->> 'polarity' = 'true' then 'true' end)) as v
        from jsonb_array_elements(case when jsonb_typeof(doc -> 'items') = 'array' then doc -> 'items' else '[]'::jsonb end) with ordinality e(v, o)
       where jsonb_typeof(e.v) = 'object' and coalesce(e.v ->> 'id', '') <> ''
       order by e.v ->> 'id', e.o) q), '{}'::jsonb))
$$;

-- What is different: {n changes in all, c the first 40 [{a asset, f field, x was, y now}],
-- an / gn items added and taken away, a / g their asset numbers (30 at most)}. {} when nothing is.
create or replace function public._history_diff(was jsonb, now_ jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with flds as (
    select 0 as s, '' as id, null::text as a, coalesce(o.key, n.key) as f, coalesce(o.value, '') as x, coalesce(n.value, '') as y
      from jsonb_each_text(was -> 'j') o full join jsonb_each_text(now_ -> 'j') n on n.key = o.key
     where coalesce(o.value, '') <> coalesce(n.value, '')
    union all
    select 1, b.key, coalesce(b.value ->> 'assetNo', ''), v.f, v.x, v.y
      from jsonb_each(was -> 'i') b join jsonb_each(now_ -> 'i') c on c.key = b.key
      cross join lateral (
        select coalesce(o.key, n.key) as f, coalesce(o.value, '') as x, coalesce(n.value, '') as y
          from jsonb_each_text(b.value) o full join jsonb_each_text(c.value) n on n.key = o.key
         where coalesce(o.value, '') <> coalesce(n.value, '')) v
     where b.value <> c.value
  ), ranked as (select t.*, row_number() over (order by s, f <> 'result', a, id, f) as r from flds t),   -- a result changed comes first: the list is cut at 40
  added as (select coalesce(c.value ->> 'assetNo', '') as a, row_number() over (order by c.value ->> 'assetNo', c.key) as r
              from jsonb_each(now_ -> 'i') c where not (was -> 'i') ? c.key),
  taken as (select coalesce(b.value ->> 'assetNo', '') as a, row_number() over (order by b.value ->> 'assetNo', b.key) as r
              from jsonb_each(was -> 'i') b where not (now_ -> 'i') ? b.key)
  select jsonb_strip_nulls(jsonb_build_object(
    'n', (select nullif(count(*), 0) from ranked),
    'c', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', left(a, 40), 'f', f, 'x', left(x, 120), 'y', left(y, 120))) order by r) from ranked where r <= 40),
    'an', (select nullif(count(*), 0) from added), 'a', (select jsonb_agg(left(a, 40) order by r) from added where r <= 30),
    'gn', (select nullif(count(*), 0) from taken), 'g', (select jsonb_agg(left(a, 40) order by r) from taken where r <= 30)))
$$;

-- When a phone says it happened, if that was more than ten minutes before the cloud heard.
create or replace function public._history_said(t text)
returns text language plpgsql stable set search_path = '' as $$
begin
  if coalesce(t, '') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9:.]{5,12}Z$' then return null; end if;
  if t::timestamptz < now() - interval '10 minutes' then return t; end if;
  return null;
exception when others then return null;
end;
$$;

-- ------------------------------------------------------------ jobs
-- Reopened, locked again (with what was different), changed while locked, corrected, a
-- certificate made, needs one or not, deleted for good from a phone (4A). A job never locked
-- writes nothing (3A). A phone with no signal can reopen, change and lock again in one go: the
-- lock's own time is then a new one, and the two copies are compared as they stand.
create or replace function public.history_session()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare
  ins boolean := tg_op = 'INSERT';
  wasl boolean := false; isl boolean; rep text; wrep text; df jsonb; h public.history_open; e jsonb; ttl text; me uuid := auth.uid(); fixed boolean := false; nw integer := 0; nn integer := 0;
begin
  isl := not new.deleted and coalesce(new.doc -> 'locked' = 'true'::jsonb, false);
  rep := case when new.deleted then null else nullif(new.doc ->> 'reportAt', '') end;
  if not ins then
    wasl := not old.deleted and coalesce(old.doc -> 'locked' = 'true'::jsonb, false);
    wrep := nullif(old.doc ->> 'reportAt', '');
    if not wasl and not isl and rep is not distinct from wrep and new.deleted = old.deleted then return null; end if;   -- a job being tested
    if old.deleted and not new.deleted then return null; end if;   -- put back: job_bin says so
  elsif rep is null then return null;
  end if;
  begin
    ttl := public._history_title(new.doc);
    if not ins and new.deleted then
      if old.deleted then return null; end if;
      delete from public.history_open x where x.user_id = new.user_id and x.id = new.id;
      -- Deleted in the cloud goes through Recently deleted, whose own line says it. This is a phone's own Delete.
      if not public._bin_live(new.user_id, new.id) and jsonb_typeof(old.doc -> 'items') = 'array' and jsonb_array_length(old.doc -> 'items') > 0 then
        perform public._history_add(old.org_id, 'job', 'deleted', jsonb_build_object('i', jsonb_array_length(old.doc -> 'items'), 'no', left(old.doc ->> 'certNo', 60)), new.user_id, new.id, public._history_title(old.doc));
      end if;
      return null;
    end if;

    if wasl then
      if jsonb_typeof(new.doc -> 'corrections') = 'array' then nn := jsonb_array_length(new.doc -> 'corrections'); end if;
      if jsonb_typeof(old.doc -> 'corrections') = 'array' then nw := jsonb_array_length(old.doc -> 'corrections'); end if;
      e := case when nn = nw + 1 then new.doc -> 'corrections' -> nw end;
      if e is not null and e ->> 'by' = me::text and jsonb_typeof(e -> 'changes') = 'array' and isl then   -- V167's correct_job
        fixed := true;
        perform public._history_add(new.org_id, 'job', 'corrected', jsonb_build_object('why', left(e ->> 'reason', 300), 'n', jsonb_array_length(e -> 'changes'),
          'c', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', case when c.v ? 'item' then left(coalesce(c.v ->> 'asset', ''), 40) end, 'f', c.v ->> 'field',
                  'x', left(c.v ->> 'from', 120), 'y', left(c.v ->> 'to', 120))) order by c.o)
                  from jsonb_array_elements(e -> 'changes') with ordinality c(v, o) where c.o <= 40)), new.user_id, new.id, ttl);
      elsif not isl then
        insert into public.history_open (user_id, id, org_id, was) values (new.user_id, new.id, new.org_id, public._history_slim(old.doc))
          on conflict (user_id, id) do nothing;   -- the first copy is the one that was locked
        perform public._history_add(new.org_id, 'job', 'reopened', jsonb_build_object('no', left(old.doc ->> 'certNo', 60)), new.user_id, new.id, ttl);
      elsif new.doc is distinct from old.doc then
        df := public._history_diff(public._history_slim(old.doc), public._history_slim(new.doc));
        if new.doc ->> 'lockedAt' is distinct from old.doc ->> 'lockedAt' and new.doc ->> 'lockedAt' is not null and old.doc ->> 'lockedAt' is not null then
          perform public._history_add(new.org_id, 'job', 'relocked', df || jsonb_build_object('off', true, 'said', public._history_said(new.doc ->> 'lockedAt'), 'no', left(old.doc ->> 'certNo', 60)), new.user_id, new.id, ttl);
        elsif df <> '{}'::jsonb then
          perform public._history_add(new.org_id, 'job', 'changed', df, new.user_id, new.id, ttl);
        end if;
      end if;
    elsif isl and not ins then
      delete from public.history_open x where x.user_id = new.user_id and x.id = new.id returning * into h;
      if h.id is not null then   -- the first lock says nothing: that is finishing the job
        df := public._history_diff(h.was, public._history_slim(new.doc));
        perform public._history_add(new.org_id, 'job', 'relocked', df || jsonb_build_object('said', public._history_said(new.doc ->> 'lockedAt')), new.user_id, new.id, ttl);
      end if;
    end if;

    if not ins and isl and new.doc -> 'certNeedBy' ->> 'at' is not null and new.doc -> 'certNeedBy' ->> 'at' is distinct from old.doc -> 'certNeedBy' ->> 'at' then
      perform public._history_add(new.org_id, 'job', 'need', jsonb_build_object('v', coalesce(new.doc ->> 'certNeed', 'site')), new.user_id, new.id, ttl);
    end if;

    -- A certificate made: downloaded or shared. The same one again within the hour is one line.
    if rep is not null and rep is distinct from wrep
       and (not ins or coalesce(public._history_said(rep)::timestamptz, now()) > now() - interval '30 days')   -- an old phone's jobs arriving aren't news
       and not exists (select 1 from (select y.k, y.by_user, y.at, y.d from public.history y where y.holder = new.user_id and y.job = new.id and y.org_id = new.org_id order by y.n desc limit 1) z
                        where z.k = 'cert' and z.by_user is not distinct from me and z.at > now() - interval '1 hour' and coalesce(z.d ->> 'no', '') = coalesce(left(new.doc ->> 'certNo', 60), '')) then
      perform public._history_add(new.org_id, 'cert', 'cert', jsonb_build_object('no', left(new.doc ->> 'certNo', 60), 'said', public._history_said(rep), 'again', case when wrep is not null then true end), new.user_id, new.id, ttl);
    end if;
  exception when others then
    raise warning 'patgo history (job): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_session on public.sessions;
create trigger history_session after insert or update of doc, deleted on public.sessions
  for each row execute function public.history_session();

-- Recently deleted (V172): into it, back out, gone for good (nobody named: its 30 days were up).
create or replace function public.history_bin()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public._history_add(new.org_id, 'job', 'binned', jsonb_build_object('no', left(new.doc ->> 'certNo', 60),
        'i', case when jsonb_typeof(new.doc -> 'items') = 'array' then jsonb_array_length(new.doc -> 'items') end), new.user_id, new.id, public._history_title(new.doc));
    elsif new.restored_at is not null and old.restored_at is null then
      perform public._history_add(new.org_id, 'job', 'restored', null, new.user_id, new.id, public._history_title(new.doc), new.restored_by);
    elsif new.gone_at is not null and old.gone_at is null then
      perform public._history_add(new.org_id, 'job', 'gone', null, new.user_id, new.id, public._history_title(old.doc), new.gone_by);
    end if;
  exception when others then
    raise warning 'patgo history (bin): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_bin on public.job_bin;
create trigger history_bin after insert or update of restored_at, gone_at on public.job_bin
  for each row execute function public.history_bin();

-- Asked to delete (V173): approved is the delete's own line.
create or replace function public.history_delreq()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare ttl text;
begin
  if tg_op = 'UPDATE' and (new.status = old.status or new.status not in ('refused', 'cancelled')) then return null; end if;
  begin
    select public._history_title(s.doc) into ttl from public.sessions s where s.user_id = new.user_id and s.id = new.session_id;
    perform public._history_add(new.org_id, 'job', case when tg_op = 'INSERT' then 'asked' when new.status = 'refused' then 'refused' else 'taken' end,
      case when tg_op = 'INSERT' then jsonb_build_object('why', nullif(left(new.reason, 120), '')) else jsonb_build_object('w', nullif(new.requested_name, '')) end,
      new.user_id, new.session_id, ttl);
  exception when others then
    raise warning 'patgo history (request): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_delreq on public.job_delete_requests;
create trigger history_delreq after insert or update of status on public.job_delete_requests
  for each row execute function public.history_delreq();

-- Moves (V150). A line in each business; neither is told the other's name.
create or replace function public.history_move()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare ttl text; what text;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return null; end if;
  what := case new.status when 'waiting' then 'move_ask' when 'moved' then 'moved' when 'refused' then 'move_no' end;
  if what is null then return null; end if;
  begin
    select public._history_title(s.doc) into ttl from public.sessions s where s.user_id = new.user_id and s.id = new.session_id;
    perform public._history_add(new.from_org, 'job', what, jsonb_build_object('way', case when what = 'moved' then 'out' end), new.user_id, new.session_id, ttl);
    if what = 'moved' then perform public._history_add(new.to_org, 'job', what, jsonb_build_object('way', 'in'), new.user_id, new.session_id, ttl, new.user_id); end if;
  exception when others then
    raise warning 'patgo history (move): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_move on public.job_moves;
create trigger history_move after insert or update of status on public.job_moves
  for each row execute function public.history_move();

-- Planned jobs (V185): given, changed, handed over, cancelled. Starting one isn't a change.
create or replace function public.history_plan()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare what text; w text;
begin
  what := case when tg_op = 'INSERT' then 'planned'
               when new.ended_at is not null and old.ended_at is null then 'plan_off'
               when new.engineer is distinct from old.engineer then 'planned'
               when (new.client, new.site, new.on_date, new.preset, new.first_no, new.note) is distinct from (old.client, old.site, old.on_date, old.preset, old.first_no, old.note) then 'plan' end;
  if what is null then return null; end if;
  begin
    select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1)) into w from auth.users u left join public.memberships m on m.user_id = u.id and m.org_id = new.org_id where u.id = new.engineer;
    perform public._history_add(new.org_id, 'job', what, jsonb_build_object('w', left(w, 80), 'on', new.on_date), new.engineer, new.job, btrim(new.client) || ' — ' || btrim(new.site));
  exception when others then
    raise warning 'patgo history (plan): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_plan on public.assigned_jobs;
create trigger history_plan after insert or update on public.assigned_jobs
  for each row execute function public.history_plan();

-- ------------------------------------------------------------ certificates
create or replace function public.history_combined()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if new.made_at is null or (tg_op = 'UPDATE' and new.made_at is not distinct from old.made_at) then return null; end if;
  begin
    if exists (select 1 from public.history y where y.org_id = new.org_id and y.k = 'combined' and y.d ->> 'id' = new.id::text and y.by_user is not distinct from auth.uid() and y.at > now() - interval '1 hour') then return null; end if;
    perform public._history_add(new.org_id, 'cert', 'combined', jsonb_build_object('id', new.id, 'no', left(new.cert_no, 60), 'i', jsonb_array_length(new.jobs),
      'j', (select jsonb_agg(left(x ->> 'id', 80)) from jsonb_array_elements(new.jobs) x), 'again', case when tg_op = 'UPDATE' and old.made_at is not null then true end), null, null, new.site);
  exception when others then
    raise warning 'patgo history (combined): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_combined on public.combined_certs;
create trigger history_combined after insert or update of made_at on public.combined_certs
  for each row execute function public.history_combined();

-- ------------------------------------------------------------ people
create or replace function public.history_member()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare r public.memberships; nm text; what text; me uuid := auth.uid();
begin
  r := case when tg_op = 'DELETE' then old else new end;
  what := case tg_op when 'INSERT' then case when new.role <> 'owner' then 'joined' end
                     when 'UPDATE' then case when new.role is distinct from old.role then 'role' end
                     else case when old.role = 'owner' then null when me = old.user_id then 'left' else 'removed' end end;
  if what is null then return null; end if;
  begin
    nm := nullif(btrim(coalesce(r.name, '')), '');
    if nm is null then select split_part(u.email, '@', 1) into nm from auth.users u where u.id = r.user_id; end if;
    perform public._history_add(r.org_id, 'people', what, jsonb_build_object('u', r.user_id, 'w', left(nm, 80), 'y', r.role, 'x', case when what = 'role' then old.role end),
      null, null, '', me, case when me = r.user_id then coalesce(nm, '') end, case when me = r.user_id then r.role end);
  exception when others then
    raise warning 'patgo history (person): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_member on public.memberships;
create trigger history_member after insert or update of role or delete on public.memberships
  for each row execute function public.history_member();

create or replace function public.history_invite()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.status = old.status or new.status not in ('cancelled', 'declined')) then return null; end if;
  begin
    perform public._history_add(new.org_id, 'people', case when tg_op = 'INSERT' then 'invited' when new.status = 'cancelled' then 'uninvited' else 'declined' end,
      jsonb_build_object('w', new.name, 'y', new.role), null, null, '', auth.uid(), case when new.status = 'declined' then new.name end, '');
  exception when others then
    raise warning 'patgo history (invite): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_invite on public.invites;
create trigger history_invite after insert or update of status on public.invites
  for each row execute function public.history_invite();

-- ------------------------------------------------------------ clients and sites
-- Renamed, moved to another client, merged, removed, and what is kept about them. A contact or
-- a note is only said to have changed: whose number it was isn't kept for seven years.
create or replace function public.history_place()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare c jsonb := '[]'::jsonb; cl text; was text; got text[];
begin
  if tg_op = 'UPDATE' and (new.name, new.client_id, new.aka, new.contact_name, new.contact_phone, new.contact_email, new.notes, new.regular, new.every, new.cert)
     is not distinct from (old.name, old.client_id, old.aka, old.contact_name, old.contact_phone, old.contact_email, old.notes, old.regular, old.every, old.cert) then return null; end if;
  begin
    if tg_op = 'DELETE' then
      if old.client_id is not null then
        select p.name into cl from public.business_places p where p.id = old.client_id;
        if not found then return null; end if;   -- its client was removed, and says so
      end if;
      -- a client merged away: its sites said they moved, a moment ago
      delete from public.history y where y.org_id = old.org_id and y.at = now() and y.k = 'place' and old.kind = 'client' and y.d ->> 'mv' = old.id::text;
      perform public._history_add(old.org_id, 'place', 'place_gone', jsonb_build_object('w', old.name, 's', old.kind, 'c', cl, 'key', old.key));
      return null;
    end if;
    select p.name into cl from public.business_places p where p.id = new.client_id;
    got := array(select a from unnest(new.aka) a where a <> old.key and not (a = any(old.aka)));
    if cardinality(got) > 0 then   -- places_merge: the other one was removed just before, in the same step
      select string_agg(y.d ->> 'w', ', ' order by y.n) into was from public.history y where y.org_id = new.org_id and y.at = now() and y.k = 'place_gone' and y.d ->> 'key' = any(got);
      delete from public.history y where y.org_id = new.org_id and y.at = now() and y.k = 'place_gone' and y.d ->> 'key' = any(got);
      perform public._history_add(new.org_id, 'place', 'merged', jsonb_build_object('w', new.name, 's', new.kind, 'c', cl, 'x', left(coalesce(was, array_to_string(got, ', ')), 250)));
      return null;
    end if;
    if new.name <> old.name then c := c || jsonb_build_array(jsonb_build_object('f', 'name', 'x', old.name, 'y', new.name)); end if;
    if new.client_id is distinct from old.client_id then
      select p.name into was from public.business_places p where p.id = old.client_id;
      c := c || jsonb_build_array(jsonb_build_object('f', 'client', 'x', coalesce(was, ''), 'y', coalesce(cl, '')));
    end if;
    if (new.contact_name, new.contact_phone, new.contact_email) is distinct from (old.contact_name, old.contact_phone, old.contact_email) then c := c || '[{"f": "contact"}]'::jsonb; end if;
    if new.notes <> old.notes then c := c || '[{"f": "notes"}]'::jsonb; end if;
    if (new.regular, new.every) is distinct from (old.regular, old.every) then
      c := c || jsonb_build_array(jsonb_build_object('f', 'repeat', 'x', case when old.regular then coalesce(old.every::text, '12') else '' end, 'y', case when new.regular then coalesce(new.every::text, '12') else '' end));
    end if;
    if new.cert <> old.cert then c := c || jsonb_build_array(jsonb_build_object('f', 'cert', 'x', old.cert, 'y', new.cert)); end if;
    if c <> '[]'::jsonb then
      perform public._history_add(new.org_id, 'place', 'place', jsonb_build_object('w', new.name, 's', new.kind, 'c', cl, 'ch', c, 'mv', case when jsonb_array_length(c) = 1 and c -> 0 ->> 'f' = 'client' then old.client_id end));
    end if;
  exception when others then
    raise warning 'patgo history (place): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_place on public.business_places;
create trigger history_place after update or delete on public.business_places
  for each row execute function public.history_place();

-- ------------------------------------------------------------ rules and certificate settings
-- Which settings changed, from what to what. Anything that isn't a word, a number or a tick (a
-- logo, a signature) is only named.
create or replace function public._history_keys(was jsonb, now_ jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with q as (
    select coalesce(o.key, n.key) as f, o.value as x, n.value as y from jsonb_each(coalesce(was, '{}'::jsonb)) o full join jsonb_each(coalesce(now_, '{}'::jsonb)) n on n.key = o.key
     where o.value is distinct from n.value
  ), v as (
    select f, x, y, (coalesce(jsonb_typeof(x), 'null') in ('string', 'number', 'boolean', 'null') and coalesce(jsonb_typeof(y), 'null') in ('string', 'number', 'boolean', 'null')
                     and coalesce(x #>> '{}', '') !~ '^data:' and coalesce(y #>> '{}', '') !~ '^data:') as plain,
           (coalesce(jsonb_typeof(x), 'array') = 'array' and coalesce(jsonb_typeof(y), 'array') = 'array' and length(coalesce(x, y)::text) < 400 and length(coalesce(y, x)::text) < 400) as short
      from q)
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('f', left(f, 60),
           'x', case when plain then to_jsonb(left(x #>> '{}', 120)) when short then x end,
           'y', case when plain then to_jsonb(left(y #>> '{}', 120)) when short then y end)) order by f), '[]'::jsonb)
    from (select * from v order by f limit 40) z
$$;
create or replace function public.history_rules()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare was jsonb := public._rules_doc('{}'::jsonb);   -- never set before: against how they start
begin
  if tg_op = 'UPDATE' then was := old.doc; end if;
  if new.doc is not distinct from was then return null; end if;
  begin
    perform public._history_add(new.org_id, 'setup', 'rules', jsonb_build_object('ch', public._history_keys(was, new.doc)));
  exception when others then
    raise warning 'patgo history (rules): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_rules on public.business_rules;
create trigger history_rules after insert or update of doc on public.business_rules
  for each row execute function public.history_rules();

create or replace function public.history_certset()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if new.settings is not distinct from old.settings then return null; end if;   -- next_no moving on is a certificate, not a setting
  begin
    perform public._history_add(new.org_id, 'setup', 'certset', jsonb_build_object('ch', public._history_keys(old.settings, new.settings)));
  exception when others then
    raise warning 'patgo history (certificate settings): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_certset on public.cert_settings;
create trigger history_certset after update of settings on public.cert_settings
  for each row execute function public.history_certset();

-- ------------------------------------------------------------ reading
-- The Owner, a Team leader or the Office (2A): refused patgo_history_signed_out, _role.
create or replace function public._history_gate(o uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'patgo_history_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_history_role';
  end if;
end;
$$;

create or replace function public._history_json(h public.history)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('n', h.n, 'at', h.at, 'b', h.by_user, 'w', nullif(h.by_name, ''), 'r', nullif(h.by_role, ''), 'g', h.grp, 'k', h.k,
    'u', h.holder, 'j', h.job, 't', nullif(h.title, ''), 'd', nullif(h.d - 'j' - 'id' - 'key' - 'mv', '{}'::jsonb),
    'live', case when h.job is not null and exists (select 1 from public.sessions s where s.user_id = h.holder and s.id = h.job and s.org_id = h.org_id and not s.deleted) then true end))
$$;

-- history_list(org, who, group, last) → {rows newest first (40), more, people}
--   who    only what they did (null: everyone);  g  one of the five ('' all of them)
--   last   the n of the last line held: the next page. people comes with the first page only.
create or replace function public.history_list(o uuid, who uuid default null, g text default '', last bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ids bigint[]; rows_ jsonb; ppl jsonb; la timestamptz;
begin
  perform public._history_gate(o);
  if last is not null then
    select h.at into la from public.history h where h.org_id = o and h.n = last;
    if la is null then return jsonb_build_object('rows', '[]'::jsonb); end if;
  end if;
  ids := array(select h.n from public.history h
                where h.org_id = o and (who is null or h.by_user = who) and (coalesce(g, '') = '' or h.grp = g) and (last is null or (h.at, h.n) < (la, last))
                order by h.at desc, h.n desc limit 41);
  select coalesce(jsonb_agg(public._history_json(h) order by h.at desc, h.n desc), '[]'::jsonb) into rows_ from public.history h where h.n = any(ids[1:40]);
  if last is null then   -- who there is to pick from: the people in it, and whoever did something lately
    select coalesce(jsonb_agg(jsonb_build_object('u', q.u, 'w', q.w) order by lower(q.w), q.u), '[]'::jsonb) into ppl from (
      select distinct on (z.u) z.u, z.w from (
        select m.user_id as u, coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), '') as w, 0 as r, 0::bigint as n from public.memberships m join auth.users u on u.id = m.user_id where m.org_id = o
        union all
        select h.by_user, h.by_name, 1, h.n from (select x.by_user, x.by_name, x.n from public.history x where x.org_id = o and x.by_user is not null order by x.at desc, x.n desc limit 2000) h) z
      order by z.u, z.r, z.n desc) q;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('rows', rows_, 'more', case when cardinality(ids) > 40 then true end, 'people', ppl));
end;
$$;

-- history_of(org, holder, job) → {rows}: one job's, newest first, 200 at most — with the
-- combined certificates it has been on.
create or replace function public.history_of(o uuid, holder uuid, job text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare out_ jsonb;
begin
  perform public._history_gate(o);
  select coalesce(jsonb_agg(public._history_json(h) order by h.at desc, h.n desc), '[]'::jsonb) into out_ from public.history h
   where h.n in (select x.n from (
     select y.n, y.at from public.history y where y.org_id = o and y.holder = history_of.holder and y.job = history_of.job
     union
     select y.n, y.at from public.history y where y.org_id = o and y.k = 'combined' and y.d -> 'j' ? history_of.job) x order by x.at desc, x.n desc limit 200);
  return jsonb_build_object('rows', out_);
end;
$$;

-- 6A: seven years, as the jobs. Weekly; the only thing that ever takes a line away.
create or replace function public.history_purge()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.history h where h.at < now() - interval '7 years';
  get diagnostics n = row_count;
  delete from public.history_open x where not exists (select 1 from public.sessions s where s.user_id = x.user_id and s.id = x.id and not s.deleted);
  return n;
end;
$$;
select cron.schedule('patgo-history', '41 3 * * 0', 'select public.history_purge()');

revoke all on function public._history_add(uuid, text, text, jsonb, uuid, text, text, uuid, text, text), public._history_title(jsonb), public._history_slim(jsonb), public._history_diff(jsonb, jsonb),
  public._history_said(text), public._history_keys(jsonb, jsonb), public._history_gate(uuid), public._history_json(public.history), public.history_purge(),
  public.history_session(), public.history_bin(), public.history_delreq(), public.history_move(), public.history_plan(), public.history_combined(), public.history_member(),
  public.history_invite(), public.history_place(), public.history_rules(), public.history_certset() from public, anon, authenticated;
revoke all on function public.history_list(uuid, uuid, text, bigint), public.history_of(uuid, uuid, text) from public, anon;
grant execute on function public.history_list(uuid, uuid, text, bigint), public.history_of(uuid, uuid, text) to authenticated;

-- What was already kept, once: only while the history is empty, so running this again adds nothing.
do $old$
begin
  if exists (select 1 from public.history) then return; end if;
  insert into public.history (at, org_id, by_user, by_name, by_role, grp, k, holder, job, title, d)
  select q.at, q.o, q.u, left(coalesce(q.w, ''), 80), left(coalesce(q.r, ''), 20), q.g, q.k, q.h, q.j, coalesce(q.t, ''), jsonb_strip_nulls(coalesce(q.d, '{}'::jsonb)) from (
    -- corrections (V167)
    select (e.v ->> 'at')::timestamptz as at, s.org_id as o, (e.v ->> 'by')::uuid as u, e.v ->> 'name' as w, e.v ->> 'role' as r, 'job' as g, 'corrected' as k, s.user_id as h, s.id as j, public._history_title(s.doc) as t,
           jsonb_build_object('why', left(e.v ->> 'reason', 300), 'n', jsonb_array_length(e.v -> 'changes'),
             'c', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', case when c.v ? 'item' then left(coalesce(c.v ->> 'asset', ''), 40) end, 'f', c.v ->> 'field', 'x', left(c.v ->> 'from', 120), 'y', left(c.v ->> 'to', 120))) order by c.o)
                     from jsonb_array_elements(e.v -> 'changes') with ordinality c(v, o) where c.o <= 40)) as d
      from public.sessions s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.doc -> 'corrections') = 'array' then s.doc -> 'corrections' else '[]'::jsonb end) e(v)
     where not s.deleted and jsonb_typeof(e.v -> 'changes') = 'array' and e.v ->> 'at' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$' and e.v ->> 'by' ~ '^[0-9a-f-]{36}$'
    union all   -- certificates made in the cloud (V171): the last of each job
    select (s.doc -> 'certMade' ->> 'at')::timestamptz, s.org_id, (s.doc -> 'certMade' ->> 'by')::uuid, s.doc -> 'certMade' ->> 'name', s.doc -> 'certMade' ->> 'role', 'cert', 'cert', s.user_id, s.id, public._history_title(s.doc), jsonb_build_object('no', left(s.doc -> 'certMade' ->> 'no', 60))
      from public.sessions s where not s.deleted and s.doc -> 'certMade' ->> 'at' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$' and s.doc -> 'certMade' ->> 'by' ~ '^[0-9a-f-]{36}$'
    union all   -- combined ones (V183)
    select c.made_at, c.org_id, c.made_by, c.made_name, c.made_role, 'cert', 'combined', null, null, c.site, jsonb_build_object('id', c.id, 'no', left(c.cert_no, 60), 'i', jsonb_array_length(c.jobs), 'j', (select jsonb_agg(left(x ->> 'id', 80)) from jsonb_array_elements(c.jobs) x))
      from public.combined_certs c where c.made_at is not null
    union all   -- Recently deleted (V172)
    select b.binned_at, b.org_id, b.binned_by, b.binned_name, b.binned_role, 'job', 'binned', b.user_id, b.id, public._history_title(b.doc), null from public.job_bin b
    union all
    select b.restored_at, b.org_id, b.restored_by, b.restored_name, '', 'job', 'restored', b.user_id, b.id, public._history_title(b.doc), null from public.job_bin b where b.restored_at is not null
    union all   -- asked to delete, refused (V173)
    select x.requested_at, x.org_id, x.requested_by, x.requested_name, x.requested_role, 'job', 'asked', x.user_id, x.session_id, public._history_title(s.doc), jsonb_build_object('why', nullif(x.reason, ''))
      from public.job_delete_requests x left join public.sessions s on s.user_id = x.user_id and s.id = x.session_id
    union all
    select x.decided_at, x.org_id, x.decided_by, x.decided_name, x.decided_role, 'job', 'refused', x.user_id, x.session_id, public._history_title(s.doc), jsonb_build_object('w', nullif(x.requested_name, ''))
      from public.job_delete_requests x left join public.sessions s on s.user_id = x.user_id and s.id = x.session_id where x.status = 'refused' and x.decided_at is not null
    union all   -- moved (V150), in both
    select m.decided_at, v.o, m.decided_by, (select coalesce(nullif(btrim(y.name), ''), '') from public.memberships y where y.org_id = v.o and y.user_id = m.decided_by), '', 'job', 'moved', m.user_id, m.session_id, public._history_title(s.doc), jsonb_build_object('way', v.way)
      from public.job_moves m cross join lateral (values (m.from_org, 'out'), (m.to_org, 'in')) v(o, way) left join public.sessions s on s.user_id = m.user_id and s.id = m.session_id where m.status = 'moved' and m.decided_at is not null
    union all   -- people: the paid seats' record (V169), and the Office, who aren't in it
    select c.at, c.org_id, c.by_user, c.by_name, '', 'people', case when c.role_from is null then 'joined' when c.role_to is not null then 'role' when c.by_user = c.user_id then 'left' else 'removed' end, null, null, '',
           jsonb_build_object('u', c.user_id, 'w', nullif(c.person, ''), 'x', case when c.role_to is not null then c.role_from end, 'y', coalesce(c.role_to, c.role_from)) from public.seat_changes c
     where coalesce(c.role_from, '') <> 'owner' and coalesce(c.role_to, '') <> 'owner'
    union all
    select m.created_at, m.org_id, m.user_id, m.name, 'office', 'people', 'joined', null, null, '', jsonb_build_object('u', m.user_id, 'w', nullif(m.name, ''), 'y', 'office') from public.memberships m
     where m.role = 'office' and not exists (select 1 from public.seat_changes c where c.org_id = m.org_id and c.user_id = m.user_id)
  ) q where q.o is not null and q.at is not null and exists (select 1 from public.organisations g where g.id = q.o)
  order by q.at;
end $old$;
-- ================================================================ end V202

-- ================================================================ self-checks
-- (No table is made for the answers: that is what sets off the editor's RLS question.)
create or replace function pg_temp._v202_refused(q text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = 'patgo_history_signed_out';
end;
$$;

select 'H1' as check, 'signed-in people can use the two functions; signed-out people can''t' as check_name,
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end as result
  from unnest(array['public.history_list(uuid, uuid, text, bigint)', 'public.history_of(uuid, uuid, text)']) f
union all
select 'H2', 'the history is closed to the app: nobody can read, add, change or remove a line',
  case when bool_and(c.relrowsecurity and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate'))
        and not exists (select 1 from pg_policy p where p.polrelid in ('public.history'::regclass, 'public.history_open'::regclass)) then 'PASS' else 'FAIL' end
  from pg_class c where c.oid in ('public.history'::regclass, 'public.history_open'::regclass)
union all
select 'H3', 'every trigger is in place',
  case when count(*) = 11 then 'PASS' else 'FAIL' end from pg_trigger t where not t.tgisinternal and t.tgenabled = 'O'
    and t.tgname in ('history_session', 'history_bin', 'history_delreq', 'history_move', 'history_plan', 'history_combined', 'history_member', 'history_invite', 'history_place', 'history_rules', 'history_certset')
union all
select 'H4', 'a fault in the history never stops the change it is about',
  case when count(*) = 11 and bool_and(strpos(p.prosrc, 'exception when others then') > 0) then 'PASS' else 'FAIL' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype and p.proname ~ '^history_'
union all
select 'H5', 'the functions behind it are closed to the app',
  case when count(*) = 20 and bool_and(not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) then 'PASS' else 'FAIL' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^_?history_' and p.proname not in ('history_list', 'history_of')
union all
select 'H6', 'with nobody signed in it shows nothing',
  case when pg_temp._v202_refused('select public.history_list(gen_random_uuid())') and pg_temp._v202_refused('select public.history_of(gen_random_uuid(), gen_random_uuid(), ''x'')') then 'PASS' else 'FAIL' end
union all
select 'H7', 'the weekly clear-out of lines over 7 years old is set up',
  case when exists (select 1 from cron.job j where j.jobname = 'patgo-history' and j.command like '%history_purge%') then 'PASS' else 'FAIL' end
order by 1;

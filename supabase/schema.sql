-- PATGo cloud — schema, row-level security and storage policy
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE per Supabase project: Dashboard → SQL Editor → New query → paste
-- this whole file → Run. Safe to run again (every statement is guarded), so a
-- half-finished first run can simply be repeated.
--
-- Source of truth: PATGo_Sync_Spec_v1_2.md sections 3–4, plus two additions
-- marked [v1.2] below. The app (V79) only READS profiles; the other tables
-- are created now so the isolation test has something real to test.

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  email          text not null,
  plan           text not null default 'trial'
                   check (plan in ('trial','active','lapsed','comped')),
  trial_ends_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.sessions (
  id             text not null,
  user_id        uuid not null references auth.users(id) on delete restrict,
  doc            jsonb not null,
  deleted        boolean not null default false,
  last_modified  timestamptz not null,
  updated_at     timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists sessions_user_updated on public.sessions (user_id, updated_at);

create table if not exists public.records (
  id             text not null,
  user_id        uuid not null references auth.users(id) on delete restrict,
  kind           text not null
                   check (kind in ('client','site','preset','template','instrument','settings')),
  doc            jsonb not null,
  deleted        boolean not null default false,
  last_modified  timestamptz not null,
  updated_at     timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists records_user_kind on public.records (user_id, kind, updated_at);

create table if not exists public.photos (
  id             text not null,
  user_id        uuid not null references auth.users(id) on delete restrict,
  session_id     text not null,
  item_id        text not null,
  storage_path   text not null,
  bytes          integer not null default 0,
  w              integer,
  h              integer,
  deleted        boolean not null default false,
  last_modified  timestamptz not null,
  updated_at     timestamptz not null default now(),
  primary key (user_id, id)
);

-- V88: when each photo was taken, so another phone can show a job's photos in
-- order (V89). Safe to re-run; on an existing project paste just this line.
alter table public.photos add column if not exists taken_at timestamptz;

-- V89: a small preview ({user_id}/{photo_id}_t.jpg, same folder, same policy)
-- exists for this photo. Set only after the preview file is up, so another
-- phone can trust it. Safe to re-run; on an existing project paste just this line.
alter table public.photos add column if not exists thumb boolean not null default false;

-- V92: each job's fingerprint (the app's syncHash of the job's canonical JSON),
-- sent by the phone in the SAME write as the doc. The pull reads id + fp first
-- and downloads doc only where fp differs from the phone's copy (R17). On an
-- existing project run supabase/v92-fingerprint.sql instead (it checks itself).
alter table public.sessions add column if not exists fp text;

-- A write that changes doc WITHOUT a new fp (a phone still on V91, a hand edit
-- in the dashboard) blanks fp, so no phone ever trusts a fingerprint that no
-- longer describes the doc. Blank means "download it" — the pre-V92 behaviour.
-- (A PostgREST upsert sets only the columns it sends, so an older phone's
-- update keeps the OLD fp unless this clears it.)
create or replace function public.sessions_fp_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.doc is distinct from old.doc and new.fp is not distinct from old.fp then
    new.fp := null;
  end if;
  return new;
end;
$$;
drop trigger if exists sessions_fp_guard on public.sessions;
create trigger sessions_fp_guard before update on public.sessions
  for each row execute function public.sessions_fp_guard();

-- V93: item and fail counts for the cloud job cards, worked out BY THE
-- DATABASE from doc (no phone writes them; any version keeps working).
-- Existing projects: supabase/v93-archive.sql (the same, plus self-checks).
create or replace function public.job_item_count(d jsonb)
returns integer language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(d->'items') = 'array' then jsonb_array_length(d->'items') else 0 end
$$;
create or replace function public.job_fail_count(d jsonb)
returns integer language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(d->'items') = 'array'
              then (select count(*)::integer from jsonb_array_elements(d->'items') e
                    where e->>'result' = 'fail')
              else 0 end
$$;
alter table public.sessions add column if not exists n_items integer
  generated always as (public.job_item_count(doc)) stored;
alter table public.sessions add column if not exists n_fails integer
  generated always as (public.job_fail_count(doc)) stored;
-- V108: each job's size (its contents as text) for Settings → Data → Cloud
-- Storage. Existing projects: supabase/v108-storage.sql (plus self-checks).
create or replace function public.job_doc_bytes(d jsonb)
returns integer language sql immutable set search_path = '' as $$
  select coalesce(octet_length(d::text), 0)
$$;
alter table public.sessions add column if not exists doc_bytes integer
  generated always as (public.job_doc_bytes(doc)) stored;

-- [v1.2] updated_at must move on EVERY update, not just insert. The sync pull
-- asks for "rows changed since X" by updated_at; a default alone only stamps
-- the first write, so later edits would never be pulled by another device.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','sessions','records','photos'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- V113: businesses, the business stamp and the delete guard. Existing
-- projects: supabase/v113-organisations.sql (the same, plus self-checks).

-- ------------------------------------------------------------ businesses
create table if not exists public.organisations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- (org, person) — several businesses per person are allowed (3C). is_default
-- marks the one their new rows are stamped with: at most one per person.
-- The login's memberships go with the login (9A); the business's work does not.
create table if not exists public.memberships (
  org_id      uuid not null references public.organisations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null
                check (role in ('owner','team_leader','engineer','office')),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create unique index if not exists memberships_one_default on public.memberships (user_id) where is_default;
create index if not exists memberships_user on public.memberships (user_id);

do $$
declare t text;
begin
  foreach t in array array['organisations','memberships'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ------------------------------------------------- the rule helpers
-- security definer + empty search_path: they read memberships with the owner's
-- rights, so a policy never reads memberships under its OWN rules (recursion).
-- auth.uid() is the signed-in person whoever runs the function.

-- The person's default business (the stamp for their new rows).
create or replace function public.default_org(u uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.org_id from public.memberships m where m.user_id = u and m.is_default limit 1
$$;

-- My role in a business, or null if I don't belong to it.
create or replace function public.my_role(o uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m where m.org_id = o and m.user_id = auth.uid()
$$;

-- How many people belong to a business.
create or replace function public.org_size(o uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.memberships m where m.org_id = o
$$;

-- 6A: Owner, Team leader and Office read the whole business.
create or replace function public.can_read_org(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role(o) in ('owner','team_leader','office'), false)
$$;

-- 12A: who may delete from the cloud. Owner / Team leader / Office; or anyone
-- in a business of one; or the dashboard / server (no signed-in person).
create or replace function public.can_wipe(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is null
      or coalesce(public.my_role(o) in ('owner','team_leader','office'), false)
      or (public.my_role(o) is not null and public.org_size(o) = 1)
$$;

-- ------------------------------------------------- the business stamp (2A)
-- Added empty first (no rewrite, no trigger), filled below, then required.
alter table public.sessions add column if not exists org_id uuid references public.organisations(id) on delete restrict;
alter table public.records  add column if not exists org_id uuid references public.organisations(id) on delete restrict;
alter table public.photos   add column if not exists org_id uuid references public.organisations(id) on delete restrict;
create index if not exists sessions_org_updated on public.sessions (org_id, updated_at);
create index if not exists records_org_updated  on public.records  (org_id, updated_at);
create index if not exists photos_org_updated   on public.photos   (org_id, updated_at);
create index if not exists photos_storage_path  on public.photos   (storage_path);

-- Insert: no stamp sent (every phone) → the writer's default business.
-- Update: the stamp never changes once set (a phone's upsert never sends it).
create or replace function public.org_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.org_id is null then
      new.org_id := public.default_org(new.user_id);
      if new.org_id is null then
        raise exception 'PATGo: account % has no business', new.user_id;
      end if;
    end if;
  elsif old.org_id is not null then
    new.org_id := old.org_id;
  end if;
  return new;
end;
$$;

-- 12A: a delete from a phone is an update that sets deleted (and empties the
-- job). Refused unless can_wipe. Upserts reach this too (ON CONFLICT → UPDATE).
-- ⚠ Named so it fires AFTER org_stamp (same-event triggers run in name order).
create or replace function public.wipe_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted and not old.deleted and not public.can_wipe(new.org_id) then
    raise exception 'PATGo: only the business owner, a team leader or the office can delete this from the cloud'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['sessions','records','photos'] loop
    execute format('drop trigger if exists org_stamp on public.%I', t);
    execute format('create trigger org_stamp before insert or update on public.%I
                    for each row execute function public.org_stamp()', t);
  end loop;
  foreach t in array array['sessions','photos'] loop
    execute format('drop trigger if exists wipe_guard on public.%I', t);
    execute format('create trigger wipe_guard before update on public.%I
                    for each row execute function public.wipe_guard()', t);
  end loop;
end $$;

-- ---------------------------------- every account a business of one (4A)
do $$
declare u record; o uuid;
begin
  for u in select au.id from auth.users au
           where not exists (select 1 from public.memberships m where m.user_id = au.id) loop
    insert into public.organisations default values returning id into o;
    insert into public.memberships (org_id, user_id, role, is_default) values (o, u.id, 'owner', true);
  end loop;
  -- A person with businesses but no default (only by hand): their first one.
  update public.memberships m set is_default = true
  where not exists (select 1 from public.memberships d where d.user_id = m.user_id and d.is_default)
    and m.org_id = (select f.org_id from public.memberships f where f.user_id = m.user_id
                    order by f.created_at, f.org_id limit 1);
end $$;

-- ------------------------------------------- stamp the existing rows
-- touch_updated_at is paused for this one update, so stamping is not a change
-- any phone pulls. The counts land in _v113_stamp for the self-check.
drop table if exists pg_temp._v113_stamp;
create temp table _v113_stamp (tbl text, stamped int, moved int);
do $$
declare t text; s int; mv int;
begin
  foreach t in array array['sessions','records','photos'] loop
    execute format('drop table if exists pg_temp._v113_snap');
    execute format('create temp table _v113_snap as select user_id, id, updated_at from public.%I where org_id is null', t);
    execute format('alter table public.%I disable trigger touch_updated_at', t);
    execute format('update public.%I x set org_id = m.org_id from public.memberships m
                    where m.user_id = x.user_id and m.is_default and x.org_id is null', t);
    get diagnostics s = row_count;
    execute format('alter table public.%I enable trigger touch_updated_at', t);
    execute format('select count(*) from _v113_snap n join public.%I x on x.user_id = n.user_id and x.id = n.id
                    where x.updated_at is distinct from n.updated_at', t) into mv;
    insert into _v113_stamp values (t, s, mv);
  end loop;
  drop table if exists pg_temp._v113_snap;
end $$;

alter table public.sessions alter column org_id set not null;
alter table public.records  alter column org_id set not null;
alter table public.photos   alter column org_id set not null;

-- -------------------------------- a login with work cannot be deleted (10A)
-- Was "on delete cascade": deleting a login deleted all its jobs at once.
-- Now the delete is refused while any job, record or photo row is theirs.
-- Profiles and memberships still go with the login (9A).
do $$
declare r record;
begin
  for r in select c.conname, c.conrelid::regclass as tbl from pg_constraint c
           where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
             and c.conrelid in ('public.sessions'::regclass, 'public.records'::regclass, 'public.photos'::regclass)
             and c.confdeltype <> 'r' loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I foreign key (user_id) references auth.users(id) on delete restrict',
                   r.tbl, r.conname);
  end loop;
end $$;

-- ------------------------------------------------ profile on every new user
-- V113: + a business of their own, as Owner (4A).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare o uuid;
begin
  insert into public.profiles (id, email, plan, trial_ends_at)
  values (new.id, new.email, 'trial', now() + interval '30 days')
  on conflict (id) do nothing;
  if not exists (select 1 from public.memberships m where m.user_id = new.id) then
    insert into public.organisations default values returning id into o;
    insert into public.memberships (org_id, user_id, role, is_default) values (o, new.id, 'owner', true);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users created BEFORE this file was run get their profile now.
insert into public.profiles (id, email, plan, trial_ends_at)
select id, coalesce(email, ''), 'trial', now() + interval '30 days' from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------- row-level security
alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.records  enable row level security;
alter table public.photos   enable row level security;

-- Jobs, records, photos: the V113 business rules, after the storage bucket below.

-- Profiles: readable by the owner, writable by NOBODY through the app.
-- There is deliberately no insert/update/delete policy.
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

-- [v1.2] Explicit grants rather than relying on project defaults, which
-- Supabase has been changing. Signed-out visitors (anon) get nothing at all;
-- signed-in users get only what the policies above then narrow to their rows.
revoke all on public.profiles, public.sessions, public.records, public.photos from anon;
revoke all on public.profiles from authenticated;
grant  select on public.profiles to authenticated;
grant  select, insert, update, delete on public.sessions, public.records, public.photos to authenticated;

-- V93: photos per job for the cloud job cards. security_invoker: it reads the
-- photos table with the READER's rights, so the photos read rule decides what it can
-- count. Isolation checks 8a–8d. V108: + b, the bytes of those photos (last
-- column — a view may only gain columns at the end).
create or replace view public.session_photo_counts
  with (security_invoker = true) as
  select user_id, session_id, count(*)::integer as n, coalesce(sum(bytes), 0)::bigint as b
  from public.photos
  where deleted = false
  group by user_id, session_id;
revoke all on public.session_photo_counts from anon;
revoke all on public.session_photo_counts from authenticated;
grant select on public.session_photo_counts to authenticated;

-- --------------------------------------------------------------- storage
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

-- ------------------------------------------------------ the rules (6A, 12A)
alter table public.organisations enable row level security;
alter table public.memberships   enable row level security;

-- Jobs, records, photos: read your own while you belong to the row's business,
-- or the whole business as Owner / Team leader / Office. Write only your own,
-- only into a business you belong to. Hard deletes (no phone makes them) obey
-- 12A as well; records hold no job, so their deletes are not guarded.
do $$
declare t text;
begin
  foreach t in array array['sessions','records','photos'] loop
    execute format('drop policy if exists "own %s" on public.%I', t, t);
    execute format('drop policy if exists "read %s" on public.%I', t, t);
    execute format('drop policy if exists "add own %s" on public.%I', t, t);
    execute format('drop policy if exists "change own %s" on public.%I', t, t);
    execute format('drop policy if exists "delete own %s" on public.%I', t, t);
    execute format('create policy "read %s" on public.%I for select to authenticated
      using ((user_id = (select auth.uid()) and public.my_role(org_id) is not null)
             or public.can_read_org(org_id))', t, t);
    execute format('create policy "add own %s" on public.%I for insert to authenticated
      with check (user_id = (select auth.uid()) and public.my_role(org_id) is not null)', t, t);
    execute format('create policy "change own %s" on public.%I for update to authenticated
      using      (user_id = (select auth.uid()) and public.my_role(org_id) is not null)
      with check (user_id = (select auth.uid()) and public.my_role(org_id) is not null)', t, t);
    execute format('create policy "delete own %s" on public.%I for delete to authenticated
      using (user_id = (select auth.uid()) and public.my_role(org_id) is not null'
      || case when t = 'records' then ')' else ' and public.can_wipe(org_id))' end, t, t);
  end loop;
end $$;

-- Businesses and memberships: readable, never writable through the app (no
-- team screens yet — the profiles pattern). You see your own memberships;
-- an Owner also sees everyone in their business.
drop policy if exists "read my businesses" on public.organisations;
create policy "read my businesses" on public.organisations
  for select to authenticated
  using (public.my_role(id) is not null);

drop policy if exists "read memberships" on public.memberships;
create policy "read memberships" on public.memberships
  for select to authenticated
  using (user_id = (select auth.uid()) or public.my_role(org_id) = 'owner');

revoke all on public.organisations, public.memberships from anon;
revoke all on public.organisations, public.memberships from authenticated;
grant  select on public.organisations, public.memberships to authenticated;

-- ------------------------------------------------- photo files (7A, 12A)
-- Paths unchanged: {user_id}/{photo}.jpg and its preview {user_id}/{photo}_t.jpg.
-- A file is readable by its owner, or by whoever may read its photo ROW (the
-- row carries the business stamp; a folder does not — a person can work for
-- two businesses). Deleting a file follows 12A for that row's business, or for
-- the person's default business if no row names the file.
create or replace function public.can_read_photo_file(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
                 where p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg'))
                   and public.can_read_org(p.org_id))
$$;

create or replace function public.can_wipe_photo_file(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select bool_and(public.can_wipe(p.org_id)) from public.photos p
     where p.user_id = auth.uid()
       and p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg'))),
    public.can_wipe(public.default_org(auth.uid())))
$$;

drop policy if exists "own photo files" on storage.objects;
drop policy if exists "read photo files" on storage.objects;
drop policy if exists "add own photo files" on storage.objects;
drop policy if exists "change own photo files" on storage.objects;
drop policy if exists "delete own photo files" on storage.objects;
create policy "read photo files" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos'
         and ((storage.foldername(name))[1] = (select auth.uid())::text
              or public.can_read_photo_file(name)));
create policy "add own photo files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "change own photo files" on storage.objects
  for update to authenticated
  using      (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own photo files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
         and public.can_wipe_photo_file(name));

-- ------------------------------------------------- who may call the helpers
-- Policies call these as the signed-in person; nobody signed out ever does.
-- default_org and org_size are only used inside other helpers and triggers.
revoke all on function public.default_org(uuid), public.org_size(uuid),
                       public.my_role(uuid), public.can_read_org(uuid), public.can_wipe(uuid),
                       public.can_read_photo_file(text), public.can_wipe_photo_file(text)
  from public, anon, authenticated;
grant execute on function public.my_role(uuid), public.can_read_org(uuid), public.can_wipe(uuid),
                          public.can_read_photo_file(text), public.can_wipe_photo_file(text)
  to authenticated;



-- ================================================================ V133
-- The clean-up job, part 1 (old delete markers, report-only to begin with)
-- and the phones table. Existing projects: supabase/v133-cleanup.sql (plus
-- self-checks C1–C7). Kept in step with it by harness group 71.

-- ------------------------------------------------------------ the scheduler
-- Supabase Cron (pg_cron). Same as Dashboard → Integrations → Cron → Enable.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;


-- ------------------------------------------------------------ phones (4A)
-- One row per phone per account. The phone sends user_id, phone_id and
-- app_version only; the database fills the rest, so a phone can't claim a time,
-- a sign-in or a version number it didn't report.
create table if not exists public.phones (
  user_id       uuid not null references auth.users(id) on delete cascade,
  phone_id      text not null check (char_length(phone_id) between 8 and 64),
  app_version   text not null check (char_length(app_version) <= 16),
  version_num   integer,
  auth_session  uuid,
  first_seen    timestamptz not null default now(),
  seen_at       timestamptz not null default now(),
  primary key (user_id, phone_id)
);
create index if not exists phones_session on public.phones (auth_session);

-- 'V133' → 133, 'V133.1' → 133; anything else → null (treated as too old).
create or replace function public.app_version_num(v text)
returns integer language sql immutable set search_path = '' as $$
  select nullif(substring(coalesce(v, '') from '^[Vv]([0-9]{1,6})'), '')::integer
$$;

create or replace function public.phones_stamp()
returns trigger language plpgsql set search_path = '' as $$
declare
  sid text := nullif(coalesce(current_setting('request.jwt.claims', true), ''), '')::jsonb ->> 'session_id';
begin
  new.version_num := public.app_version_num(new.app_version);
  new.seen_at := now();
  if tg_op = 'INSERT' then
    new.first_seen := now();
  else
    new.first_seen := old.first_seen;
  end if;
  -- The sign-in this report arrived on. Kept from before when a request carries
  -- none (the dashboard), never taken from what the phone sent.
  if sid ~ '^[0-9a-fA-F-]{36}$' then
    new.auth_session := sid::uuid;
  elsif tg_op = 'UPDATE' then
    new.auth_session := old.auth_session;
  else
    new.auth_session := null;
  end if;
  return new;
end $$;

drop trigger if exists phones_stamp on public.phones;
create trigger phones_stamp before insert or update on public.phones
  for each row execute function public.phones_stamp();

alter table public.phones enable row level security;
drop policy if exists "read own phones" on public.phones;
drop policy if exists "add own phones" on public.phones;
drop policy if exists "change own phones" on public.phones;
create policy "read own phones" on public.phones
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own phones" on public.phones
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own phones" on public.phones
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.phones from anon;
revoke delete, truncate, references, trigger on public.phones from authenticated;
grant select, insert, update on public.phones to authenticated;


-- ------------------------------------------------------------ the job's settings
-- One row. Not reachable from the app at all (no rules = no rows for anyone).
create table if not exists public.cleanup_settings (
  id           integer primary key default 1 check (id = 1),
  mode         text not null default 'report' check (mode in ('report','clear')),
  marker_days  integer not null default 365 check (marker_days >= 365),
  phone_days   integer not null default 730 check (phone_days >= 365),
  min_version  integer not null default 133 check (min_version >= 133),
  updated_at   timestamptz not null default now()
);
insert into public.cleanup_settings (id) values (1) on conflict (id) do nothing;
alter table public.cleanup_settings enable row level security;
revoke all on public.cleanup_settings from anon, authenticated;

-- One line per run (6A). Table Editor → cleanup_runs.
create table if not exists public.cleanup_runs (
  id                     bigint generated always as identity primary key,
  ran_at                 timestamptz not null default now(),
  mode                   text not null,
  cutoff                 timestamptz not null,
  accounts               integer not null default 0,
  accounts_held          integer not null default 0,
  job_markers_kept       integer not null default 0,
  record_markers         integer not null default 0,
  photo_markers          integer not null default 0,
  photo_markers_file_left integer not null default 0,
  markers_held           integer not null default 0,
  records_cleared        integer not null default 0,
  photos_cleared         integer not null default 0,
  held                   jsonb not null default '[]'::jsonb,
  note                   text not null default ''
);
alter table public.cleanup_runs enable row level security;
revoke all on public.cleanup_runs from anon, authenticated;


-- ------------------------------------------------------------ the job
-- check_only = true: a report whatever the mode (the self-check below uses it).
-- ⚠ JOB MARKERS ARE NEVER DELETED HERE (3A). There is deliberately no
-- statement that removes rows from public.sessions; the self-check and the
-- app's harness (group 71) both fail if one appears.
create or replace function public.run_cleanup(check_only boolean default false)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  s public.cleanup_settings%rowtype;
  cut timestamptz;
  win timestamptz;
  clearing boolean;
  n_acc int; n_held int; n_jobs int; n_rec int; n_ph int; n_left int; n_mheld int;
  n_rc int := 0; n_pc int := 0;
  held_list jsonb;
  run_id bigint;
begin
  select * into s from public.cleanup_settings where id = 1;
  if not found then
    insert into public.cleanup_settings (id) values (1) returning * into s;
  end if;
  cut := now() - make_interval(days => greatest(s.marker_days, 365));
  win := now() - make_interval(days => s.phone_days);
  clearing := (s.mode = 'clear') and not check_only;

  -- Who is held back (4A): an account with a sign-in used inside the window
  -- whose phone has not reported min_version or later on THAT sign-in. Then
  -- every business such an account belongs to, so a teammate's rows wait too.
  drop table if exists pg_temp._cl_held_users;
  create temp table pg_temp._cl_held_users on commit drop as
  select ses.user_id,
         count(*) filter (where p.user_id is null)::int as not_reported,
         count(*) filter (where p.user_id is not null)::int as older
  from auth.sessions ses
  left join public.phones p on p.user_id = ses.user_id and p.auth_session = ses.id
  where greatest(ses.created_at, ses.updated_at, ses.refreshed_at at time zone 'UTC') > win
    and (p.user_id is null or coalesce(p.version_num, 0) < s.min_version)
  group by ses.user_id;

  drop table if exists pg_temp._cl_held_orgs;
  create temp table pg_temp._cl_held_orgs on commit drop as
  select distinct m.org_id from public.memberships m join pg_temp._cl_held_users h on h.user_id = m.user_id;

  select count(*) into n_acc from auth.users;
  select count(*) into n_held from pg_temp._cl_held_users;
  select count(*) into n_jobs from public.sessions where deleted and updated_at < cut;

  select count(*) filter (where not hold), count(*) filter (where hold)
    into n_rec, n_mheld
  from (select (r.user_id in (select user_id from pg_temp._cl_held_users)
                or r.org_id in (select org_id from pg_temp._cl_held_orgs)) as hold
        from public.records r where r.deleted and r.updated_at < cut) x;

  select count(*) filter (where not hold and not file_left),
         count(*) filter (where not hold and file_left),
         n_mheld + count(*) filter (where hold)
    into n_ph, n_left, n_mheld
  from (select (p.user_id in (select user_id from pg_temp._cl_held_users)
                or p.org_id in (select org_id from pg_temp._cl_held_orgs)) as hold,
               exists (select 1 from storage.objects o
                       where o.bucket_id = 'photos'
                         and o.name in (p.storage_path, regexp_replace(p.storage_path, '\.jpg$', '_t.jpg'))) as file_left
        from public.photos p where p.deleted and p.updated_at < cut) x;

  select coalesce(jsonb_agg(jsonb_build_object(
           'email', coalesce(u.email, h.user_id::text),
           'phones_not_reported', h.not_reported,
           'phones_older', h.older) order by u.email), '[]'::jsonb)
    into held_list
  from pg_temp._cl_held_users h left join auth.users u on u.id = h.user_id;

  if clearing then
    delete from public.records r
    where r.deleted and r.updated_at < cut
      and r.user_id not in (select user_id from pg_temp._cl_held_users)
      and r.org_id not in (select org_id from pg_temp._cl_held_orgs);
    get diagnostics n_rc = row_count;

    delete from public.photos p
    where p.deleted and p.updated_at < cut
      and p.user_id not in (select user_id from pg_temp._cl_held_users)
      and p.org_id not in (select org_id from pg_temp._cl_held_orgs)
      and not exists (select 1 from storage.objects o
                      where o.bucket_id = 'photos'
                        and o.name in (p.storage_path, regexp_replace(p.storage_path, '\.jpg$', '_t.jpg')));
    get diagnostics n_pc = row_count;
  end if;

  insert into public.cleanup_runs (mode, cutoff, accounts, accounts_held, job_markers_kept,
                                   record_markers, photo_markers, photo_markers_file_left,
                                   markers_held, records_cleared, photos_cleared, held, note)
  values (case when check_only then 'check' else s.mode end, cut, n_acc, n_held, n_jobs,
          n_rec, n_ph, n_left, n_mheld, n_rc, n_pc, held_list,
          case when clearing then 'cleared' else 'report only — nothing cleared' end)
  returning id into run_id;
  return run_id;
end $$;

revoke all on function public.run_cleanup(boolean) from public, anon, authenticated;
revoke all on function public.phones_stamp() from public, anon, authenticated;


-- ------------------------------------------------------------ the schedule (5A)
-- Sunday 02:17 UTC. Scheduling the same name again replaces it.
select cron.schedule('patgo-cleanup', '17 2 * * 0', 'select public.run_cleanup()');

-- Done. Next: run supabase/isolation-test.sql and check all rows say PASS.


-- ================================================================ V142
-- Paying: the plan belongs to the business; Stripe's side. Existing projects:
-- supabase/v142-billing.sql (plus self-checks B1–B6). Kept in step with it by
-- harness group 81.

-- ------------------------------------------------------------ the business's plan
alter table public.organisations add column if not exists plan text not null default 'trial';
alter table public.organisations add column if not exists trial_ends_at timestamptz;
alter table public.organisations add column if not exists stripe_customer text;
alter table public.organisations add column if not exists stripe_subscription text;
alter table public.organisations add column if not exists billing_status text;
alter table public.organisations add column if not exists billing_interval text;
alter table public.organisations add column if not exists period_end timestamptz;
alter table public.organisations add column if not exists cancel_at_period_end boolean not null default false;
alter table public.organisations add column if not exists billing_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'organisations_plan_check') then
    alter table public.organisations add constraint organisations_plan_check
      check (plan in ('trial','active','lapsed','comped'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'organisations_interval_check') then
    alter table public.organisations add constraint organisations_interval_check
      check (billing_interval is null or billing_interval in ('month','year'));
  end if;
end $$;
create unique index if not exists organisations_stripe_customer on public.organisations (stripe_customer)
  where stripe_customer is not null;
create index if not exists organisations_stripe_subscription on public.organisations (stripe_subscription)
  where stripe_subscription is not null;

-- Once: each business takes its plan from its owner. Run again, it copies the
-- same values back (the profiles are copies of the business by then).
update public.organisations o
set plan = p.plan, trial_ends_at = p.trial_ends_at
from public.memberships m
join public.profiles p on p.id = m.user_id
where m.org_id = o.id and m.role = 'owner'
  and (o.plan is distinct from p.plan or o.trial_ends_at is distinct from p.trial_ends_at);


-- ------------------------------------------------------------ the copies on profiles
-- The business → every member whose default it is. A copy that already matches
-- is left alone, so this never loops with the trigger below.
create or replace function public.org_plan_to_members()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p
  set plan = new.plan, trial_ends_at = new.trial_ends_at
  where p.id in (select m.user_id from public.memberships m where m.org_id = new.id and m.is_default)
    and (p.plan is distinct from new.plan or p.trial_ends_at is distinct from new.trial_ends_at);
  return null;
end;
$$;
drop trigger if exists org_plan_to_members on public.organisations;
create trigger org_plan_to_members
  after update of plan, trial_ends_at on public.organisations
  for each row execute function public.org_plan_to_members();

-- Joining a business, or changing which one is the default: the profile copies it.
create or replace function public.member_plan_copy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_default then
    update public.profiles p
    set plan = o.plan, trial_ends_at = o.trial_ends_at
    from public.organisations o
    where p.id = new.user_id and o.id = new.org_id
      and (p.plan is distinct from o.plan or p.trial_ends_at is distinct from o.trial_ends_at);
  end if;
  return null;
end;
$$;
drop trigger if exists member_plan_copy on public.memberships;
create trigger member_plan_copy
  after insert or update of is_default, org_id on public.memberships
  for each row execute function public.member_plan_copy();

-- A plan set by hand on a profile (the old way) goes up to the person's default
-- business, and from there to every member. A copy the triggers above write
-- already matches its business, so it goes no further (no loop).
create or replace function public.profile_plan_up()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.plan is distinct from old.plan or new.trial_ends_at is distinct from old.trial_ends_at then
    update public.organisations o
    set plan = new.plan, trial_ends_at = new.trial_ends_at
    where o.id = public.default_org(new.id)
      and (o.plan is distinct from new.plan or o.trial_ends_at is distinct from new.trial_ends_at);
  end if;
  return null;
end;
$$;
drop trigger if exists profile_plan_up on public.profiles;
create trigger profile_plan_up
  after update of plan, trial_ends_at on public.profiles
  for each row execute function public.profile_plan_up();

-- A new login: its business starts the 30-day trial (V113's sign-up, plus the
-- business's own plan). The profile copies it when the membership is made.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare o uuid; ends timestamptz := now() + interval '30 days';
begin
  insert into public.profiles (id, email, plan, trial_ends_at)
  values (new.id, new.email, 'trial', ends)
  on conflict (id) do nothing;
  if not exists (select 1 from public.memberships m where m.user_id = new.id) then
    insert into public.organisations (plan, trial_ends_at) values ('trial', ends) returning id into o;
    insert into public.memberships (org_id, user_id, role, is_default) values (o, new.id, 'owner', true);
  end if;
  return new;
end;
$$;


-- ------------------------------------------------------------ who sees what
-- Members read their business's plan and Stripe status; the Stripe ids only the
-- server functions (secret key) ever see.
revoke select on public.organisations from authenticated;
grant select (id, name, created_at, updated_at, plan, trial_ends_at, billing_status,
              billing_interval, period_end, cancel_at_period_end, billing_at)
  on public.organisations to authenticated;

-- The Subscription page's one read: the signed-in person's default business.
-- can_manage: only its Owner subscribes or opens the billing page.
create or replace function public.my_billing()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'status', o.billing_status,
    'interval', o.billing_interval,
    'period_end', o.period_end,
    'cancel_at_period_end', o.cancel_at_period_end,
    'has_customer', o.stripe_customer is not null,
    'has_subscription', o.stripe_subscription is not null,
    'role', m.role,
    'can_manage', m.role = 'owner')
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid() and m.is_default
  limit 1
$$;
revoke all on function public.my_billing() from public, anon;
grant execute on function public.my_billing() to authenticated;


-- ------------------------------------------------------------ the server's side
-- Called only by the server functions (Edge Functions, secret key = service_role).

-- Everything the checkout and billing-page functions need about a login.
create or replace function public.billing_context(u uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'org_id', o.id,
    'role', m.role,
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'stripe_customer', o.stripe_customer,
    'stripe_subscription', o.stripe_subscription,
    'status', o.billing_status)
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = u and m.is_default
  limit 1
$$;

-- Keeps the first Stripe customer made for a business (two taps at once both
-- making one: the second is told the first, and its own is never used).
create or replace function public.billing_set_customer(o uuid, cus text)
returns text language sql security definer set search_path = '' as $$
  update public.organisations
  set stripe_customer = coalesce(stripe_customer, cus)
  where id = o
  returning stripe_customer
$$;

-- What Stripe says about a subscription → the business's plan. The server
-- function always re-reads the subscription from Stripe first, so this is
-- always Stripe's latest word, whatever order its messages arrive in.
--   trialing / active / past_due          → active (still paying, or retrying)
--   canceled / unpaid / incomplete_expired / paused → lapsed, if it WAS paying;
--                                            a trial runs to its own end instead
--   incomplete                            → no change (checkout not finished)
-- A comped business keeps its plan; only Stripe's details are recorded.
-- A message about an OLD subscription never ends a newer, live one.
create or replace function public.billing_apply(
  o uuid, cus text, sub text, status text, every text,
  ends timestamptz, cancelling boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r public.organisations%rowtype;
  live boolean := status in ('trialing','active','past_due');
  over boolean := status in ('canceled','unpaid','incomplete_expired','paused');
  next_plan text;
begin
  if o is not null then
    select * into r from public.organisations where id = o for update;
  end if;
  if r.id is null and cus is not null then
    select * into r from public.organisations where stripe_customer = cus for update;
  end if;
  if r.id is null then return 'no business'; end if;
  if r.stripe_customer is not null and cus is not null and r.stripe_customer <> cus then
    return 'another customer';
  end if;
  if r.stripe_subscription is not null and sub is distinct from r.stripe_subscription
     and not live and r.billing_status in ('trialing','active','past_due') then
    return 'old subscription';
  end if;

  next_plan := r.plan;
  if r.plan <> 'comped' then
    if live then next_plan := 'active';
    elsif over and r.plan = 'active' then next_plan := 'lapsed';
    end if;
  end if;

  update public.organisations set
    stripe_customer      = coalesce(r.stripe_customer, cus),
    stripe_subscription  = coalesce(sub, r.stripe_subscription),
    billing_status       = status,
    billing_interval     = case when every in ('month','year') then every else r.billing_interval end,
    period_end           = ends,
    cancel_at_period_end = coalesce(cancelling, false),
    billing_at           = now(),
    plan                 = next_plan
  where id = r.id;
  return 'plan ' || next_plan;
end;
$$;

-- One line per message from Stripe. Table Editor → billing_events.
create table if not exists public.billing_events (
  id           text primary key,          -- Stripe's event id (evt_…)
  type         text not null,
  org_id       uuid,
  result       text,
  received_at  timestamptz not null default now()
);
alter table public.billing_events enable row level security;
revoke all on public.billing_events from anon, authenticated;

-- Written AFTER the change is made, so a message that failed half-way is simply
-- handled again when Stripe retries it (handling one twice changes nothing: the
-- subscription is always re-read from Stripe).
create or replace function public.billing_event_log(eid text, etype text, o uuid, outcome text)
returns void language sql security definer set search_path = '' as $$
  insert into public.billing_events (id, type, org_id, result) values (eid, etype, o, outcome)
  on conflict (id) do update set org_id = excluded.org_id, result = excluded.result, received_at = now()
$$;

revoke all on function public.billing_context(uuid), public.billing_set_customer(uuid, text),
                       public.billing_apply(uuid, text, text, text, text, timestamptz, boolean),
                       public.billing_event_log(text, text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.billing_context(uuid), public.billing_set_customer(uuid, text),
                          public.billing_apply(uuid, text, text, text, text, timestamptz, boolean),
                          public.billing_event_log(text, text, uuid, text)
  to service_role;
grant select, insert, update on public.billing_events to service_role;


-- ================================================================ V143
-- Enforcement: the business keeps the date its paid plan lapsed (phones count
-- the grace from it), and the database refuses a locked business's uploads 14
-- days after its plan ended (7 grace + 7 catch-up). Existing projects:
-- supabase/v143-enforcement.sql (the same, plus self-checks C1–C6). Kept in
-- step with it by harness group 82.

-- ------------------------------------------------------------ when a paid plan lapsed (3A)
alter table public.organisations add column if not exists lapsed_at timestamptz;
alter table public.profiles add column if not exists lapsed_at timestamptz;

-- Entering `lapsed` stamps the moment (unless the same edit sets the date by
-- hand — testing); any other plan clears it. A business that was already lapsed
-- before V143 gets its last word from Stripe as the date (below), or now.
create or replace function public.org_lapsed_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.plan = 'lapsed' then
    if tg_op = 'INSERT' then
      new.lapsed_at := coalesce(new.lapsed_at, now());
    elsif old.plan is distinct from 'lapsed' and new.lapsed_at is not distinct from old.lapsed_at then
      new.lapsed_at := now();
    end if;
  else
    new.lapsed_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists org_lapsed_at on public.organisations;
create trigger org_lapsed_at
  before insert or update on public.organisations
  for each row execute function public.org_lapsed_at();

update public.organisations set lapsed_at = coalesce(billing_at, now())
where plan = 'lapsed' and lapsed_at is null;

-- The copies carry the date too (V142's three triggers, one column more). The
-- date never goes UP from a profile on its own: a hand edit of a profile's plan
-- still does, and the business then stamps its own date and copies it down.
create or replace function public.org_plan_to_members()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles p
  set plan = new.plan, trial_ends_at = new.trial_ends_at, lapsed_at = new.lapsed_at
  where p.id in (select m.user_id from public.memberships m where m.org_id = new.id and m.is_default)
    and (p.plan is distinct from new.plan or p.trial_ends_at is distinct from new.trial_ends_at
         or p.lapsed_at is distinct from new.lapsed_at);
  return null;
end;
$$;
drop trigger if exists org_plan_to_members on public.organisations;
create trigger org_plan_to_members
  after update of plan, trial_ends_at, lapsed_at on public.organisations
  for each row execute function public.org_plan_to_members();

create or replace function public.member_plan_copy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_default then
    update public.profiles p
    set plan = o.plan, trial_ends_at = o.trial_ends_at, lapsed_at = o.lapsed_at
    from public.organisations o
    where p.id = new.user_id and o.id = new.org_id
      and (p.plan is distinct from o.plan or p.trial_ends_at is distinct from o.trial_ends_at
           or p.lapsed_at is distinct from o.lapsed_at);
  end if;
  return null;
end;
$$;

-- Fill every copy once (a re-run finds nothing to do).
update public.profiles p
set lapsed_at = o.lapsed_at
from public.memberships m
join public.organisations o on o.id = m.org_id
where m.user_id = p.id and m.is_default and p.lapsed_at is distinct from o.lapsed_at;

-- Phones read it: on the business (column grant, as V142) and in my_billing.
grant select (lapsed_at) on public.organisations to authenticated;

create or replace function public.my_billing()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'lapsed_at', o.lapsed_at,
    'status', o.billing_status,
    'interval', o.billing_interval,
    'period_end', o.period_end,
    'cancel_at_period_end', o.cancel_at_period_end,
    'has_customer', o.stripe_customer is not null,
    'has_subscription', o.stripe_subscription is not null,
    'role', m.role,
    'can_manage', m.role = 'owner')
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid() and m.is_default
  limit 1
$$;
revoke all on function public.my_billing() from public, anon;
grant execute on function public.my_billing() to authenticated;


-- ------------------------------------------------------------ may this business upload? (1A, 2A)
-- ⚠ 14 days = the phone's 7 days' grace (PLAN_GRACE_DAYS) + 7 days' catch-up
-- (2A). Change one and the other must move with it, or a phone that still lets
-- an engineer log would be refused — or a locked one taken from.
-- An unknown business, or a lapsed one with no date at all, is let through:
-- the membership rules already decide WHO may write; this only decides WHEN.
create or replace function public.can_upload(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when x.plan in ('active','comped') then true
      when x.plan = 'trial'  then x.trial_ends_at is null or now() < x.trial_ends_at + interval '14 days'
      when x.plan = 'lapsed' then x.lapsed_at is null or now() < x.lapsed_at + interval '14 days'
      else true end
    from public.organisations x where x.id = o), true)
$$;

-- Jobs, settings, photo rows: refused on the way in. ⚠ Named so it fires AFTER
-- org_stamp (same-event triggers run in name order): a new row's business is
-- only known once the stamp has filled it.
create or replace function public.plan_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.can_upload(new.org_id) then
    raise exception 'patgo_plan_locked: this business''s PATGo plan has ended, so the cloud is not taking changes'
      using errcode = '42501', hint = 'Renew in PATGo: Settings, Account & Sync, Subscription.';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['sessions','records','photos'] loop
    execute format('drop trigger if exists plan_guard on public.%I', t);
    execute format('create trigger plan_guard before insert or update on public.%I
                    for each row execute function public.plan_guard()', t);
  end loop;
end $$;

-- Photo files: the person's own folder, while their default business may upload.
-- Reading and deleting files are unchanged. ⚠ The policy runs as the signed-in
-- person, who may not call default_org or can_upload directly (closed since
-- V113) — so it asks this one helper, which reads with the owner's rights. A
-- policy calling a closed function refuses EVERY upload, paid or not (caught on
-- the V143 stand-in before it shipped).
create or replace function public.can_upload_files()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.can_upload(public.default_org(auth.uid()))
$$;

drop policy if exists "add own photo files" on storage.objects;
drop policy if exists "change own photo files" on storage.objects;
create policy "add own photo files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.can_upload_files()));
create policy "change own photo files" on storage.objects
  for update to authenticated
  using      (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.can_upload_files()));

revoke all on function public.can_upload(uuid), public.can_upload_files(), public.plan_guard()
  from public, anon, authenticated;
grant execute on function public.can_upload_files() to authenticated;

-- ================================================================ V149
-- Every job knows its business: a phone may name the business a NEW job is for
-- (kept only if the writer belongs to it, else the default); a photo row takes
-- its job's business; my_businesses() and set_business_name() (Owner only).
-- Existing projects: supabase/v149-business-per-job.sql (the same, plus
-- self-checks B1–B5). Kept in step with it by harness group 88. Comes AFTER
-- V113's org_stamp on purpose: this definition replaces it.

-- ------------------------------------------------- the stamp (new jobs)
-- Insert: a named business is kept only if the writer belongs to it; a photo
--         with none takes its job's; anything left gets the writer's default.
-- Update: the stamp never changes once set (unchanged from V113 — a phone's
--         upsert may name a business, and it is ignored).
-- ⚠ RLS checks the row AFTER this trigger, so a business swapped for the default
-- here is checked as the default — an old membership never turns into an error.
create or replace function public.org_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.org_id is not null and not exists (
      select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
    ) then
      new.org_id := null;
    end if;
    -- (Only reached for photos: NEW.session_id exists on that table alone.)
    if new.org_id is null and tg_table_name = 'photos' then
      select s.org_id into new.org_id from public.sessions s
      where s.user_id = new.user_id and s.id = new.session_id;
      if new.org_id is not null and not exists (
        select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
      ) then
        new.org_id := null;
      end if;
    end if;
    if new.org_id is null then
      new.org_id := public.default_org(new.user_id);
      if new.org_id is null then
        raise exception 'PATGo: account % has no business', new.user_id;
      end if;
    end if;
  elsif old.org_id is not null then
    new.org_id := old.org_id;
  end if;
  return new;
end;
$$;


-- ------------------------------------------------- my businesses
create or replace function public.my_businesses()
returns table (id uuid, name text, role text, is_default boolean, members integer)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, m.role, m.is_default, public.org_size(o.id)
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid()
  order by m.is_default desc, o.created_at, o.id
$$;
revoke all on function public.my_businesses() from public, anon;
grant execute on function public.my_businesses() to authenticated;


-- ------------------------------------------------- naming (3A)
-- The Owner only. 1–80 characters after trimming; returns the name kept.
create or replace function public.set_business_name(o uuid, n text)
returns text language plpgsql security definer set search_path = '' as $$
declare v text := btrim(coalesce(n, ''));
begin
  if public.my_role(o) is distinct from 'owner' then
    raise exception 'PATGo: only the owner can name this business' using errcode = '42501';
  end if;
  if length(v) < 1 or length(v) > 80 then
    raise exception 'PATGo: a business name is 1 to 80 characters' using errcode = '22023';
  end if;
  update public.organisations set name = v where id = o;
  return v;
end;
$$;
revoke all on function public.set_business_name(uuid, text) from public, anon;
grant execute on function public.set_business_name(uuid, text) to authenticated;


-- ============================================================ V150
-- Moving a job to another business (Change…): the move record, the move, the
-- request and its approval. Existing projects: supabase/v150-business-move.sql
-- (the same, plus self-checks). This org_stamp replaces V149's above.

-- ------------------------------------------------- the move log (1A)
-- One row per move or request. Kept for good: no app can write, change or
-- delete a row — only the functions below, and they only ever close a WAITING
-- row (waiting → moved / refused / cancelled / dropped). No foreign key to the
-- job: the record outlives the job (7 years, like everything else).
create table if not exists public.job_moves (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete restrict,   -- the job's owner
  session_id    text not null,
  from_org      uuid not null references public.organisations(id) on delete restrict,
  to_org        uuid not null references public.organisations(id) on delete restrict,
  requested_by  uuid not null references auth.users(id) on delete restrict,
  requested_at  timestamptz not null default clock_timestamp(),
  status        text not null check (status in ('waiting','moved','refused','cancelled','dropped')),
  decided_by    uuid references auth.users(id) on delete restrict,
  decided_at    timestamptz
);
alter table public.job_moves alter column requested_at set default clock_timestamp();
create index if not exists job_moves_job on public.job_moves (user_id, session_id, requested_at);
create index if not exists job_moves_from on public.job_moves (from_org, status);
-- One waiting request per job at a time.
create unique index if not exists job_moves_one_waiting on public.job_moves (user_id, session_id) where status = 'waiting';

alter table public.job_moves enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.job_moves from public, anon, authenticated;
grant select on public.job_moves to authenticated;
drop policy if exists "read job moves" on public.job_moves;
-- The job's owner, and whoever reads either business (Owner / Team leader / Office).
create policy "read job moves" on public.job_moves for select to authenticated
  using (user_id = auth.uid() or public.can_read_org(from_org) or public.can_read_org(to_org));

-- Belt and braces under the grants: a row is never deleted by a signed-in
-- person, and only a waiting row ever changes — its status and who decided.
create or replace function public.job_moves_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if auth.uid() is not null then
      raise exception 'PATGo: the move record is kept' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'waiting'
     or new.user_id is distinct from old.user_id or new.session_id is distinct from old.session_id
     or new.from_org is distinct from old.from_org or new.to_org is distinct from old.to_org
     or new.requested_by is distinct from old.requested_by or new.requested_at is distinct from old.requested_at then
    raise exception 'PATGo: the move record is kept as it was' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists job_moves_guard on public.job_moves;
create trigger job_moves_guard before update or delete on public.job_moves
  for each row execute function public.job_moves_guard();


-- ------------------------------------------------- the stamp (V150)
-- Insert: unchanged from V149 (a named business only if the writer belongs to
--         it; a photo follows its job; else the default).
-- Update: the stamp still never changes — EXCEPT the one change the move itself
--         makes (_job_move_apply below), which marks its transaction with
--         exactly which job is going where. An upload naming a business is
--         still ignored, as since V113. Settings (records) never move.
-- ⚠ The mark is a transaction-local setting no app can make (there is no way to
-- run SQL from a phone), and the destination must still be one the job's owner
-- belongs to.
create or replace function public.org_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare mv text; ok boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.org_id is not null and not exists (
      select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
    ) then
      new.org_id := null;
    end if;
    -- (Only reached for photos: NEW.session_id exists on that table alone.)
    if new.org_id is null and tg_table_name = 'photos' then
      select s.org_id into new.org_id from public.sessions s
      where s.user_id = new.user_id and s.id = new.session_id;
      if new.org_id is not null and not exists (
        select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
      ) then
        new.org_id := null;
      end if;
    end if;
    if new.org_id is null then
      new.org_id := public.default_org(new.user_id);
      if new.org_id is null then
        raise exception 'PATGo: account % has no business', new.user_id;
      end if;
    end if;
  elsif old.org_id is not null and new.org_id is distinct from old.org_id then
    mv := coalesce(current_setting('patgo.job_move', true), '');
    if mv <> '' and new.org_id is not null and tg_table_name in ('sessions', 'photos') then
      if tg_table_name = 'sessions' then
        ok := mv = new.user_id::text || '/' || new.id || '/' || new.org_id::text;
      else
        -- (Only reached for photos, as above.)
        ok := mv = new.user_id::text || '/' || new.session_id || '/' || new.org_id::text;
      end if;
      ok := ok and exists (select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id);
    end if;
    if not ok then
      new.org_id := old.org_id;
    end if;
  end if;
  return new;
end;
$$;


-- ------------------------------------------------- the move (V150)
-- Someone's role in a business (any person — the helpers above ask for "me").
create or replace function public.member_role(o uuid, u uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m where m.org_id = o and m.user_id = u
$$;

-- The move itself: the job row and its photo rows, together. Never called by a
-- phone (closed below) — only by move_job and _job_move_decide.
create or replace function public._job_move_apply(u uuid, job text, o_from uuid, o_to uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform set_config('patgo.job_move', u::text || '/' || job || '/' || o_to::text, true);
  update public.sessions set org_id = o_to where user_id = u and id = job and org_id = o_from;
  get diagnostics n = row_count;
  if n <> 1 then
    perform set_config('patgo.job_move', '', true);
    raise exception 'patgo_move_gone: that job is not where it was' using errcode = 'P0002';
  end if;
  update public.photos set org_id = o_to where user_id = u and session_id = job and org_id is distinct from o_to;
  perform set_config('patgo.job_move', '', true);
  if not exists (select 1 from public.sessions where user_id = u and id = job and org_id = o_to) then
    raise exception 'patgo_move_gone: the move did not take' using errcode = 'P0002';
  end if;
end;
$$;

-- Job settings → Business → Change… (2A). Your own job, in the cloud, not
-- deleted, unlocked, no certificate number; you belong to both businesses.
-- Out of a business where you are the Owner → moved now. Otherwise (a team
-- business you're Engineer / Team leader / Office in) → a request, waiting for
-- someone ELSE (Owner / Team leader / Office of that business) to approve.
-- Returns 'moved' or 'waiting'.
create or replace function public.move_job(job text, target uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  r_from text; r_to text;
begin
  if me is null then
    raise exception 'patgo_move_role: sign in first' using errcode = '42501';
  end if;
  select x.org_id, x.doc, x.deleted into s from public.sessions x
  where x.user_id = me and x.id = job for update;
  if not found or s.deleted then
    raise exception 'patgo_move_gone: that job is not in the cloud' using errcode = 'P0002';
  end if;
  if target is null or s.org_id = target then
    raise exception 'patgo_move_same: the job is already there' using errcode = '22023';
  end if;
  r_from := public.member_role(s.org_id, me);
  r_to := public.member_role(target, me);
  if r_from is null or r_to is null then
    raise exception 'patgo_move_both: you need to belong to both businesses' using errcode = '42501';
  end if;
  if coalesce(s.doc ->> 'locked', '') = 'true' or coalesce(s.doc ->> 'certNo', '') <> '' then
    raise exception 'patgo_move_locked: a locked or certified job stays where it is' using errcode = '22023';
  end if;
  if exists (select 1 from public.job_moves m where m.user_id = me and m.session_id = job and m.status = 'waiting') then
    raise exception 'patgo_move_waiting: this job already has a move waiting' using errcode = '22023';
  end if;
  if r_from = 'owner' then
    perform public._job_move_apply(me, job, s.org_id, target);
    insert into public.job_moves (user_id, session_id, from_org, to_org, requested_by, status, decided_by, decided_at)
    values (me, job, s.org_id, target, me, 'moved', me, clock_timestamp());
    return 'moved';
  end if;
  insert into public.job_moves (user_id, session_id, from_org, to_org, requested_by, status)
  values (me, job, s.org_id, target, me, 'waiting');
  return 'waiting';
end;
$$;

-- The person who asked takes a waiting request back. dropped = true when the
-- phone found the job locked or certified meanwhile (2A).
create or replace function public.cancel_job_move(move uuid, dropped boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare m record; st text := case when dropped then 'dropped' else 'cancelled' end;
begin
  select * into m from public.job_moves x where x.id = move for update;
  if not found or m.requested_by is distinct from auth.uid() then
    raise exception 'patgo_move_role: only the person who asked can take it back' using errcode = '42501';
  end if;
  if m.status <> 'waiting' then
    return m.status;
  end if;
  update public.job_moves set status = st, decided_by = auth.uid(), decided_at = clock_timestamp() where id = move;
  return st;
end;
$$;

-- Approve or refuse a waiting request, as person `decider` — someone ELSE who
-- is Owner / Team leader / Office of the business the job is leaving. On
-- approval it is checked again: still there, still unlocked and uncertified,
-- its owner still in both — otherwise 'dropped'. Closed to phones: they use
-- decide_job_move (below), which is this as the signed-in person. The test aid
-- (supabase/v150-test-decide-move.sql) calls it directly from the SQL Editor.
create or replace function public._job_move_decide(move uuid, approve boolean, decider uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare m record; s record;
begin
  select * into m from public.job_moves x where x.id = move for update;
  if not found or m.status <> 'waiting' then
    raise exception 'patgo_move_stale: that request is no longer waiting' using errcode = 'P0002';
  end if;
  if decider is null or decider = m.requested_by then
    raise exception 'patgo_move_self: someone else has to approve this' using errcode = '42501';
  end if;
  if coalesce(public.member_role(m.from_org, decider) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_move_role: only the Owner, a Team leader or the Office can decide this' using errcode = '42501';
  end if;
  if not approve then
    update public.job_moves set status = 'refused', decided_by = decider, decided_at = clock_timestamp() where id = move;
    return 'refused';
  end if;
  select x.org_id, x.doc, x.deleted into s from public.sessions x
  where x.user_id = m.user_id and x.id = m.session_id for update;
  if not found or s.deleted or s.org_id is distinct from m.from_org
     or coalesce(s.doc ->> 'locked', '') = 'true' or coalesce(s.doc ->> 'certNo', '') <> ''
     or public.member_role(m.to_org, m.user_id) is null then
    update public.job_moves set status = 'dropped', decided_by = decider, decided_at = clock_timestamp() where id = move;
    return 'dropped';
  end if;
  perform public._job_move_apply(m.user_id, m.session_id, m.from_org, m.to_org);
  update public.job_moves set status = 'moved', decided_by = decider, decided_at = clock_timestamp() where id = move;
  return 'moved';
end;
$$;

create or replace function public.decide_job_move(move uuid, approve boolean)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'patgo_move_role: sign in first' using errcode = '42501';
  end if;
  return public._job_move_decide(move, approve, auth.uid());
end;
$$;

-- The phone's view: the latest move or request for each of MY jobs, with both
-- businesses' names (a business I've since left still has its name here).
-- V157: dropped first — V157 widens it (decided_name), and Postgres won't change a
-- function's columns in place, so a re-run would otherwise stop here. Re-running
-- this puts V150's shape back: run supabase/v157-approvals.sql again after.
drop function if exists public.my_job_moves();
create or replace function public.my_job_moves()
returns table (id uuid, session_id text, from_org uuid, from_name text, to_org uuid, to_name text,
               status text, requested_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (m.session_id)
         m.id, m.session_id, m.from_org, f.name, m.to_org, t.name, m.status, m.requested_at, m.decided_at
  from public.job_moves m
  join public.organisations f on f.id = m.from_org
  join public.organisations t on t.id = m.to_org
  where m.user_id = auth.uid()
  order by m.session_id, m.requested_at desc, m.id
$$;

revoke all on function public.member_role(uuid, uuid) from public, anon, authenticated;
revoke all on function public._job_move_apply(uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public._job_move_decide(uuid, boolean, uuid) from public, anon, authenticated;
revoke all on function public.move_job(text, uuid) from public, anon;
revoke all on function public.cancel_job_move(uuid, boolean) from public, anon;
revoke all on function public.decide_job_move(uuid, boolean) from public, anon;
revoke all on function public.my_job_moves() from public, anon;
grant execute on function public.move_job(text, uuid) to authenticated;
grant execute on function public.cancel_job_move(uuid, boolean) to authenticated;
grant execute on function public.decide_job_move(uuid, boolean) to authenticated;
grant execute on function public.my_job_moves() to authenticated;


-- ============================================================ V151
-- The minimum app version: one setting (starts at 151), a raise for one account
-- (testing), what a phone reads, and the invite check V152 uses. Existing
-- projects: supabase/v151-min-version.sql (the same, plus self-checks).
-- Raise it later with:  update public.app_settings set min_version = NNN where id = 1;

-- ------------------------------------------------- the setting
create table if not exists public.app_settings (
  id                 integer primary key default 1 check (id = 1),
  min_version        integer not null default 151 check (min_version between 1 and 999999),
  invite_phone_days  integer not null default 60 check (invite_phone_days between 1 and 3650),
  updated_at         timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- One account's own minimum (testing; or to make one account update first).
create table if not exists public.app_min_overrides (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  min_version  integer not null check (min_version between 1 and 999999),
  note         text,
  created_at   timestamptz not null default now()
);

-- Nobody signed in reads or writes either table directly: the phone asks
-- my_min_version(). RLS on with no policies, every grant taken away.
alter table public.app_settings enable row level security;
alter table public.app_min_overrides enable row level security;
revoke all on public.app_settings, public.app_min_overrides from public, anon, authenticated;

drop trigger if exists touch_updated_at on public.app_settings;
create trigger touch_updated_at before update on public.app_settings
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------- an account's minimum
-- The higher of the setting and the account's own; 0 if the row is missing
-- (no minimum — the phone carries on).
create or replace function public.app_min_version_for(u uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(
    coalesce((select s.min_version from public.app_settings s where s.id = 1), 0),
    coalesce((select o.min_version from public.app_min_overrides o where o.user_id = u), 0))
$$;

-- What the phone reads. Signed in only.
create or replace function public.my_min_version()
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'patgo_min_version: sign in first' using errcode = '42501';
  end if;
  return public.app_min_version_for(auth.uid());
end;
$$;

-- ------------------------------------------------- the invite check (5A)
-- How many phones in business o are too old for its members' minimum:
--   • a phone that has reported (V133+) in the last invite_phone_days with an
--     older version, and
--   • a sign-in used in that time that has never reported on that sign-in — a
--     phone before V133, or one signed in a moment ago that hasn't synced yet.
-- Invites (V152) are refused while this is above 0.
create or replace function public.org_phones_behind(o uuid)
returns integer language sql stable security definer set search_path = '' as $$
  with s as (
    select now() - make_interval(days => coalesce((select x.invite_phone_days from public.app_settings x where x.id = 1), 60)) as win
  ), m as (
    select mm.user_id, public.app_min_version_for(mm.user_id) as need
    from public.memberships mm where mm.org_id = o
  )
  select (
    (select count(*) from public.phones p join m on m.user_id = p.user_id, s
     where p.seen_at > s.win and coalesce(p.version_num, 0) < m.need)
  + (select count(*) from auth.sessions ses join m on m.user_id = ses.user_id, s
     where greatest(ses.created_at, ses.updated_at, ses.refreshed_at at time zone 'UTC') > s.win
       and not exists (select 1 from public.phones p
                       where p.user_id = ses.user_id and p.auth_session = ses.id))
  )::integer
$$;

revoke all on function public.app_min_version_for(uuid) from public, anon, authenticated;
revoke all on function public.org_phones_behind(uuid) from public, anon, authenticated;
revoke all on function public.my_min_version() from public, anon;
grant execute on function public.my_min_version() to authenticated;


-- ================================================================ V154
-- Ids and pictures PATGo never makes are refused (audit finding 3, 4A).
-- Existing projects: supabase/v154-safe-ids.sql (plus self-checks V1–V4).
-- Kept in step with it byte for byte by harness group 93f.

-- ------------------------------------------------- the patterns
create or replace function public.patgo_safe_id(t text) returns boolean
language sql immutable as $$
  select t is not null and t ~ '^[A-Za-z0-9_-]{1,80}$'
     and t not in ('__proto__', 'constructor', 'prototype')
$$;

-- An item's id inside a job's doc: missing, null, '' , a safe string, or a whole number.
create or replace function public.patgo_safe_item_id(v jsonb) returns boolean
language sql immutable as $$
  select v is null
      or jsonb_typeof(v) = 'null'
      or (jsonb_typeof(v) = 'string' and (v #>> '{}' = '' or public.patgo_safe_id(v #>> '{}')))
      or (jsonb_typeof(v) = 'number' and (v #>> '{}') ~ '^[0-9]{1,15}$')
$$;

create or replace function public.patgo_job_ok(job_id text, doc jsonb) returns boolean
language sql immutable as $$
  select public.patgo_safe_id(job_id)
     and (jsonb_typeof(doc -> 'items') is distinct from 'array'
          or not exists (
            select 1 from jsonb_array_elements(doc -> 'items') e
            where jsonb_typeof(e) = 'object' and not public.patgo_safe_item_id(e -> 'id')))
$$;

-- A logo / signature: missing, null, '', or a PNG / JPEG picture as PATGo saves it.
create or replace function public.patgo_safe_picture(v jsonb) returns boolean
language sql immutable as $$
  select v is null
      or jsonb_typeof(v) = 'null'
      or (jsonb_typeof(v) = 'string' and (v #>> '{}' = ''
          or (v #>> '{}') ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]*={0,2}$'))
$$;

create or replace function public.patgo_record_ok(kind text, doc jsonb) returns boolean
language sql immutable as $$
  select case
    when kind = 'settings' then public.patgo_safe_picture(doc -> 'logo') and public.patgo_safe_picture(doc -> 'signature')
    when kind = 'template' then public.patgo_safe_picture(doc -> 'settings' -> 'logo') and public.patgo_safe_picture(doc -> 'settings' -> 'signature')
    else true end
$$;

-- ------------------------------------------------- the rules (only on a clean cloud)
do $v154$
begin
  if not exists (select 1 from pg_constraint where conname = 'sessions_safe_ids' and conrelid = 'public.sessions'::regclass)
     and not exists (select 1 from public.sessions where not public.patgo_job_ok(id, doc)) then
    alter table public.sessions add constraint sessions_safe_ids check (public.patgo_job_ok(id, doc));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'records_safe_pictures' and conrelid = 'public.records'::regclass)
     and not exists (select 1 from public.records where not public.patgo_record_ok(kind, doc)) then
    alter table public.records add constraint records_safe_pictures check (public.patgo_record_ok(kind, doc));
  end if;
end
$v154$;


-- ================================================================ V155
-- Invites, roles and the people in a business (Teams v1 — Peter, 11 Nov:
-- 1A 2A 3A 4A 5A 6A 8A; names typed at invite; "a paid seat anywhere means
-- you're never locked"). Existing projects: supabase/v155-invites.sql (plus
-- self-checks V1–V5). Kept in step with it byte for byte by harness group 94f.
--
-- Memberships still have no write route from the app: every change below is an
-- rpc that checks who is asking. The invites table has no policies at all — the
-- rpcs are the only way in or out.

-- ------------------------------------------------- a name for each person (names: typed at invite)
alter table public.memberships add column if not exists name text not null default '';
do $$ begin
  alter table public.memberships add constraint memberships_name_len check (char_length(name) <= 60);
exception when duplicate_object then null; end $$;

-- ------------------------------------------------- the invites (1A, 5A)
-- One row per invite, addressed to an email address. It waits 14 days (5A);
-- one waiting invite per address per business. 'expired' is written only when
-- the same address is invited again (until then a waiting row past its date
-- simply reads as expired).
create table if not exists public.invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organisations(id) on delete cascade,
  email       text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254
                                   and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  name        text not null check (char_length(name) between 1 and 60),
  role        text not null check (role in ('team_leader','engineer','office')),
  invited_by  uuid references auth.users(id) on delete set null,
  status      text not null default 'waiting'
                check (status in ('waiting','joined','declined','cancelled','expired')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  decided_at  timestamptz
);
create unique index if not exists invites_one_waiting on public.invites (org_id, email) where status = 'waiting';
create index if not exists invites_email on public.invites (email) where status = 'waiting';
alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;

-- ------------------------------------------------- helpers (not callable from a phone)
-- The signed-in person's email, only once the address is confirmed: an invite
-- is accepted by proving you own the address it was sent to.
create or replace function public._my_confirmed_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(btrim(u.email)) from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

-- 3A: the joiner's own phones — the same test as org_phones_behind, for one person.
create or replace function public._user_phones_behind(u uuid)
returns integer language sql stable security definer set search_path = '' as $$
  with s as (
    select now() - make_interval(days => coalesce((select x.invite_phone_days from public.app_settings x where x.id = 1), 60)) as win,
           public.app_min_version_for(u) as need
  )
  select (
    (select count(*) from public.phones p, s
     where p.user_id = u and p.seen_at > s.win and coalesce(p.version_num, 0) < s.need)
  + (select count(*) from auth.sessions ses, s
     where ses.user_id = u
       and greatest(ses.created_at, ses.updated_at, ses.refreshed_at at time zone 'UTC') > s.win
       and not exists (select 1 from public.phones p
                       where p.user_id = ses.user_id and p.auth_session = ses.id))
  )::integer
$$;

-- 2A: which roles a person may offer. Owner: any but Owner. Team leader and
-- Office: Engineer only. Engineer: none.
create or replace function public._may_offer(o uuid, r text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case public.my_role(o)
    when 'owner' then r in ('team_leader','engineer','office')
    when 'team_leader' then r = 'engineer'
    when 'office' then r = 'engineer'
    else false end
$$;

revoke all on function public._my_confirmed_email() from public, anon, authenticated;
revoke all on function public._user_phones_behind(uuid) from public, anon, authenticated;
revoke all on function public._may_offer(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------- sending, cancelling (1A, 2A, 3A, 5A)
-- Errors the phone puts into words: patgo_not_allowed, patgo_invite_email,
-- patgo_invite_name, patgo_invite_member, patgo_invite_waiting,
-- patgo_invite_many (50 waiting), patgo_phones_behind, patgo_invite_gone.
create or replace function public.invite_member(o uuid, e text, n text, r text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare em text := lower(btrim(coalesce(e, ''))); nm text := btrim(coalesce(n, '')); i uuid;
begin
  if auth.uid() is null or not public._may_offer(o, r) then raise exception 'patgo_not_allowed'; end if;
  if char_length(em) not between 3 and 254 or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'patgo_invite_email';
  end if;
  if char_length(nm) not between 1 and 60 then raise exception 'patgo_invite_name'; end if;
  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
             where m.org_id = o and lower(btrim(u.email)) = em) then
    raise exception 'patgo_invite_member';
  end if;
  -- 3A: every phone in the business on a version that may sync.
  if public.org_phones_behind(o) > 0 then raise exception 'patgo_phones_behind'; end if;
  update public.invites set status = 'expired', decided_at = now()
  where org_id = o and email = em and status = 'waiting' and expires_at <= now();
  if exists (select 1 from public.invites where org_id = o and email = em and status = 'waiting') then
    raise exception 'patgo_invite_waiting';
  end if;
  if (select count(*) from public.invites where org_id = o and status = 'waiting' and expires_at > now()) >= 50 then
    raise exception 'patgo_invite_many';
  end if;
  insert into public.invites (org_id, email, name, role, invited_by)
  values (o, em, nm, r, auth.uid()) returning id into i;
  return i;
end;
$$;

-- 2A: whoever could have sent it may cancel it (an Engineer invite: Owner,
-- Team leader, Office; any other: the Owner).
create or replace function public.cancel_invite(i uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v public.invites;
begin
  select * into v from public.invites where id = i for update;
  if not found or auth.uid() is null or not public._may_offer(v.org_id, v.role) then raise exception 'patgo_not_allowed'; end if;
  if v.status <> 'waiting' then return v.status; end if;
  update public.invites set status = 'cancelled', decided_at = now() where id = i;
  return 'cancelled';
end;
$$;

-- ------------------------------------------------- answering (1A, 3A, 4A)
-- Waiting invites to my confirmed address, with the business's name and the
-- inviter's name in it.
create or replace function public.my_invites()
returns table (id uuid, business_id uuid, business_name text, role text, invited_by_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.org_id, o.name, v.role,
         coalesce((select m.name from public.memberships m where m.org_id = v.org_id and m.user_id = v.invited_by), ''),
         v.expires_at
  from public.invites v
  join public.organisations o on o.id = v.org_id
  where v.email = public._my_confirmed_email() and v.status = 'waiting' and v.expires_at > now()
    and not exists (select 1 from public.memberships m where m.org_id = v.org_id and m.user_id = auth.uid())
  order by v.created_at, v.id
$$;

-- Join. make_main: the business becomes the one new jobs go to (the joiner's
-- choice at Join). The joiner's own jobs stay in their own business (2 Nov).
-- Errors: patgo_not_allowed, patgo_invite_gone, patgo_your_phones_behind.
create or replace function public.accept_invite(i uuid, make_main boolean default false)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v public.invites; me uuid := auth.uid(); em text := public._my_confirmed_email();
begin
  select * into v from public.invites where id = i for update;
  if not found or me is null or em is null or v.email <> em then raise exception 'patgo_not_allowed'; end if;
  if v.status <> 'waiting' or v.expires_at <= now() then raise exception 'patgo_invite_gone'; end if;
  if exists (select 1 from public.memberships m where m.org_id = v.org_id and m.user_id = me) then
    update public.invites set status = 'joined', decided_at = now() where id = i;
    return 'joined';
  end if;
  -- 3A: a Team leader or Office joiner reads the team — so every phone of
  -- theirs must be one that may sync, whatever the role.
  if public._user_phones_behind(me) > 0 then raise exception 'patgo_your_phones_behind'; end if;
  insert into public.memberships (org_id, user_id, role, is_default, name)
  values (v.org_id, me, v.role, false, v.name);
  if coalesce(make_main, false) then
    update public.memberships set is_default = false where user_id = me and is_default;
    update public.memberships set is_default = true where user_id = me and org_id = v.org_id;
  end if;
  update public.invites set status = 'joined', decided_at = now() where id = i;
  return 'joined';
end;
$$;

create or replace function public.decline_invite(i uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v public.invites; em text := public._my_confirmed_email();
begin
  select * into v from public.invites where id = i for update;
  if not found or em is null or v.email <> em then raise exception 'patgo_not_allowed'; end if;
  if v.status <> 'waiting' then return v.status; end if;
  update public.invites set status = 'declined', decided_at = now() where id = i;
  return 'declined';
end;
$$;

-- ------------------------------------------------- the people in a business (6A)
-- Everyone in a business sees each person's name and role; only Owner, Team
-- leader and Office see their email addresses.
create or replace function public.business_people()
returns table (business_id uuid, user_id uuid, name text, role text, is_you boolean, email text)
language sql stable security definer set search_path = '' as $$
  select m.org_id, m.user_id, m.name, m.role, m.user_id = auth.uid(),
         case when public.can_read_org(m.org_id) then u.email end
  from public.memberships m
  join auth.users u on u.id = m.user_id
  where m.org_id in (select x.org_id from public.memberships x where x.user_id = auth.uid())
  order by m.org_id, (m.role = 'owner') desc, m.created_at, m.user_id
$$;

-- The invites of every business I may read (Owner, Team leader, Office):
-- waiting ones, and those answered in the last 30 days.
create or replace function public.business_invites()
returns table (id uuid, business_id uuid, email text, name text, role text, status text,
               created_at timestamptz, expires_at timestamptz, decided_at timestamptz, can_cancel boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.org_id, v.email, v.name, v.role,
         case when v.status = 'waiting' and v.expires_at <= now() then 'expired' else v.status end,
         v.created_at, v.expires_at, v.decided_at,
         v.status = 'waiting' and v.expires_at > now() and public._may_offer(v.org_id, v.role)
  from public.invites v
  where public.can_read_org(v.org_id)
    and (v.status = 'waiting' or coalesce(v.decided_at, v.expires_at) > now() - interval '30 days')
  order by v.org_id, v.created_at desc, v.id
$$;

-- ------------------------------------------------- changing things (2A, names, 4A)
-- 2A: only the Owner changes a role, never their own, never to Owner.
create or replace function public.set_member_role(o uuid, u uuid, r text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare cur text;
begin
  if auth.uid() is null or public.my_role(o) is distinct from 'owner' or u = auth.uid()
     or r not in ('team_leader','engineer','office') then
    raise exception 'patgo_not_allowed';
  end if;
  select m.role into cur from public.memberships m where m.org_id = o and m.user_id = u for update;
  if cur is null or cur = 'owner' then raise exception 'patgo_not_allowed'; end if;
  update public.memberships set role = r where org_id = o and user_id = u;
  return r;
end;
$$;

-- Your own name in a business, 1–60 characters.
create or replace function public.set_my_member_name(o uuid, n text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare nm text := btrim(coalesce(n, ''));
begin
  if char_length(nm) not between 1 and 60 then raise exception 'patgo_invite_name'; end if;
  update public.memberships set name = nm where org_id = o and user_id = auth.uid();
  if not found then raise exception 'patgo_not_allowed'; end if;
  return nm;
end;
$$;

-- 4A / Make main: which of your businesses new jobs go to.
create or replace function public.set_main_business(o uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.my_role(o) is null then raise exception 'patgo_not_allowed'; end if;
  update public.memberships set is_default = false where user_id = auth.uid() and is_default and org_id <> o;
  update public.memberships set is_default = true where user_id = auth.uid() and org_id = o and not is_default;
  return true;
end;
$$;

-- ------------------------------------------------- a paid seat anywhere (Peter, 11 Nov)
-- The plan a person's phone goes by is the BEST of every business they belong
-- to (paid or free first; then the latest trial end or lapse), not only their
-- main business's. Each business's own uploads are still decided by its own
-- plan (can_upload). The per-business lock is its own later release.
create or replace function public.plan_cover(u uuid)
returns table (plan text, trial_ends_at timestamptz, lapsed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.plan, o.trial_ends_at, o.lapsed_at
  from public.memberships m join public.organisations o on o.id = m.org_id
  where m.user_id = u
  order by (o.plan in ('active','comped')) desc,
           case o.plan when 'trial' then coalesce(o.trial_ends_at, 'infinity'::timestamptz)
                       when 'lapsed' then coalesce(o.lapsed_at, '-infinity'::timestamptz)
                       else '-infinity'::timestamptz end desc,
           m.is_default desc, o.id
  limit 1
$$;

-- Writes the cover onto the person's profile (the copy every phone reads).
-- ⚠ patgo.plan_copy tells profile_plan_up this is a COPY: without it the cover
-- would be pushed up into the person's own business — a team's paid plan would
-- make an employee's own business paid.
create or replace function public.plan_cover_refresh(u uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.plan_cover(u);
  if not found then return; end if;
  perform set_config('patgo.plan_copy', 'on', true);
  update public.profiles p
  set plan = c.plan, trial_ends_at = c.trial_ends_at, lapsed_at = c.lapsed_at
  where p.id = u
    and (p.plan is distinct from c.plan or p.trial_ends_at is distinct from c.trial_ends_at
         or p.lapsed_at is distinct from c.lapsed_at);
  perform set_config('patgo.plan_copy', '', true);
end;
$$;
revoke all on function public.plan_cover(uuid) from public, anon, authenticated;
revoke all on function public.plan_cover_refresh(uuid) from public, anon, authenticated;

-- A business's plan changes → every member's cover (not only those whose main it is).
create or replace function public.org_plan_to_members()
returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  for u in select m.user_id from public.memberships m where m.org_id = new.id loop
    perform public.plan_cover_refresh(u);
  end loop;
  return null;
end;
$$;

-- Joining, leaving, or changing which is main → that person's cover.
create or replace function public.member_plan_copy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.plan_cover_refresh(old.user_id);
  else
    perform public.plan_cover_refresh(new.user_id);
    if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
      perform public.plan_cover_refresh(old.user_id);
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists member_plan_copy on public.memberships;
create trigger member_plan_copy
  after insert or delete or update of is_default, org_id, user_id on public.memberships
  for each row execute function public.member_plan_copy();

-- A plan set by hand on a profile (the old way) still goes up to the person's
-- main business — but never a copy written by plan_cover_refresh.
create or replace function public.profile_plan_up()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('patgo.plan_copy', true), '') = 'on' then return null; end if;
  if new.plan is distinct from old.plan or new.trial_ends_at is distinct from old.trial_ends_at then
    update public.organisations o
    set plan = new.plan, trial_ends_at = new.trial_ends_at
    where o.id = public.default_org(new.id)
      and (o.plan is distinct from new.plan or o.trial_ends_at is distinct from new.trial_ends_at);
  end if;
  return null;
end;
$$;

-- my_billing: the main business's plan for the Subscription page, as before,
-- plus the cover the phone's lock goes by.
create or replace function public.my_billing()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'lapsed_at', o.lapsed_at,
    'status', o.billing_status,
    'interval', o.billing_interval,
    'period_end', o.period_end,
    'cancel_at_period_end', o.cancel_at_period_end,
    'has_customer', o.stripe_customer is not null,
    'has_subscription', o.stripe_subscription is not null,
    'role', m.role,
    'can_manage', m.role = 'owner',
    'cover', (select to_jsonb(c) from public.plan_cover(auth.uid()) c))
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid() and m.is_default
  limit 1
$$;

-- Fill every cover once (a re-run finds nothing to do).
do $$
declare u uuid;
begin
  for u in select distinct m.user_id from public.memberships m loop
    perform public.plan_cover_refresh(u);
  end loop;
end $$;

-- ------------------------------------------------- who may call what
revoke all on function public.invite_member(uuid, text, text, text) from public, anon;
revoke all on function public.cancel_invite(uuid) from public, anon;
revoke all on function public.my_invites() from public, anon;
revoke all on function public.accept_invite(uuid, boolean) from public, anon;
revoke all on function public.decline_invite(uuid) from public, anon;
revoke all on function public.business_people() from public, anon;
revoke all on function public.business_invites() from public, anon;
revoke all on function public.set_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.set_my_member_name(uuid, text) from public, anon;
revoke all on function public.set_main_business(uuid) from public, anon;
revoke all on function public.my_billing() from public, anon;
grant execute on function public.invite_member(uuid, text, text, text) to authenticated;
grant execute on function public.cancel_invite(uuid) to authenticated;
grant execute on function public.my_invites() to authenticated;
grant execute on function public.accept_invite(uuid, boolean) to authenticated;
grant execute on function public.decline_invite(uuid) to authenticated;
grant execute on function public.business_people() to authenticated;
grant execute on function public.business_invites() to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.set_my_member_name(uuid, text) to authenticated;
grant execute on function public.set_main_business(uuid) to authenticated;
grant execute on function public.my_billing() to authenticated;



-- ================================================================ V156
-- Devices that hold up invites (Teams v1 — Peter, 11 Nov: 1A 2A 3A, the
-- defaults). Existing projects: supabase/v156-devices.sql (plus self-checks
-- V1–V4). Kept in step with it byte for byte by harness group 95f.
--
-- One list decides everything: _signed_in_devices(u) — every sign-in of u still
-- in auth.sessions (and not past its not_after), with the phone report that
-- arrived on it if any. "behind" is the V151/V155 test on that list: used in the
-- last invite_phone_days, and either never reported on that sign-in or reported
-- a version below u's minimum. org_phones_behind, _user_phones_behind and the
-- device lists all read it, so they can never disagree.

-- ------------------------------------------------- what kind of device (2A, 3A)
-- From the sign-in's browser line only — never anything the phone sent.
create or replace function public._device_kind(ua text)
returns text language sql immutable set search_path = '' as $$
  select case
    when ua ~* 'iphone' then 'iPhone'
    when ua ~* 'ipad' then 'iPad'
    when ua ~* 'android' then 'Android phone'
    when ua ~* 'macintosh|mac os x' then 'Mac'
    when ua ~* 'windows' then 'Windows computer'
    when ua ~* 'linux|cros' then 'Computer'
    else 'Device' end
$$;

-- ------------------------------------------------- the one list (1A)
create or replace function public._signed_in_devices(u uuid)
returns table (session_id uuid, kind text, app_version text, version_num integer,
               last_used timestamptz, reported boolean, behind boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select now() - make_interval(days => coalesce((select x.invite_phone_days from public.app_settings x where x.id = 1), 60)) as win,
           public.app_min_version_for(u) as need
  ), d as (
    select ses.id as session_id,
           public._device_kind(ses.user_agent) as kind,
           p.app_version, p.version_num,
           greatest(ses.created_at, ses.updated_at, ses.refreshed_at at time zone 'UTC', p.seen_at) as last_used,
           (p.phone_id is not null) as reported
    from auth.sessions ses
    left join lateral (
      select ph.phone_id, ph.app_version, ph.version_num, ph.seen_at from public.phones ph
      where ph.user_id = ses.user_id and ph.auth_session = ses.id
      order by ph.seen_at desc limit 1
    ) p on true
    where ses.user_id = u
      and (ses.not_after is null or ses.not_after > now())
  )
  select d.session_id, d.kind, d.app_version, d.version_num, d.last_used, d.reported,
         (d.last_used > s.win and (not d.reported or coalesce(d.version_num, 0) < s.need)) as behind
  from d, s
$$;

-- ------------------------------------------------- the checks invites make (1A)
-- Same names and answers as V151 / V155, now counting signed-in devices only.
create or replace function public.org_phones_behind(o uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from public.memberships mm, lateral public._signed_in_devices(mm.user_id) d
  where mm.org_id = o and d.behind
$$;

create or replace function public._user_phones_behind(u uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public._signed_in_devices(u) d where d.behind
$$;

revoke all on function public._device_kind(text) from public, anon, authenticated;
revoke all on function public._signed_in_devices(uuid) from public, anon, authenticated;
revoke all on function public.org_phones_behind(uuid) from public, anon, authenticated;
revoke all on function public._user_phones_behind(uuid) from public, anon, authenticated;

-- ------------------------------------------------- the sign-in this request came on
create or replace function public._my_session()
returns uuid language sql stable set search_path = '' as $$
  select case when s ~ '^[0-9a-fA-F-]{36}$' then s::uuid end
  from (select nullif(coalesce(current_setting('request.jwt.claims', true), ''), '')::jsonb ->> 'session_id' as s) x
$$;
revoke all on function public._my_session() from public, anon, authenticated;

-- ------------------------------------------------- Your devices (3A)
-- Every device signed in to my account. this_device = the one asking.
create or replace function public.my_devices()
returns table (session_id uuid, kind text, app_version text, last_used timestamptz,
               reported boolean, behind boolean, this_device boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'patgo_not_allowed' using errcode = '42501'; end if;
  return query
    select d.session_id, d.kind, d.app_version, d.last_used, d.reported, d.behind,
           (d.session_id = public._my_session()) as this_device
    from public._signed_in_devices(me) d
    order by (d.session_id = public._my_session()) desc nulls last, d.last_used desc;
end $$;

-- 2A: the devices holding up an invite to business o — for the people who invite
-- (Owner / Team leader / Office). A teammate's sign-in is never handed out.
create or replace function public.business_devices_behind(o uuid)
returns table (user_id uuid, name text, is_you boolean, session_id uuid, kind text,
               app_version text, last_used timestamptz, reported boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.can_read_org(o) then
    raise exception 'patgo_not_allowed' using errcode = '42501';
  end if;
  return query
    select mm.user_id,
           coalesce(nullif(btrim(mm.name), ''), lower(btrim(u.email)), '') as name,
           (mm.user_id = me) as is_you,
           case when mm.user_id = me then d.session_id end as session_id,
           d.kind, d.app_version, d.last_used, d.reported
    from public.memberships mm
    join auth.users u on u.id = mm.user_id,
    lateral public._signed_in_devices(mm.user_id) d
    where mm.org_id = o and d.behind
    order by (mm.user_id = me) desc, d.last_used desc;
end $$;

-- Sign it out (2A, 3A): ends one of MY sign-ins — never someone else's, never the
-- one asking. The device keeps its data; it can't refresh the sign-in, so it is
-- signed out within the hour at most. False = already gone.
create or replace function public.sign_out_device(s uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'patgo_not_allowed' using errcode = '42501'; end if;
  if s is null then return false; end if;
  if s = public._my_session() then raise exception 'patgo_this_device'; end if;
  delete from auth.sessions x where x.id = s and x.user_id = me;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.my_devices() from public, anon;
revoke all on function public.business_devices_behind(uuid) from public, anon;
revoke all on function public.sign_out_device(uuid) from public, anon;
grant execute on function public.my_devices() to authenticated;
grant execute on function public.business_devices_behind(uuid) to authenticated;
grant execute on function public.sign_out_device(uuid) to authenticated;


-- ================================================================ V157
-- The Approve / Refuse screen (Teams v1 — Peter, 11 Nov: R67, 1A 2A 3A 4A 5A).
-- Existing projects: supabase/v157-approvals.sql (plus self-checks W1–W3).
-- Kept in step with it byte for byte by harness group 96f.

-- The requests waiting for me (1A 2A). Mine never: the asker can't decide their
-- own (V150 refuses it too), and a job's owner is always its asker.
create or replace function public.business_waiting_moves()
returns table (id uuid, business_id uuid, from_name text, to_org uuid, to_name text,
               asker text, job text, items integer, job_date text, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.from_org, f.name, m.to_org, t.name,
         coalesce(nullif(btrim(am.name), ''), ''),
         left(coalesce(nullif(btrim(s.doc ->> 'site'), ''), nullif(btrim(s.doc ->> 'name'), ''), ''), 120),
         case when jsonb_typeof(s.doc -> 'items') = 'array' then jsonb_array_length(s.doc -> 'items') else 0 end,
         left(coalesce(s.doc ->> 'date', ''), 10),
         m.requested_at
  from public.job_moves m
  join public.organisations f on f.id = m.from_org
  join public.organisations t on t.id = m.to_org
  left join public.memberships am on am.org_id = m.from_org and am.user_id = m.requested_by
  left join public.sessions s on s.user_id = m.user_id and s.id = m.session_id
  where m.status = 'waiting'
    and m.requested_by is distinct from auth.uid()
    and m.user_id is distinct from auth.uid()
    and coalesce(public.member_role(m.from_org, auth.uid()) in ('owner','team_leader','office'), false)
  order by m.from_org, m.requested_at, m.id
$$;

-- V150's view, plus who decided (4A): their name in the business the job was
-- leaving, '' for a move the asker made themselves (out of a business they own),
-- a cancel, or someone since gone from it. The return shape grows, so it is
-- dropped and made again (the grants with it).
drop function if exists public.my_job_moves();
create function public.my_job_moves()
returns table (id uuid, session_id text, from_org uuid, from_name text, to_org uuid, to_name text,
               status text, requested_at timestamptz, decided_at timestamptz, decided_name text)
language sql stable security definer set search_path = '' as $$
  select distinct on (m.session_id)
         m.id, m.session_id, m.from_org, f.name, m.to_org, t.name, m.status, m.requested_at, m.decided_at,
         case when m.status in ('moved','refused') and m.decided_by is distinct from m.requested_by
              then coalesce(nullif(btrim(dm.name), ''), '') else '' end
  from public.job_moves m
  join public.organisations f on f.id = m.from_org
  join public.organisations t on t.id = m.to_org
  left join public.memberships dm on dm.org_id = m.from_org and dm.user_id = m.decided_by
  where m.user_id = auth.uid()
  order by m.session_id, m.requested_at desc, m.id
$$;

-- Approve / refuse, as the signed-in person — V150's, plus: a request that's no
-- longer waiting, asked by someone who may decide it, says how it ended in the
-- error's detail ('status|name|you'), so the phone can say "Already refused by
-- Sarah". Two approvers at the same moment: the second waits on V150's row lock
-- and gets V150's plain 'patgo_move_stale' (no detail) — the phone says
-- "already decided" without a name.
create or replace function public.decide_job_move(move uuid, approve boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m record;
  who text;
begin
  if me is null then
    raise exception 'patgo_move_role: sign in first' using errcode = '42501';
  end if;
  select x.status, x.from_org, x.decided_by into m from public.job_moves x where x.id = move;
  if found and m.status <> 'waiting'
     and coalesce(public.member_role(m.from_org, me) in ('owner','team_leader','office'), false) then
    select coalesce(nullif(btrim(d.name), ''), '') into who
    from public.memberships d where d.org_id = m.from_org and d.user_id = m.decided_by;
    raise exception 'patgo_move_stale: that request is no longer waiting' using errcode = 'P0002',
      detail = m.status || '|' || coalesce(who, '') || '|' || case when m.decided_by = me then 'you' else '' end;
  end if;
  return public._job_move_decide(move, approve, me);
end;
$$;

revoke all on function public.business_waiting_moves() from public, anon;
revoke all on function public.my_job_moves() from public, anon;
revoke all on function public.decide_job_move(uuid, boolean) from public, anon;
grant execute on function public.business_waiting_moves() to authenticated;
grant execute on function public.my_job_moves() to authenticated;
grant execute on function public.decide_job_move(uuid, boolean) to authenticated;

-- ================================================================ V159
-- Office never holds a job (the second audit, finding 2 — Peter, 12 Nov: R68 3A,
-- R69, V159 round 1A–4A). Existing projects: supabase/v159-office.sql (plus
-- self-checks O1–O4). Kept in step with it byte for byte by harness group 98e.

-- Uploads (1A). V150's org_stamp, plus: a job or photo row ARRIVING (insert)
-- with a business where its holder is Office is filed as if it named none —
-- the holder's main business; a photo then follows its job. The update path is
-- V150's unchanged, so a job already in that business stays and carries on (3A),
-- and an upsert of it (insert-then-update) is put back by the update path. Only
-- jobs and photos: the account's own records don't belong to a business's work.
create or replace function public.org_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare mv text; ok boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.org_id is not null and not exists (
      select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
    ) then
      new.org_id := null;
    end if;
    -- V159: Office never holds a job.
    if new.org_id is not null and tg_table_name in ('sessions', 'photos')
       and public.member_role(new.org_id, new.user_id) = 'office' then
      new.org_id := null;
    end if;
    -- (Only reached for photos: NEW.session_id exists on that table alone.)
    if new.org_id is null and tg_table_name = 'photos' then
      select s.org_id into new.org_id from public.sessions s
      where s.user_id = new.user_id and s.id = new.session_id;
      if new.org_id is not null and not exists (
        select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
      ) then
        new.org_id := null;
      end if;
    end if;
    if new.org_id is null then
      new.org_id := public.default_org(new.user_id);
      if new.org_id is null then
        raise exception 'PATGo: account % has no business', new.user_id;
      end if;
    end if;
  elsif old.org_id is not null and new.org_id is distinct from old.org_id then
    mv := coalesce(current_setting('patgo.job_move', true), '');
    if mv <> '' and new.org_id is not null and tg_table_name in ('sessions', 'photos') then
      if tg_table_name = 'sessions' then
        ok := mv = new.user_id::text || '/' || new.id || '/' || new.org_id::text;
      else
        -- (Only reached for photos, as above.)
        ok := mv = new.user_id::text || '/' || new.session_id || '/' || new.org_id::text;
      end if;
      ok := ok and exists (select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id);
    end if;
    if not ok then
      new.org_id := old.org_id;
    end if;
  end if;
  return new;
end;
$$;

-- V150's move_job, plus: never INTO a business where you're Office. (Moving a
-- job you hold out of one is V150's: it asks someone else there to approve.)
create or replace function public.move_job(job text, target uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  r_from text; r_to text;
begin
  if me is null then
    raise exception 'patgo_move_role: sign in first' using errcode = '42501';
  end if;
  select x.org_id, x.doc, x.deleted into s from public.sessions x
  where x.user_id = me and x.id = job for update;
  if not found or s.deleted then
    raise exception 'patgo_move_gone: that job is not in the cloud' using errcode = 'P0002';
  end if;
  if target is null or s.org_id = target then
    raise exception 'patgo_move_same: the job is already there' using errcode = '22023';
  end if;
  r_from := public.member_role(s.org_id, me);
  r_to := public.member_role(target, me);
  if r_from is null or r_to is null then
    raise exception 'patgo_move_both: you need to belong to both businesses' using errcode = '42501';
  end if;
  if r_to = 'office' then
    raise exception 'patgo_move_office: as Office you don''t hold jobs there' using errcode = '42501';
  end if;
  if coalesce(s.doc ->> 'locked', '') = 'true' or coalesce(s.doc ->> 'certNo', '') <> '' then
    raise exception 'patgo_move_locked: a locked or certified job stays where it is' using errcode = '22023';
  end if;
  if exists (select 1 from public.job_moves m where m.user_id = me and m.session_id = job and m.status = 'waiting') then
    raise exception 'patgo_move_waiting: this job already has a move waiting' using errcode = '22023';
  end if;
  if r_from = 'owner' then
    perform public._job_move_apply(me, job, s.org_id, target);
    insert into public.job_moves (user_id, session_id, from_org, to_org, requested_by, status, decided_by, decided_at)
    values (me, job, s.org_id, target, me, 'moved', me, clock_timestamp());
    return 'moved';
  end if;
  insert into public.job_moves (user_id, session_id, from_org, to_org, requested_by, status)
  values (me, job, s.org_id, target, me, 'waiting');
  return 'waiting';
end;
$$;

-- V150's decision, plus: an approval drops a request whose asker is now Office
-- in the business it was going to (they were changed while it waited).
create or replace function public._job_move_decide(move uuid, approve boolean, decider uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare m record; s record;
begin
  select * into m from public.job_moves x where x.id = move for update;
  if not found or m.status <> 'waiting' then
    raise exception 'patgo_move_stale: that request is no longer waiting' using errcode = 'P0002';
  end if;
  if decider is null or decider = m.requested_by then
    raise exception 'patgo_move_self: someone else has to approve this' using errcode = '42501';
  end if;
  if coalesce(public.member_role(m.from_org, decider) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_move_role: only the Owner, a Team leader or the Office can decide this' using errcode = '42501';
  end if;
  if not approve then
    update public.job_moves set status = 'refused', decided_by = decider, decided_at = clock_timestamp() where id = move;
    return 'refused';
  end if;
  select x.org_id, x.doc, x.deleted into s from public.sessions x
  where x.user_id = m.user_id and x.id = m.session_id for update;
  if not found or s.deleted or s.org_id is distinct from m.from_org
     or coalesce(s.doc ->> 'locked', '') = 'true' or coalesce(s.doc ->> 'certNo', '') <> ''
     or public.member_role(m.to_org, m.user_id) is null
     or public.member_role(m.to_org, m.user_id) = 'office' then
    update public.job_moves set status = 'dropped', decided_by = decider, decided_at = clock_timestamp() where id = move;
    return 'dropped';
  end if;
  perform public._job_move_apply(m.user_id, m.session_id, m.from_org, m.to_org);
  update public.job_moves set status = 'moved', decided_by = decider, decided_at = clock_timestamp() where id = move;
  return 'moved';
end;
$$;

-- A person's main business is never one where they're Office: if it is, their
-- own business (the one they own) becomes main — else the oldest one they're
-- not Office in. Everyone owns their own business from sign-up, so there is
-- always one; if somehow not, nothing changes (their main stays as it was).
-- Never called by a phone (closed below).
create or replace function public._main_off_office(u uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare cur uuid; tgt uuid;
begin
  select m.org_id into cur from public.memberships m
  where m.user_id = u and m.is_default and m.role = 'office';
  if cur is null then return; end if;
  select m.org_id into tgt from public.memberships m
  where m.user_id = u and m.role <> 'office'
  order by (m.role = 'owner') desc, m.created_at, m.org_id limit 1;
  if tgt is null then return; end if;
  update public.memberships set is_default = false where user_id = u and org_id = cur;
  update public.memberships set is_default = true where user_id = u and org_id = tgt;
end;
$$;

-- V155's Join, plus: "make it main" is ignored for an Office invite.
create or replace function public.accept_invite(i uuid, make_main boolean default false)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v public.invites; me uuid := auth.uid(); em text := public._my_confirmed_email();
begin
  select * into v from public.invites where id = i for update;
  if not found or me is null or em is null or v.email <> em then raise exception 'patgo_not_allowed'; end if;
  if v.status <> 'waiting' or v.expires_at <= now() then raise exception 'patgo_invite_gone'; end if;
  if exists (select 1 from public.memberships m where m.org_id = v.org_id and m.user_id = me) then
    update public.invites set status = 'joined', decided_at = now() where id = i;
    return 'joined';
  end if;
  -- 3A: a Team leader or Office joiner reads the team — so every phone of
  -- theirs must be one that may sync, whatever the role.
  if public._user_phones_behind(me) > 0 then raise exception 'patgo_your_phones_behind'; end if;
  insert into public.memberships (org_id, user_id, role, is_default, name)
  values (v.org_id, me, v.role, false, v.name);
  if coalesce(make_main, false) and v.role <> 'office' then
    update public.memberships set is_default = false where user_id = me and is_default;
    update public.memberships set is_default = true where user_id = me and org_id = v.org_id;
  end if;
  update public.invites set status = 'joined', decided_at = now() where id = i;
  return 'joined';
end;
$$;

-- V155's Change role, plus: someone changed to Office whose main business this
-- was gets their own business back as main (4A's words say so on the phone).
create or replace function public.set_member_role(o uuid, u uuid, r text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare cur text;
begin
  if auth.uid() is null or public.my_role(o) is distinct from 'owner' or u = auth.uid()
     or r not in ('team_leader','engineer','office') then
    raise exception 'patgo_not_allowed';
  end if;
  select m.role into cur from public.memberships m where m.org_id = o and m.user_id = u for update;
  if cur is null or cur = 'owner' then raise exception 'patgo_not_allowed'; end if;
  update public.memberships set role = r where org_id = o and user_id = u;
  if r = 'office' then perform public._main_off_office(u); end if;
  return r;
end;
$$;

-- V155's Make main, plus: never a business where you're Office.
create or replace function public.set_main_business(o uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.my_role(o) is null then raise exception 'patgo_not_allowed'; end if;
  if public.my_role(o) = 'office' then raise exception 'patgo_main_office'; end if;
  update public.memberships set is_default = false where user_id = auth.uid() and is_default and org_id <> o;
  update public.memberships set is_default = true where user_id = auth.uid() and org_id = o and not is_default;
  return true;
end;
$$;

revoke all on function public._main_off_office(uuid) from public, anon, authenticated;

-- The one-off fix-up: anyone whose main business is already one where they're
-- Office (Join with "make it main", Make main, or changed to Office) gets their
-- own back. Safe to run again: nobody is left to fix.
do $fix$
declare u uuid;
begin
  for u in select m.user_id from public.memberships m where m.is_default and m.role = 'office' loop
    perform public._main_off_office(u);
  end loop;
end $fix$;

-- ================================================================ V160
-- Join rechecks the business's phones (the second audit, finding 4 — Peter,
-- 12 Nov: R68, V160 round 1A–4A). Existing projects: supabase/v160-join.sql
-- (plus self-checks J1–J2). Kept in step with it byte for byte by harness group 99e.

-- V159's Join (Office never made main), plus: the business's phones checked
-- again now, after the joiner's own (1A), for every role (4A). An existing
-- member's Join is still just marked joined — they're already in.
create or replace function public.accept_invite(i uuid, make_main boolean default false)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v public.invites; me uuid := auth.uid(); em text := public._my_confirmed_email();
begin
  select * into v from public.invites where id = i for update;
  if not found or me is null or em is null or v.email <> em then raise exception 'patgo_not_allowed'; end if;
  if v.status <> 'waiting' or v.expires_at <= now() then raise exception 'patgo_invite_gone'; end if;
  if exists (select 1 from public.memberships m where m.org_id = v.org_id and m.user_id = me) then
    update public.invites set status = 'joined', decided_at = now() where id = i;
    return 'joined';
  end if;
  -- 3A: a Team leader or Office joiner reads the team — so every phone of
  -- theirs must be one that may sync, whatever the role.
  if public._user_phones_behind(me) > 0 then raise exception 'patgo_your_phones_behind'; end if;
  -- V160: and every phone in the business, again — the invite's own check ran
  -- when it was sent, perhaps days ago. The invite stays waiting.
  if public.org_phones_behind(v.org_id) > 0 then raise exception 'patgo_team_phones_behind'; end if;
  insert into public.memberships (org_id, user_id, role, is_default, name)
  values (v.org_id, me, v.role, false, v.name);
  if coalesce(make_main, false) and v.role <> 'office' then
    update public.memberships set is_default = false where user_id = me and is_default;
    update public.memberships set is_default = true where user_id = me and org_id = v.org_id;
  end if;
  update public.invites set status = 'joined', decided_at = now() where id = i;
  return 'joined';
end;
$$;

revoke all on function public.accept_invite(uuid, boolean) from public, anon;
grant execute on function public.accept_invite(uuid, boolean) to authenticated;

-- ================================================================ V161
-- A signed-out device loses cloud access at once (the second audit, finding 3 —
-- Peter, 12 Nov: R68 4A, V161 round 1A–3A). Existing projects:
-- supabase/v161-signed-out.sql (plus self-checks S1–S3). Kept in step with it
-- byte for byte by harness group 100e.

-- true = this request may go on. No sign-in on the request (the server, the
-- dashboard, the tests: _my_session() is null) passes; otherwise its sign-in
-- must still exist and not be past its own "use until" time (3A).
create or replace function public._request_signed_in()
returns boolean language sql stable security definer set search_path = '' as $$
  select q.s is null
      or exists (select 1 from auth.sessions x
                 where x.id = q.s and (x.not_after is null or x.not_after > now()))
  from (select public._my_session() as s) q
$$;
revoke all on function public._request_signed_in() from public, anon, authenticated;

-- The Data API's check before every request (1A, 2A). An error, never an empty
-- answer; the app reads the code patgo_signed_out.
create or replace function public.patgo_check_request()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._request_signed_in() then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'patgo_signed_out',
        'message', 'patgo_signed_out: this sign-in has been signed out')::text,
      -- V162: PostgREST needs BOTH status and headers here, or it answers 500
      -- PGRST121 and the phone never hears patgo_signed_out (third audit, 2).
      detail = json_build_object('status', 401, 'headers', json_build_object())::text;
  end if;
end;
$$;
revoke all on function public.patgo_check_request() from public;
grant execute on function public.patgo_check_request() to anon, authenticated, service_role;

-- Photo files (2A): the same check, raised — never a quiet "no file".
create or replace function public.patgo_files_signed_in()
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._request_signed_in() then raise exception 'patgo_signed_out'; end if;
  return true;
end;
$$;
revoke all on function public.patgo_files_signed_in() from public, anon;
grant execute on function public.patgo_files_signed_in() to authenticated;

drop policy if exists "photo files need a live sign-in" on storage.objects;
create policy "photo files need a live sign-in" on storage.objects
  as restrictive for all to authenticated
  using ((select public.patgo_files_signed_in()))
  with check ((select public.patgo_files_signed_in()));

-- Switched on last, once the check exists.
alter role authenticator set pgrst.db_pre_request = 'public.patgo_check_request';
notify pgrst, 'reload config';

-- ================================================================ V163
-- Leaving and removing (R5; locked 1A 2A 3B 4C 5B 6A). Existing projects:
-- supabase/v163-leaving.sql (the same, plus self-checks L1–L5). Kept in step by
-- harness group 102. Comes AFTER V159's org_stamp: this definition replaces it.

create table if not exists public.departures (
  org_id         uuid not null references public.organisations(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  kind           text not null check (kind in ('removed', 'left')),
  role           text not null,
  by_user        uuid,
  by_name        text not null default '',
  at             timestamptz not null default now(),
  deliver_until  timestamptz,
  primary key (org_id, user_id)
);
alter table public.departures enable row level security;
revoke all on public.departures from public, anon, authenticated;

-- During u's last delivery to o: gone from o, the window still open.
create or replace function public._delivering_for(o uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select o is not null and u is not null
     and not exists (select 1 from public.memberships m where m.org_id = o and m.user_id = u)
     and exists (select 1 from public.departures d
                 where d.org_id = o and d.user_id = u and d.deliver_until > now())
$$;
create or replace function public._delivering(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public._delivering_for(o, auth.uid())
$$;
-- May I hold rows in o: a member, or delivering to it.
create or replace function public.may_hold(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.my_role(o) is not null or public._delivering(o)
$$;
revoke all on function public._delivering_for(uuid, uuid), public._delivering(uuid)
  from public, anon, authenticated;
revoke all on function public.may_hold(uuid) from public, anon;
grant execute on function public.may_hold(uuid) to authenticated;

-- ------------------------------------------------- jobs and photos: the window
-- V113's rules, with may_hold for read / add / change. Records keep V113's: a
-- leaver's lists follow them (above). Delete is unchanged (members only). During
-- the window a row may not be marked deleted — a leaver delivers, never wipes.
do $$
declare t text;
begin
  foreach t in array array['sessions','photos'] loop
    execute format('drop policy if exists "read %s" on public.%I', t, t);
    execute format('drop policy if exists "add own %s" on public.%I', t, t);
    execute format('drop policy if exists "change own %s" on public.%I', t, t);
    execute format('create policy "read %s" on public.%I for select to authenticated
      using ((user_id = (select auth.uid()) and public.may_hold(org_id))
             or public.can_read_org(org_id))', t, t);
    execute format('create policy "add own %s" on public.%I for insert to authenticated
      with check (user_id = (select auth.uid())
                  and (public.my_role(org_id) is not null or (public.may_hold(org_id) and not deleted)))', t, t);
    execute format('create policy "change own %s" on public.%I for update to authenticated
      using      (user_id = (select auth.uid()) and public.may_hold(org_id))
      with check (user_id = (select auth.uid())
                  and (public.my_role(org_id) is not null or (public.may_hold(org_id) and not deleted)))', t, t);
  end loop;
end $$;

-- ------------------------------------------------- the stamp
-- V159's org_stamp, plus: a named business is kept on insert for someone
-- delivering to it (6A — a job started before removal and never sent lands where
-- it was made, never in the leaver's own business); and a leaver's lists may move
-- to their main once, under _member_depart's mark.
create or replace function public.org_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare mv text; ok boolean := false;
begin
  if tg_op = 'INSERT' then
    -- V163: a job or photo naming a business you've LEFT, outside the last
    -- delivery, is refused — never quietly filed in your own business (the phone
    -- then learns it has left: the refusal makes it ask).
    if new.org_id is not null and tg_table_name in ('sessions', 'photos')
       and not exists (select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id)
       and exists (select 1 from public.departures d where d.org_id = new.org_id and d.user_id = new.user_id)
       and not public._delivering_for(new.org_id, new.user_id) then
      raise exception 'patgo_left_business: you are no longer in this business' using errcode = '42501';
    end if;
    if new.org_id is not null and not exists (
      select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
    ) and not (tg_table_name in ('sessions', 'photos') and public._delivering_for(new.org_id, new.user_id)) then
      new.org_id := null;
    end if;
    -- V159: Office never holds a job.
    if new.org_id is not null and tg_table_name in ('sessions', 'photos')
       and public.member_role(new.org_id, new.user_id) = 'office' then
      new.org_id := null;
    end if;
    -- (Only reached for photos: NEW.session_id exists on that table alone.)
    if new.org_id is null and tg_table_name = 'photos' then
      select s.org_id into new.org_id from public.sessions s
      where s.user_id = new.user_id and s.id = new.session_id;
      if new.org_id is not null and not exists (
        select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id
      ) and not public._delivering_for(new.org_id, new.user_id) then
        if exists (select 1 from public.departures d where d.org_id = new.org_id and d.user_id = new.user_id) then
          raise exception 'patgo_left_business: you are no longer in this business' using errcode = '42501';
        end if;
        new.org_id := null;
      end if;
    end if;
    if new.org_id is null then
      new.org_id := public.default_org(new.user_id);
      if new.org_id is null then
        raise exception 'PATGo: account % has no business', new.user_id;
      end if;
    end if;
  elsif old.org_id is not null and new.org_id is distinct from old.org_id then
    mv := coalesce(current_setting('patgo.job_move', true), '');
    if mv <> '' and new.org_id is not null and tg_table_name in ('sessions', 'photos') then
      if tg_table_name = 'sessions' then
        ok := mv = new.user_id::text || '/' || new.id || '/' || new.org_id::text;
      else
        -- (Only reached for photos, as above.)
        ok := mv = new.user_id::text || '/' || new.session_id || '/' || new.org_id::text;
      end if;
      ok := ok and exists (select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id);
    end if;
    -- V163: a leaver's lists follow them to their main business, once.
    if not ok and tg_table_name = 'records' and new.org_id is not null then
      ok := coalesce(current_setting('patgo.lists_follow', true), '') = new.user_id::text || '/' || new.org_id::text
        and exists (select 1 from public.memberships m where m.org_id = new.org_id and m.user_id = new.user_id);
    end if;
    if not ok then
      new.org_id := old.org_id;
    end if;
  end if;
  return new;
end;
$$;

-- ------------------------------------------------- photo files of a business you've left
-- Restrictive, so no other file rule can widen it: a file whose photo row is
-- yours, in a business you no longer belong to and aren't delivering to, can't be
-- read, changed or deleted by you. The business still reads it (can_read_photo_file).
create or replace function public.photo_file_departed(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
                 where p.user_id = auth.uid()
                   and p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg'))
                   and not public.may_hold(p.org_id))
$$;
revoke all on function public.photo_file_departed(text) from public, anon;
grant execute on function public.photo_file_departed(text) to authenticated;
drop policy if exists "photo files of a business you have left" on storage.objects;
create policy "photo files of a business you have left" on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'photos' or not (select public.photo_file_departed(name)))
  with check (bucket_id <> 'photos' or not (select public.photo_file_departed(name)));

-- ------------------------------------------------- the one way out
-- u leaves o (kind 'removed' by someone else, 'left' by themselves). Everything
-- in one transaction; the caller has already been checked.
create or replace function public._member_depart(o uuid, u uuid, k text, by uuid, deliver boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.memberships; tgt uuid; nm text;
begin
  select * into m from public.memberships where org_id = o and user_id = u for update;
  if not found then raise exception 'patgo_member_gone'; end if;
  if m.role = 'owner' then raise exception 'patgo_not_allowed'; end if;
  nm := coalesce((select nullif(x.name, '') from public.memberships x where x.org_id = o and x.user_id = by), '');
  -- Their waiting requests to or from it (V150 would drop them on approval).
  update public.job_moves set status = 'dropped', decided_at = clock_timestamp()
  where user_id = u and status = 'waiting' and (from_org = o or to_org = o);
  delete from public.memberships where org_id = o and user_id = u;
  if m.is_default then
    select x.org_id into tgt from public.memberships x where x.user_id = u
    order by (x.role = 'owner') desc, (x.role = 'office'), x.created_at, x.org_id limit 1;
    if tgt is not null then
      update public.memberships set is_default = true where user_id = u and org_id = tgt;
    end if;
  end if;
  tgt := public.default_org(u);
  if tgt is not null then
    perform set_config('patgo.lists_follow', u::text || '/' || tgt::text, true);
    update public.records set org_id = tgt where user_id = u and org_id = o;
    perform set_config('patgo.lists_follow', '', true);
  end if;
  insert into public.departures (org_id, user_id, kind, role, by_user, by_name, at, deliver_until)
  values (o, u, k, m.role, by, nm, now(), case when deliver then now() + interval '7 days' end)
  on conflict (org_id, user_id) do update
    set kind = excluded.kind, role = excluded.role, by_user = excluded.by_user,
        by_name = excluded.by_name, at = excluded.at, deliver_until = excluded.deliver_until;
end;
$$;
revoke all on function public._member_depart(uuid, uuid, text, uuid, boolean) from public, anon, authenticated;

-- Remove someone (1A: whoever may invite their role; never yourself, never the
-- Owner). deliver = 6A's last delivery (the sheet's default); false = Cut off now.
create or replace function public.remove_member(o uuid, u uuid, deliver boolean default true)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); r text;
begin
  if me is null or u is null or u = me then raise exception 'patgo_not_allowed'; end if;
  r := public.member_role(o, u);
  if r is null then raise exception 'patgo_member_gone'; end if;
  if not public._may_offer(o, r) then raise exception 'patgo_not_allowed'; end if;
  perform public._member_depart(o, u, 'removed', me, coalesce(deliver, true));
  return 'removed';
end;
$$;

-- Leave (2A: anyone but the Owner). Your own phone delivers, then finishes.
create or replace function public.leave_business(o uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); r text;
begin
  if me is null then raise exception 'patgo_not_allowed'; end if;
  r := public.my_role(o);
  if r is null then raise exception 'patgo_member_gone'; end if;
  if r = 'owner' then raise exception 'patgo_owner_leave'; end if;
  perform public._member_depart(o, me, 'left', me, true);
  return 'left';
end;
$$;

-- 4C: the person's signed-in devices and when each was last used — for the
-- remove sheet. Only for someone the caller may remove.
create or replace function public.member_devices(o uuid, u uuid)
returns table (kind text, app_version text, last_used timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare r text := public.member_role(o, u);
begin
  if auth.uid() is null or r is null or u = auth.uid() or not public._may_offer(o, r) then
    raise exception 'patgo_not_allowed';
  end if;
  return query select d.kind, d.app_version, d.last_used from public._signed_in_devices(u) d
               order by d.last_used desc nulls last;
end;
$$;

-- The businesses I've left and not rejoined: what my phone needs to know (5B),
-- the jobs of mine the cloud holds there (3B — exact, not the phone's guess), and
-- whether my last delivery is open (6A).
create or replace function public.my_departures()
returns table (business_id uuid, business_name text, kind text, at timestamptz,
               by_name text, deliver boolean, deliver_until timestamptz, jobs text[])
language sql stable security definer set search_path = '' as $$
  select d.org_id, coalesce(o.name, ''), d.kind, d.at, d.by_name,
         coalesce(d.deliver_until > now(), false), d.deliver_until,
         coalesce((select array_agg(s.id order by s.id) from public.sessions s
                   where s.user_id = d.user_id and s.org_id = d.org_id), '{}')
  from public.departures d
  left join public.organisations o on o.id = d.org_id
  where d.user_id = auth.uid()
    and not exists (select 1 from public.memberships m where m.org_id = d.org_id and m.user_id = d.user_id)
  order by d.at desc
$$;

-- 6A: my phone has sent what it could — the window closes now.
create or replace function public.finish_delivery(o uuid)
returns boolean language sql volatile security definer set search_path = '' as $$
  update public.departures set deliver_until = null
  where org_id = o and user_id = auth.uid() and deliver_until is not null
  returning true
$$;

revoke all on function public.remove_member(uuid, uuid, boolean), public.leave_business(uuid),
  public.member_devices(uuid, uuid), public.my_departures(), public.finish_delivery(uuid)
  from public, anon;
grant execute on function public.remove_member(uuid, uuid, boolean), public.leave_business(uuid),
  public.member_devices(uuid, uuid), public.my_departures(), public.finish_delivery(uuid)
  to authenticated;

notify pgrst, 'reload schema';
-- ================================================================ end V163


-- ================================================================ V165
-- Which of my businesses hold someone else's jobs. KEEP IN STEP with
-- supabase/v165-business-jobs.sql (the same, plus self-checks J1–J3). Kept in
-- step by harness 104e.
--
-- V164's business view offered a business only while it had two or more members.
-- Found in Peter's live test (14 Nov): remove the only other person and the
-- business has one member but still holds their jobs — and the Owner had no way
-- to see them. The phone can't tell that from the member count, so the cloud
-- says it: for each business the caller may read whole (Owner / Team leader /
-- Office — V113's can_read_org), whether it holds a job that isn't the caller's
-- own. A yes or no only — no job, no person, no count. An Engineer gets no row.
create or replace function public.business_others_jobs()
returns table (business_id uuid, others boolean)
language sql stable security definer set search_path = '' as $$
  select m.org_id,
         exists (select 1 from public.sessions s
                 where s.org_id = m.org_id
                   and s.user_id <> (select auth.uid())
                   and s.deleted = false)
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.role in ('owner', 'team_leader', 'office')
$$;
revoke all on function public.business_others_jobs() from public, anon;
grant execute on function public.business_others_jobs() to authenticated;
-- ================================================================ end V165

-- ================================================================ V166
-- How much is stored. KEEP IN STEP with supabase/v166-storage.sql (the same, plus
-- self-checks K1–K4). Kept in step by harness 105e.
--
-- All three are SECURITY INVOKER: they add up rows the caller's own read rules
-- already let them see (V113 / V163: your own jobs in a business you're in, or
-- every job of a business you may read whole). A count, a size, and for a
-- business's biggest jobs the same few fields the business view already lists —
-- never a job's contents, never a photo.

-- Your own: every live job and photo of yours the cloud lets you read — the same
-- as Cloud Storage's own page (V108) adds up, in one small answer, for the line
-- in the Cloud tab (1A). Signed out: nothing.
create or replace function public.my_storage()
returns table (jobs integer, job_bytes bigint, photos integer, photo_bytes bigint)
language sql stable security invoker set search_path = '' as $$
  select (select count(*)::integer from public.sessions s
          where s.user_id = (select auth.uid()) and s.deleted = false),
         (select coalesce(sum(s.doc_bytes), 0)::bigint from public.sessions s
          where s.user_id = (select auth.uid()) and s.deleted = false),
         (select count(*)::integer from public.photos p
          where p.user_id = (select auth.uid()) and p.deleted = false),
         (select coalesce(sum(p.bytes), 0)::bigint from public.photos p
          where p.user_id = (select auth.uid()) and p.deleted = false)
  where (select auth.uid()) is not null
$$;
revoke all on function public.my_storage() from public, anon;
grant execute on function public.my_storage() to authenticated;

-- A business, a line per person (2A): their live jobs and photos in it, and the
-- name the latest of their jobs was logged with (a leaver is no longer a member,
-- so business_people can't name them). Only for a business the caller may read
-- whole (5A — V113's can_read_org: Owner / Team leader / Office); anyone else, an
-- Engineer included, gets no rows.
create or replace function public.business_storage(o uuid)
returns table (user_id uuid, jobs integer, job_bytes bigint, photos integer, photo_bytes bigint, engineer text)
language sql stable security invoker set search_path = '' as $$
  with j as (
    select s.user_id as u, count(*)::integer as n, coalesce(sum(s.doc_bytes), 0)::bigint as b,
           left((array_agg(nullif(btrim(s.doc->>'engineer'), '') order by s.updated_at desc)
                 filter (where nullif(btrim(s.doc->>'engineer'), '') is not null))[1], 80) as eng
    from public.sessions s
    where s.org_id = o and s.deleted = false
    group by s.user_id),
  p as (
    select ph.user_id as u, count(*)::integer as n, coalesce(sum(ph.bytes), 0)::bigint as b
    from public.photos ph
    where ph.org_id = o and ph.deleted = false
    group by ph.user_id)
  select coalesce(j.u, p.u), coalesce(j.n, 0), coalesce(j.b, 0), coalesce(p.n, 0), coalesce(p.b, 0), j.eng
  from j full join p on p.u = j.u
  where public.can_read_org(o)
  order by 1
$$;
revoke all on function public.business_storage(uuid) from public, anon;
grant execute on function public.business_storage(uuid) to authenticated;

-- A business's biggest jobs (3A): each job's size and its photos', biggest first,
-- with the fields the Cloud tab's business list already shows (V164), so a tap can
-- open it look-only. At most 50. Same rule as above: Owner / Team leader / Office.
create or replace function public.business_biggest_jobs(o uuid, lim integer default 10)
returns table (user_id uuid, id text, job_bytes bigint, photos integer, photo_bytes bigint,
               site text, name text, date text, client_id text, engineer text, locked text,
               cert_no text, items integer, fails integer)
language sql stable security invoker set search_path = '' as $$
  select s.user_id, s.id, coalesce(s.doc_bytes, 0)::bigint, pc.n, pc.b,
         s.doc->>'site', s.doc->>'name', s.doc->>'date', s.doc->>'clientId',
         left(s.doc->>'engineer', 80), s.doc->>'locked', s.doc->>'certNo', s.n_items, s.n_fails
  from public.sessions s
  cross join lateral (
    select count(*)::integer as n, coalesce(sum(ph.bytes), 0)::bigint as b
    from public.photos ph
    where ph.user_id = s.user_id and ph.session_id = s.id and ph.deleted = false) pc
  where s.org_id = o and s.deleted = false and public.can_read_org(o)
  order by coalesce(s.doc_bytes, 0) + pc.b desc, s.user_id, s.id
  limit least(greatest(coalesce(lim, 10), 1), 50)
$$;
revoke all on function public.business_biggest_jobs(uuid, integer) from public, anon;
grant execute on function public.business_biggest_jobs(uuid, integer) to authenticated;
-- ================================================================ end V166

-- ================================================================ V167
-- Office corrections. KEEP IN STEP with supabase/v167-corrections.sql (the same,
-- plus self-checks C1–C5). Kept in step by harness 106e.
--
-- correct_job(holder, job, org, changes, reason) — SECURITY DEFINER, because it
-- writes a row the caller may not hold (V167.1, Peter 14 Nov — 1A 2A 3A 4A: your
-- OWN locked job too, when you're Owner / Team leader / Office of its business —
-- solo owners included — e.g. a job only in the cloud, or from a computer); so everything is checked here, in this
-- order, and anything it can't fully check is refused (raise — nothing written):
--   patgo_correct_signed_out   nobody signed in
--   patgo_correct_bad          changes isn't a list of 1–100 {item?, field, from, to}
--                              of the right kinds, or a value out of range
--   patgo_correct_gone         no such job, or deleted
--   patgo_correct_moved        the job is no longer in the business the caller was looking at
--   patgo_correct_not_allowed  not Owner / Team leader / Office of the JOB's business (1A) —
--                              your own job included (V167.1: an Engineer's own job is
--                              changed on their phone; the office corrects it in the cloud)
--   patgo_correct_unlocked     the job isn't locked (3A)
--   patgo_correct_field        a field outside 2C's list
--   patgo_correct_changed      a `from` that no longer matches the job, or an item
--                              no longer in it — someone changed it since it was read
--   patgo_correct_nothing      every change was already so
--   patgo_correct_reason       a result or reading changed without a reason (7A), or
--                              a reason over 300 characters
-- The job's plan (V127 plan_guard) still decides whether the cloud takes changes.
-- The write blanks the fingerprint (V92 sessions_fp_guard), so every phone that
-- holds the job downloads it; a phone with no changes of its own takes it
-- quietly, one with changes is asked (V81 "both changed").
create or replace function public.correct_job(holder uuid, job text, org uuid, changes jsonb, reason text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  d jsonb;
  its jsonb;
  c jsonb;
  f text; iid text; k text; idx integer; lim integer;
  cur jsonb; cur_t text; to_v jsonb; to_t text; was jsonb;
  done jsonb := '[]'::jsonb;
  needs boolean := false;
  why text := nullif(btrim(coalesce(reason, '')), '');
  nm text; rl text; stamp text;
begin
  if me is null then raise exception 'patgo_correct_signed_out'; end if;
  if holder is null or job is null or jsonb_typeof(changes) is distinct from 'array'
     or jsonb_array_length(changes) < 1 or jsonb_array_length(changes) > 100 then
    raise exception 'patgo_correct_bad';
  end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted then raise exception 'patgo_correct_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_correct_moved'; end if;
  if not public.can_read_org(s.org_id) then raise exception 'patgo_correct_not_allowed'; end if;
  d := s.doc;
  if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
    raise exception 'patgo_correct_unlocked';
  end if;
  its := case when jsonb_typeof(d -> 'items') = 'array' then d -> 'items' else '[]'::jsonb end;

  for c in select e from jsonb_array_elements(changes) e loop
    if jsonb_typeof(c) is distinct from 'object' or jsonb_typeof(c -> 'field') is distinct from 'string'
       or (c ? 'item' and jsonb_typeof(c -> 'item') not in ('string', 'null')) then
      raise exception 'patgo_correct_bad';
    end if;
    f := c ->> 'field';
    iid := c ->> 'item';
    to_v := c -> 'to';
    k := null; idx := null;
    -- 2C: which fields, and how long a value may be.
    if iid is null then
      if f not in ('name', 'site') then raise exception 'patgo_correct_field'; end if;
      cur := d -> f; lim := 200;
    else
      if f in ('assetNo', 'location', 'itemType', 'result') then lim := 200;
      elsif f = 'notes' then lim := 1000;
      elsif f in ('readings.class', 'readings.earth', 'readings.insulation', 'readings.leakage', 'readings.polarity') then
        k := substr(f, 10); lim := 40;
      else raise exception 'patgo_correct_field';
      end if;
      select (e.o - 1)::integer into idx
        from jsonb_array_elements(its) with ordinality e(v, o)
        where jsonb_typeof(e.v) = 'object' and e.v ->> 'id' = iid
        order by e.o limit 1;
      if idx is null then raise exception 'patgo_correct_changed'; end if;
      cur := case when k is null then its -> idx -> f else its -> idx -> 'readings' -> k end;
    end if;
    -- The value now must be the value the caller saw (`from`); then the new one.
    if k = 'polarity' then
      if jsonb_typeof(to_v) is distinct from 'boolean' then raise exception 'patgo_correct_bad'; end if;
      if coalesce(cur = 'true'::jsonb, false) is distinct from coalesce(c -> 'from' = 'true'::jsonb, false) then
        raise exception 'patgo_correct_changed';
      end if;
      if coalesce(cur = 'true'::jsonb, false) = (to_v = 'true'::jsonb) then continue; end if;
      was := to_jsonb(coalesce(cur = 'true'::jsonb, false));
    else
      if jsonb_typeof(to_v) is distinct from 'string' then raise exception 'patgo_correct_bad'; end if;
      cur_t := case when jsonb_typeof(cur) in ('string', 'number') then cur #>> '{}' else '' end;
      if cur_t is distinct from coalesce(case when jsonb_typeof(c -> 'from') in ('string', 'number') then c ->> 'from' end, '') then
        raise exception 'patgo_correct_changed';
      end if;
      to_t := to_v #>> '{}';
      if length(to_t) > lim then raise exception 'patgo_correct_bad'; end if;
      if f = 'result' and to_t not in ('pass', 'fail') then raise exception 'patgo_correct_bad'; end if;
      if k = 'class' and to_t not in ('', 'I', 'II', 'III') then raise exception 'patgo_correct_bad'; end if;
      if to_t = cur_t then continue; end if;
      was := to_jsonb(cur_t);
    end if;
    -- The trail names the item by its asset number as it was.
    done := done || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'item', iid, 'asset', case when idx is not null then its -> idx ->> 'assetNo' end,
      'field', f, 'from', was, 'to', to_v)));
    if iid is null then
      d := jsonb_set(d, array[f], to_v);
    elsif k is null then
      its := jsonb_set(its, array[idx::text, f], to_v);
      if f = 'result' then needs := true; end if;
    else
      needs := true;
      if jsonb_typeof(its -> idx -> 'readings') is distinct from 'object' then
        its := jsonb_set(its, array[idx::text, 'readings'], '{}'::jsonb);
      end if;
      -- An emptied reading, or polarity un-ticked, is left out — as the phone stores it.
      if to_v = 'false'::jsonb or to_v = '""'::jsonb then
        its := its #- array[idx::text, 'readings', k];
      else
        its := jsonb_set(its, array[idx::text, 'readings', k], to_v);
      end if;
    end if;
  end loop;

  if jsonb_array_length(done) = 0 then raise exception 'patgo_correct_nothing'; end if;
  if (needs and why is null) or length(coalesce(why, '')) > 300 then raise exception 'patgo_correct_reason'; end if;

  select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), m.role
    into nm, rl
    from public.memberships m join auth.users u on u.id = m.user_id
    where m.org_id = s.org_id and m.user_id = me;
  stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  if jsonb_typeof(d -> 'items') = 'array' then d := jsonb_set(d, '{items}', its); end if;
  d := d || jsonb_build_object('correctedAt', stamp,
    'corrections', (case when jsonb_typeof(d -> 'corrections') = 'array' then d -> 'corrections' else '[]'::jsonb end)
      || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
           'at', stamp, 'by', me, 'name', left(nm, 80), 'role', rl, 'reason', why, 'changes', done))));
  -- A CSV made before the correction no longer matches (V14's "modified since export").
  if coalesce(d ->> 'exportedAt', '') <> '' then d := d || '{"exportDirty": true}'::jsonb; end if;
  update public.sessions x set doc = d, last_modified = now() where x.user_id = holder and x.id = job;
  return jsonb_build_object('at', stamp, 'doc', d);
end;
$$;
revoke all on function public.correct_job(uuid, text, uuid, jsonb, text) from public, anon;
grant execute on function public.correct_job(uuid, text, uuid, jsonb, text) to authenticated;
-- ================================================================ end V167

-- ================================================================ V168
-- Each business on its own plan (the per-business lock — Peter, 11 Nov; round
-- 14 Nov 0B 5A 6A) and the second audit's finding 5. KEEP IN STEP with
-- supabase/v168-business-plans.sql (the same, plus self-checks D1–D5). Kept in
-- step by harness 108e.
--
-- my_business_plans() — the plan of every business the caller belongs to, so the
-- phone can lock only the jobs of a business whose plan has ended (each job
-- follows ITS business — a paid seat in a team never unlocks a member's own
-- lapsed business, and the member's own lapse never locks the team's jobs). The
-- cover (V155, plan_cover) is unchanged: it still decides what the person as a
-- whole sees (the 30-day check, the account line).
create or replace function public.my_business_plans()
returns table (id uuid, plan text, trial_ends_at timestamptz, lapsed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.plan, o.trial_ends_at, o.lapsed_at
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid()
  order by m.is_default desc, o.created_at, o.id
$$;
revoke all on function public.my_business_plans() from public, anon;
grant execute on function public.my_business_plans() to authenticated;

-- Photo files (finding 5): judged by the JOB's business, not the person's main
-- one. The file goes up before its photo row (v89: photo, preview, then the
-- row), so:
--   • a file whose photo row exists (a re-send, a preview after its photo) →
--     that row's business may upload;
--   • a new file → any business of the person may upload. Its ROW is what puts
--     the photo into a job, and plan_guard judges the row by its own business —
--     so a locked business's photo never reaches its job; the phone sends no
--     file for a business the cloud has refused (sync.js).
-- ⚠ Before V168 a member whose OWN business had lapsed had every photo file
-- refused — the team's too — because the rule asked about the main business.
-- ⚠ The policy runs as the signed-in person, who may not call can_upload — so
-- this helper reads with the owner's rights (the V143 lesson).
create or replace function public.can_upload_file(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then false
    when exists (select 1 from public.photos p
                 where p.user_id = auth.uid()
                   and p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg')))
      then exists (select 1 from public.photos p
                   where p.user_id = auth.uid()
                     and p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg'))
                     and public.can_upload(p.org_id))
    else exists (select 1 from public.memberships m
                 where m.user_id = auth.uid() and public.can_upload(m.org_id))
  end
$$;
revoke all on function public.can_upload_file(text) from public, anon;
grant execute on function public.can_upload_file(text) to authenticated;

drop policy if exists "add own photo files" on storage.objects;
drop policy if exists "change own photo files" on storage.objects;
create policy "add own photo files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.can_upload_file(name));
create policy "change own photo files" on storage.objects
  for update to authenticated
  using      (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.can_upload_file(name));
-- ================================================================ end V168

-- ================================================================ V169
-- Seat billing (Teams v1; R65 7C; round 14 Nov 1A–4A, 18 Nov R80 1A 2A 3A 4B 5A).
-- KEEP IN STEP with supabase/v169-seats.sql (the same, plus self-checks E1–E7).
-- Kept in step by harness 109e.
--
-- A PAID SEAT is a member who is Engineer or Team leader. The Owner is in the
-- £6 base; Office is free. The business pays £3 a month (£30 a year) per paid
-- seat, from joining or being made Engineer / Team leader (2A).
--
-- The DATABASE is the truth about who has a seat. Every change to it — joining,
-- a role change, a removal, leaving, a login closed — is written down here
-- (seat_changes, by a trigger on memberships, so no route can miss it). A server
-- function (supabase/functions — billing-seats) then makes Stripe's seat count
-- match and emails the business's Owner (4B). It is started by the phone that
-- made the change, straight away, and by the database itself every 10 minutes
-- while anything is owed (seats_nudge, pg_cron + pg_net) — so a phone that lost
-- its signal at the wrong moment is caught up within minutes, never missed.
-- Joining is never held up waiting for Stripe.
--
-- ⚠ Nothing here talks to Stripe or sends email: only the server function, with
-- the secret key, does. The app reads seat figures through business_seats()
-- only; the Stripe side (seats_billed, the log's email results) stays closed.

-- ------------------------------------------------------------ the business's side
-- seats_billed: how many seats Stripe's subscription has (the webhook and the
-- seats function write it; null = no subscription / not known yet).
-- seats_seen_at: when the Owner last tapped Got it on the in-app note (4B).
alter table public.organisations add column if not exists seats_billed integer;
alter table public.organisations add column if not exists seats_seen_at timestamptz;

-- Where the seats function lives, for the database's own 10-minute nudge. One
-- row; set once per project (the deploy checklist says how). Blank = the nudge
-- does nothing (the phone's nudge still works).
create table if not exists public.billing_settings (
  id         integer primary key default 1 check (id = 1),
  seats_url  text not null default ''
);
insert into public.billing_settings (id) values (1) on conflict (id) do nothing;
alter table public.billing_settings enable row level security;
revoke all on public.billing_settings from anon, authenticated;

-- One line per paid-seat change. Kept (Table Editor → seat_changes): it is the
-- record of what the Owner was told and why the bill moved. No foreign key on
-- org_id: the record outlives a business that is closed.
create table if not exists public.seat_changes (
  id           bigint generated always as identity primary key,
  org_id       uuid not null,
  at           timestamptz not null default now(),
  user_id      uuid,                       -- whose seat
  person       text not null default '',   -- their name then
  role_from    text,                       -- null = wasn't in the business
  role_to      text,                       -- null = not in it any more
  by_user      uuid,                       -- who did it (null = the dashboard / a closed login)
  by_name      text not null default '',
  seats_after  integer not null,
  emailed_at   timestamptz,                -- the Owner told (or nothing to tell)
  email_result text
);
create index if not exists seat_changes_org on public.seat_changes (org_id, at desc);
create index if not exists seat_changes_untold on public.seat_changes (org_id) where emailed_at is null;
alter table public.seat_changes enable row level security;
revoke all on public.seat_changes from anon, authenticated;

create or replace function public.paid_role(r text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(r in ('engineer','team_leader'), false)
$$;

create or replace function public.paid_seats(o uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.memberships m where m.org_id = o and public.paid_role(m.role)
$$;

-- The trigger: a membership made, its role changed, or it gone. Only a change
-- in PAID-ness is written (Engineer ↔ Team leader costs the same).
create or replace function public.seat_note()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o uuid := coalesce(new.org_id, old.org_id);
  who uuid := coalesce(new.user_id, old.user_id);
  rf text := case when tg_op = 'INSERT' then null else old.role end;
  rt text := case when tg_op = 'DELETE' then null else new.role end;
  me uuid := auth.uid();
  nm text; byn text := '';
begin
  if public.paid_role(rf) = public.paid_role(rt) then return null; end if;
  -- a business being closed takes its memberships with it: nothing to bill
  if not exists (select 1 from public.organisations x where x.id = o) then return null; end if;
  -- their name in the business; else the start of their email (a login being
  -- closed is gone from auth.users by now — the name is all there is)
  nm := btrim(coalesce(case when tg_op = 'DELETE' then old.name else new.name end, ''));
  if nm = '' then select split_part(u.email, '@', 1) into nm from auth.users u where u.id = who; end if;
  if me is not null then
    select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), '')
      into byn
      from auth.users u left join public.memberships m on m.user_id = u.id and m.org_id = o
      where u.id = me;
  end if;
  insert into public.seat_changes (org_id, user_id, person, role_from, role_to, by_user, by_name, seats_after)
  values (o, who, left(coalesce(nm, ''), 80), rf, rt, me, left(coalesce(byn, ''), 80), public.paid_seats(o));
  return null;
end;
$$;
drop trigger if exists seat_note on public.memberships;
create trigger seat_note after insert or update of role or delete on public.memberships
  for each row execute function public.seat_note();

-- ------------------------------------------------------------ the server's side
-- Billed = a live Stripe subscription that isn't comped. Only then does a seat
-- cost anything (4A: free in the trial until subscribing; comped never pays).
create or replace function public._seats_billable(o public.organisations)
returns boolean language sql stable set search_path = '' as $$
  select o.plan <> 'comped' and o.stripe_subscription is not null
     and coalesce(o.billing_status in ('trialing','active','past_due'), false)
$$;

-- What the seats function has to do: businesses whose Stripe count is out of
-- step, or with a change nobody has told the Owner about (last 7 days — an
-- older one is past news; the count is still put right).
create or replace function public.billing_seats_due()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(j order by j ->> 'org_id'), '[]'::jsonb) from (
    select jsonb_build_object(
      'org_id', o.id,
      'name', o.name,
      'plan', o.plan,
      'status', o.billing_status,
      'every', o.billing_interval,
      'period_end', o.period_end,
      'subscription', o.stripe_subscription,
      'billable', public._seats_billable(o),
      'seats', public.paid_seats(o.id),
      'seats_billed', o.seats_billed,
      'owner_email', (select u.email from public.memberships m join auth.users u on u.id = m.user_id
                      where m.org_id = o.id and m.role = 'owner' limit 1),
      'owner_name', (select m.name from public.memberships m where m.org_id = o.id and m.role = 'owner' limit 1),
      'owner_id', (select m.user_id from public.memberships m where m.org_id = o.id and m.role = 'owner' limit 1),
      'changes', coalesce((select jsonb_agg(jsonb_build_object(
            'id', c.id, 'at', c.at, 'user_id', c.user_id, 'person', c.person,
            'role_from', c.role_from, 'role_to', c.role_to,
            'by_user', c.by_user, 'by_name', c.by_name, 'seats_after', c.seats_after) order by c.id)
          from public.seat_changes c
          where c.org_id = o.id and c.emailed_at is null and c.at > now() - interval '7 days'), '[]'::jsonb)) as j
    from public.organisations o
    where (public._seats_billable(o) and o.seats_billed is distinct from public.paid_seats(o.id))
       or exists (select 1 from public.seat_changes c
                  where c.org_id = o.id and c.emailed_at is null and c.at > now() - interval '7 days')
    order by o.id
    limit 50
  ) s
$$;

-- What Stripe's subscription now says (the seats function after changing it, and
-- the webhook after every message — Stripe re-read first, so always its latest).
create or replace function public.billing_seats_record(o uuid, cus text, n integer)
returns void language sql security definer set search_path = '' as $$
  update public.organisations
  set seats_billed = case when n is null or n < 0 then null else n end
  where (o is not null and id = o) or (o is null and cus is not null and stripe_customer = cus)
$$;

-- The Owner told about these changes (or nothing to tell: no bill). Returns the
-- ids it marked — the seats function CLAIMS them this way before emailing, so two
-- runs at once (the phone's nudge and the database's) never send two emails.
create or replace function public.billing_seats_told(o uuid, ids bigint[], outcome text)
returns setof bigint language sql security definer set search_path = '' as $$
  update public.seat_changes
  set emailed_at = now(), email_result = left(coalesce(outcome, ''), 200)
  where org_id = o and id = any(ids) and emailed_at is null
  returning id
$$;

-- How the email went. retry = it didn't go: let the next run try again.
create or replace function public.billing_seats_result(o uuid, ids bigint[], outcome text, retry boolean)
returns void language sql security definer set search_path = '' as $$
  update public.seat_changes
  set email_result = left(coalesce(outcome, ''), 200),
      emailed_at = case when retry then null else emailed_at end
  where org_id = o and id = any(ids)
$$;

-- Everything the checkout, billing-page and switch functions need about a login
-- (V142), plus the seats and how it pays now.
create or replace function public.billing_context(u uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'org_id', o.id,
    'role', m.role,
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'stripe_customer', o.stripe_customer,
    'stripe_subscription', o.stripe_subscription,
    'status', o.billing_status,
    'every', o.billing_interval,
    'cancelling', o.cancel_at_period_end,
    'seats', public.paid_seats(o.id))
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = u and m.is_default
  limit 1
$$;

revoke all on function public.paid_seats(uuid), public._seats_billable(public.organisations),
                       public.billing_seats_due(), public.billing_seats_record(uuid, text, integer),
                       public.billing_seats_told(uuid, bigint[], text),
                       public.billing_seats_result(uuid, bigint[], text, boolean), public.billing_context(uuid)
  from public, anon, authenticated;
grant execute on function public.billing_seats_due(), public.billing_seats_record(uuid, text, integer),
                          public.billing_seats_told(uuid, bigint[], text),
                          public.billing_seats_result(uuid, bigint[], text, boolean), public.billing_context(uuid)
  to service_role;

-- ------------------------------------------------------------ the database's own nudge
-- Every 10 minutes: if anything is owed AND the seats function's address is set,
-- ask it to run (pg_net — the request goes after this transaction, never holds it).
create extension if not exists pg_net;
create or replace function public.seats_nudge()
returns text language plpgsql security definer set search_path = '' as $$
declare url text;
begin
  select s.seats_url into url from public.billing_settings s where s.id = 1;
  if coalesce(url, '') !~ '^https://[^/]+/functions/v1/billing-seats$' then return 'no address'; end if;
  if jsonb_array_length(public.billing_seats_due()) = 0 then return 'nothing owed'; end if;
  perform net.http_post(url := url, body := '{"from":"database"}'::jsonb,
                        headers := '{"content-type":"application/json"}'::jsonb);
  return 'asked';
end;
$$;
revoke all on function public.seats_nudge() from public, anon, authenticated;
select cron.schedule('patgo-seats', '*/10 * * * *', 'select public.seats_nudge()');

-- ------------------------------------------------------------ the app's side
-- The seats of every business I may invite into (Owner, Team leader, Office —
-- 3A: the invite sheet says what a seat costs). The Owner also gets the changes
-- (last 30 days, newest first, at most 20) and how many were made by someone
-- else since they last tapped Got it (4B's in-app note).
create or replace function public.business_seats()
returns table (business_id uuid, seats integer, plan text, every text, billed boolean,
               period_end timestamptz, is_owner boolean, changes jsonb, unseen integer)
language sql stable security definer set search_path = '' as $$
  select o.id, public.paid_seats(o.id), o.plan, o.billing_interval, public._seats_billable(o),
         o.period_end, m.role = 'owner',
         case when m.role = 'owner' then coalesce((
           select jsonb_agg(jsonb_build_object('id', c.id, 'at', c.at, 'person', c.person,
                    'role_from', c.role_from, 'role_to', c.role_to, 'by_name', c.by_name,
                    'by_you', c.by_user is not distinct from auth.uid(),
                    'self', c.by_user is not distinct from c.user_id,
                    'seats_after', c.seats_after) order by c.id desc)
           from (select * from public.seat_changes c2 where c2.org_id = o.id and c2.at > now() - interval '30 days'
                 order by c2.id desc limit 20) c), '[]'::jsonb) else '[]'::jsonb end,
         case when m.role = 'owner' then (
           select count(*)::integer from public.seat_changes c
           where c.org_id = o.id and c.at > now() - interval '30 days'
             and c.by_user is distinct from auth.uid()
             and c.at > coalesce(o.seats_seen_at, '-infinity'::timestamptz)) else 0 end
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid() and m.role in ('owner','team_leader','office')
  order by m.is_default desc, o.created_at, o.id
$$;

-- 4B: the Owner tapped Got it.
create or replace function public.seats_seen(o uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.my_role(o) is distinct from 'owner' then raise exception 'patgo_not_allowed'; end if;
  update public.organisations set seats_seen_at = now() where id = o;
  return 'seen';
end;
$$;
revoke all on function public.business_seats(), public.seats_seen(uuid) from public, anon;
grant execute on function public.business_seats(), public.seats_seen(uuid) to authenticated;
-- ================================================================ end V169

-- ================================================================ V170
-- The business's certificate (R81). KEEP IN STEP with supabase/v170-certificates.sql
-- (the same, plus self-checks F1–F5). Kept in step by harness 111.
--
-- One row per business: its certificate settings (the app's reportSettings,
-- WITHOUT the counter fields) and the next certificate number. Closed to the app
-- entirely — read and written only through the four functions below, which check
-- the caller's role in THAT business themselves.
--
-- ⚠ The number is handed out by a single UPDATE … RETURNING on the business's
-- row, so two people making certificates at the same moment can never get the
-- same number (the row is locked for the update). The phone formats it (prefix,
-- {year}, padding) from the same settings.
create table if not exists public.cert_settings (
  org_id      uuid primary key references public.organisations(id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  next_no     integer not null default 1 check (next_no >= 1),
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
alter table public.cert_settings enable row level security;
revoke all on public.cert_settings from anon, authenticated;

-- The business's row, made the first time anything asks (4A): from its Owner's
-- own synced certificate settings and counter (records 'settings_report' /
-- 'settings_certcounter' — sync.js SYNC_REPORT_ID / SYNC_CERT_ID), so the first
-- business number follows on from the Owner's last one and a solo user's
-- certificate looks exactly as before. No Owner record = defaults (the app's).
create or replace function public._cert_row(o uuid)
returns public.cert_settings language plpgsql volatile security definer set search_path = '' as $$
declare r public.cert_settings; own uuid; s jsonb; n integer;
begin
  select * into r from public.cert_settings where org_id = o;
  if found then return r; end if;
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner'
    order by m.created_at limit 1;
  if own is not null then
    select x.doc -> 'settings' into s from public.records x
      where x.user_id = own and x.kind = 'settings' and x.id = 'settings_report' and not x.deleted;
    select case when (x.doc ->> 'next') ~ '^[0-9]{1,9}$' then greatest((x.doc ->> 'next')::integer, 1) end
      into n from public.records x
      where x.user_id = own and x.kind = 'settings' and x.id = 'settings_certcounter' and not x.deleted;
  end if;
  if s is null or jsonb_typeof(s) <> 'object' then s := '{}'::jsonb; end if;
  insert into public.cert_settings (org_id, settings, next_no, updated_by)
    values (o, s - 'certNextNumber' - 'certSetAt', coalesce(n, 1), own)
    on conflict (org_id) do nothing;
  select * into r from public.cert_settings where org_id = o;
  return r;
end;
$$;

-- Any member: the business's certificate settings, its next number, when they
-- last changed, and what the caller may do (2B edit, 5C make). solo = a business
-- of one (8A: the phone's own counter).
create or replace function public.business_cert(o uuid)
returns table (settings jsonb, next_no integer, updated_at timestamptz,
               can_edit boolean, can_make boolean, solo boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare me text; r public.cert_settings;
begin
  me := public.my_role(o);
  if auth.uid() is null or me is null then raise exception 'patgo_cert_not_allowed' using errcode = '42501'; end if;
  r := public._cert_row(o);
  return query select r.settings, r.next_no, r.updated_at,
    me in ('owner','office'), me in ('owner','team_leader','office'), public.org_size(o) = 1;
end;
$$;

-- 2B: the Owner or Office saves the business's settings (the counter fields are
-- dropped — the number is next_no). n: a new next number (4A "the Owner can
-- change it"), null = keep. The settings must be an object; the logo makes them
-- the biggest thing here, so they are capped (≈1.5 MB of text).
create or replace function public.cert_settings_save(o uuid, s jsonb, n integer default null)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare at timestamptz;
begin
  if auth.uid() is null or coalesce(public.my_role(o), '') not in ('owner','office') then
    raise exception 'patgo_cert_not_allowed' using errcode = '42501';
  end if;
  if s is null or jsonb_typeof(s) <> 'object' or octet_length(s::text) > 1500000 then
    raise exception 'patgo_cert_bad' using errcode = '22023';
  end if;
  if n is not null and (n < 1 or n > 999999999) then raise exception 'patgo_cert_bad' using errcode = '22023'; end if;
  perform public._cert_row(o);
  update public.cert_settings
     set settings = s - 'certNextNumber' - 'certSetAt',
         next_no = coalesce(n, next_no), updated_at = now(), updated_by = auth.uid()
   where org_id = o
  returning updated_at into at;
  return at;
end;
$$;

-- 3, 5C: the Owner, a Team leader or Office making a certificate takes the next
-- number. One UPDATE … RETURNING: the row lock makes it unique.
create or replace function public.cert_take(o uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare got integer;
begin
  if auth.uid() is null or coalesce(public.my_role(o), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_cert_not_allowed' using errcode = '42501';
  end if;
  perform public._cert_row(o);
  update public.cert_settings set next_no = next_no + 1 where org_id = o
  returning next_no - 1 into got;
  return got;
end;
$$;

-- 8A: a business of one numbered a certificate on the phone; its Owner tells the
-- cloud how far the phone's counter got, so if people join later the business's
-- numbers carry on after it. Only ever moves the counter forward.
create or replace function public.cert_seen(o uuid, n integer)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare got integer;
begin
  if auth.uid() is null or public.my_role(o) is distinct from 'owner' then
    raise exception 'patgo_cert_not_allowed' using errcode = '42501';
  end if;
  if n is null or n < 1 or n > 999999999 then raise exception 'patgo_cert_bad' using errcode = '22023'; end if;
  perform public._cert_row(o);
  update public.cert_settings set next_no = greatest(next_no, n) where org_id = o
  returning next_no into got;
  return got;
end;
$$;

revoke all on function public._cert_row(uuid) from public, anon, authenticated;
revoke all on function public.business_cert(uuid), public.cert_settings_save(uuid, jsonb, integer),
                       public.cert_take(uuid), public.cert_seen(uuid, integer) from public, anon;
grant execute on function public.business_cert(uuid), public.cert_settings_save(uuid, jsonb, integer),
                          public.cert_take(uuid), public.cert_seen(uuid, integer) to authenticated;
-- ================================================================ end V170

-- ================================================================ V171
-- Office makes the certificate. KEEP IN STEP with supabase/v171-office-certs.sql
-- (the same, plus self-checks G1–G5). Kept in step by harness 112.
--
-- cert_stamp(holder, job, org, cert, made) — SECURITY DEFINER, because it writes
-- a job the caller may not hold; so everything is checked here, in this order, and
-- anything it can't fully check is refused (raise — nothing written):
--   patgo_certstamp_signed_out   nobody signed in
--   patgo_certstamp_bad          no job named; a number that isn't 1–60 printable
--                                characters; neither a number nor "made"
--   patgo_certstamp_gone         no such job, or deleted
--   patgo_certstamp_moved        the job is no longer in the business the caller was looking at
--   patgo_certstamp_not_allowed  not Owner / Team leader / Office of the JOB's business
--                                (V170 5C — the same roles that take a number)
--   patgo_certstamp_unlocked     the job isn't locked (2A)
-- cert: the number to give the job (from cert_take, formatted on the phone). ⚠ A
-- job that already has a number KEEPS it (V170 assign-once): the answer carries
-- the job's own number, which is the one to print — so two people making the same
-- job's certificate at once print the same number (the second's take is unused).
-- made: the certificate has left the caller's device (Download or Share — V100
-- 2B): the job's reportAt is stamped, which clears "make it again" after a
-- correction (V167 4A) and the engineer's not-exported reminder, and certMade
-- says who made it (5A — shown on the engineer's Overview). A business with
-- certificate numbers switched off makes certificates with no number: "made"
-- alone is then the whole call, and certMade's `no` is null.
-- The job's plan (V127 plan_guard) still decides whether the cloud takes changes.
-- The write blanks the fingerprint (V92 sessions_fp_guard), so the holder's
-- phones download it at their next sync.
create or replace function public.cert_stamp(holder uuid, job text, org uuid, cert text default null, made boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  d jsonb;
  have text;
  no text := nullif(btrim(coalesce(cert, '')), '');
  nm text; rl text; stamp text;
  changed boolean := false;
begin
  if me is null then raise exception 'patgo_certstamp_signed_out'; end if;
  if holder is null or job is null or (no is null and made is not true)
     or (no is not null and no !~ '^[^[:cntrl:]]{1,60}$') then
    raise exception 'patgo_certstamp_bad';
  end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted then raise exception 'patgo_certstamp_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_certstamp_moved'; end if;
  if s.org_id is null or coalesce(public.my_role(s.org_id), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_certstamp_not_allowed';
  end if;
  d := s.doc;
  if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
    raise exception 'patgo_certstamp_unlocked';
  end if;
  have := case when jsonb_typeof(d -> 'certNo') = 'string' then nullif(btrim(d ->> 'certNo'), '') end;
  if have is null and no is not null then
    d := d || jsonb_build_object('certNo', no);
    have := no;
    changed := true;
  end if;
  if made is true then
    select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), m.role
      into nm, rl
      from public.memberships m join auth.users u on u.id = m.user_id
      where m.org_id = s.org_id and m.user_id = me;
    stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
    d := d || jsonb_build_object('reportAt', stamp,
      'certMade', jsonb_build_object('at', stamp, 'by', me, 'name', left(coalesce(nm, 'Someone'), 80),
                                     'role', rl, 'no', have));
    changed := true;
  end if;
  if changed then
    update public.sessions x set doc = d, last_modified = now() where x.user_id = holder and x.id = job;
  end if;
  return jsonb_build_object('certNo', have, 'at', stamp, 'doc', d);
end;
$$;
revoke all on function public.cert_stamp(uuid, text, uuid, text, boolean) from public, anon;
grant execute on function public.cert_stamp(uuid, text, uuid, text, boolean) to authenticated;
-- ================================================================ end V171

-- ================================================================ V171.1
-- The tester for a cloud-only job. KEEP IN STEP with supabase/v171-1-tester.sql (the
-- same, plus self-checks H1–H5). Kept in step by harness 113.
--
-- cert_tester(holder, job, org) — SECURITY DEFINER (it reads and writes what the
-- caller may not hold), checks as cert_stamp (V171) and raises, writing nothing:
--   patgo_certtester_signed_out / _bad / _gone / _moved / _not_allowed / _unlocked
--   (the same meanings), and _none: the engineer has no instrument saved to the
--   cloud that it could be (nothing to copy).
-- A job that already has its copy is returned as it is (never changed — V170 6A).
-- Otherwise: the instrument the job names (doc.instrumentId, the holder's live
-- 'instrument' record) → else the job's own instrumentSnapshot → else the holder's
-- tester in use ('settings_instrument' → its instrument) → else their only
-- instrument. ⚠ Never the caller's. The copy carries `at` = the job's lockedAt (as
-- the phone's start-up copy does), and `from` says which it was.
-- The write blanks the fingerprint (V92), so the holder's phones take it quietly.
create or replace function public.cert_tester(holder uuid, job text, org uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  d jsonb;
  inst jsonb;
  src text;
  iid text;
  n int;
begin
  if me is null then raise exception 'patgo_certtester_signed_out'; end if;
  if holder is null or job is null then raise exception 'patgo_certtester_bad'; end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted then raise exception 'patgo_certtester_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_certtester_moved'; end if;
  if s.org_id is null or coalesce(public.my_role(s.org_id), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_certtester_not_allowed';
  end if;
  d := s.doc;
  if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
    raise exception 'patgo_certtester_unlocked';
  end if;
  if jsonb_typeof(d -> 'tester') = 'object' then
    return jsonb_build_object('doc', d, 'from', 'job');
  end if;
  iid := case when jsonb_typeof(d -> 'instrumentId') = 'string' then nullif(d ->> 'instrumentId', '') end;
  if iid is not null then
    select r.doc into inst from public.records r
      where r.user_id = holder and r.kind = 'instrument' and r.id = iid and not r.deleted;
    if inst is not null then src := 'instrument'; end if;
    if inst is null and jsonb_typeof(d -> 'instrumentSnapshot') = 'object' then
      inst := d -> 'instrumentSnapshot'; src := 'snapshot';
    end if;
  else
    select r.doc ->> 'instrumentId' into iid from public.records r
      where r.user_id = holder and r.kind = 'settings' and r.id = 'settings_instrument' and not r.deleted;
    if nullif(iid, '') is not null then
      select r.doc into inst from public.records r
        where r.user_id = holder and r.kind = 'instrument' and r.id = iid and not r.deleted;
      if inst is not null then src := 'in use'; end if;
    end if;
    if inst is null then
      select count(*) into n from public.records r where r.user_id = holder and r.kind = 'instrument' and not r.deleted;
      if n = 1 then
        select r.doc into inst from public.records r where r.user_id = holder and r.kind = 'instrument' and not r.deleted;
        src := 'only';
      end if;
    end if;
  end if;
  if jsonb_typeof(inst) is distinct from 'object' then raise exception 'patgo_certtester_none'; end if;
  d := d || jsonb_build_object('tester', jsonb_build_object(
    'make',      case when jsonb_typeof(inst -> 'make') = 'string' then left(inst ->> 'make', 200) else '' end,
    'model',     case when jsonb_typeof(inst -> 'model') = 'string' then left(inst ->> 'model', 200) else '' end,
    'calDate',   case when jsonb_typeof(inst -> 'calDate') = 'string' then left(inst ->> 'calDate', 40) else '' end,
    'calCertNo', case when jsonb_typeof(inst -> 'calCertNo') = 'string' then left(inst ->> 'calCertNo', 200) else '' end,
    'calDue',    case when jsonb_typeof(inst -> 'calDue') = 'string' then left(inst ->> 'calDue', 40) else '' end,
    'at',        case when jsonb_typeof(d -> 'lockedAt') = 'string' then d ->> 'lockedAt'
                      else to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end));
  update public.sessions x set doc = d, last_modified = now() where x.user_id = holder and x.id = job;
  return jsonb_build_object('doc', d, 'from', src);
end;
$$;
revoke all on function public.cert_tester(uuid, text, uuid) from public, anon;
grant execute on function public.cert_tester(uuid, text, uuid) to authenticated;
-- ================================================================ end V171.1

-- ================================================================ V172
-- Recently deleted. KEEP IN STEP with supabase/v172-recently-deleted.sql (the
-- same, plus self-checks K1–K6). Kept in step by harness 114.
--
-- Round R83 (19 Nov, Peter): a job deleted from the cloud goes to Recently
-- deleted for 30 days (6B) — restorable by the Owner (10A), deletable for good
-- sooner by the Owner (11A); then gone for good with its photos (5A). Every
-- delete made from the Cloud tab or Cloud Storage goes this way, solo too (8A);
-- a phone's own "Delete job" is unchanged (9B). The Owner may delete anyone's job
-- in the business (V172 — a Team leader's or the Office's becomes a request the
-- Owner approves in V173).
--
-- HOW. bin_job copies the whole job (doc, fp) into job_bin, marks its photo rows
-- deleted (their FILES stay — nothing can delete them while it is binned), and
-- turns the job row into the ordinary deleted marker every phone already obeys
-- (deleted = true) — so every phone, of any version, takes it off (4A). The marker's
-- doc carries who deleted it (binnedBy / binnedRole / binnedAt) for the engineer's
-- "Removed by …" (O-e). Its trail stays in job_bin for good (doc emptied at the end).
--   ⚠ O-d: a phone that still had unsent work sends it as usual; bin_catch puts
--   it INTO the bin entry and keeps the row a marker (never live again by a push),
--   and bin_catch_photo does the same for a photo row. Nothing unsent is lost.
--   bin_restore puts the job row back live (doc and fp as kept) and its photo rows;
--   phones bring it down like any job from the cloud (O-g).
-- After 30 days (bin_purge, hourly) — or at once by bin_forget — the entry's doc
-- is emptied and its files listed for the bin-files Edge Function, which deletes
-- them with the service key (no signed-in person may delete another's files).

create table if not exists public.job_bin (
  n              bigint generated always as identity primary key,
  user_id        uuid not null,
  id             text not null,
  org_id         uuid,
  doc            jsonb,
  fp             text,
  last_modified  timestamptz,
  photos         jsonb not null default '[]'::jsonb,   -- [{"id": …, "path": …}]
  binned_at      timestamptz not null default now(),
  binned_by      uuid,
  binned_name    text not null default '',
  binned_role    text not null default '',
  purge_at       timestamptz not null default now() + interval '30 days',
  restored_at    timestamptz,
  restored_by    uuid,
  restored_name  text,
  gone_at        timestamptz,
  gone_by        uuid,
  files_left     boolean not null default false
);
-- One live entry per job (a job restored and deleted again gets a new line).
create unique index if not exists job_bin_live on public.job_bin (user_id, id)
  where restored_at is null and gone_at is null;
create index if not exists job_bin_org on public.job_bin (org_id) where restored_at is null and gone_at is null;
create index if not exists job_bin_files on public.job_bin (n) where files_left;
alter table public.job_bin enable row level security;
revoke all on public.job_bin from anon, authenticated;

-- Where the bin-files Edge Function lives (Peter fills it in once deployed —
-- the handoff says how). Empty = nothing is asked; the files wait, still counted.
create table if not exists public.bin_settings (
  id         integer primary key default 1 check (id = 1),
  files_url  text not null default ''
);
insert into public.bin_settings (id) values (1) on conflict (id) do nothing;
alter table public.bin_settings enable row level security;
revoke all on public.bin_settings from anon, authenticated;

-- Is (holder, job) in Recently deleted right now?
create or replace function public._bin_live(u uuid, j text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.job_bin b
                 where b.user_id = u and b.id = j and b.restored_at is null and b.gone_at is null)
$$;
revoke all on function public._bin_live(uuid, text) from public, anon, authenticated;

-- Who may restore or delete for good: the Owner of the entry's business — and in a
-- business of one that is its only person.
create or replace function public._bin_mine(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role(o) = 'owner', false)
$$;
revoke all on function public._bin_mine(uuid) from public, anon, authenticated;

-- The caller's name and role in a business, for the trail.
create or replace function public._bin_who(o uuid)
returns table (nm text, rl text) language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), m.role
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.org_id = o and m.user_id = auth.uid()
$$;
revoke all on function public._bin_who(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- the delete
-- bin_job(holder, job, org) — SECURITY DEFINER (it changes a job the caller may
-- not hold); refused (raise — nothing written):
--   patgo_bin_signed_out   nobody signed in
--   patgo_bin_bad          no job named
--   patgo_bin_gone         no such job, already deleted, or already in Recently deleted
--   patgo_bin_moved        the job is no longer in the business the caller was looking at
--   patgo_bin_not_allowed  someone else's job and not the Owner of its business; or your
--                          own and the cloud's delete rule (can_wipe) says no
-- (A locked plan is refused by plan_guard, as any change is.)
-- Answer: {"photos": n, "at": stamp}.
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
  update public.photos p set deleted = true, last_modified = now()
    where p.user_id = holder and p.session_id = job and not p.deleted;
  update public.sessions x
     set deleted = true, fp = null, last_modified = now(),
         doc = jsonb_build_object('binnedAt', stamp, 'binnedBy', left(coalesce(nm, 'Someone'), 80), 'binnedRole', coalesce(rl, ''))
   where x.user_id = holder and x.id = job;
  return jsonb_build_object('photos', jsonb_array_length(ph), 'at', stamp);
end;
$$;
revoke all on function public.bin_job(uuid, text, uuid) from public, anon;
grant execute on function public.bin_job(uuid, text, uuid) to authenticated;

-- ---------------------------------------------------------------- O-d: work sent late
-- A phone that held unsent work for a binned job sends it the usual way (an upsert).
-- It lands in the bin entry, and the row stays a marker: a push can never bring a
-- binned job back — only bin_restore can. ⚠ Named so it fires BEFORE
-- sessions_fp_guard and wipe_guard (same-event triggers run in name order).
create or replace function public.bin_catch()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.deleted and not new.deleted and public._bin_live(old.user_id, old.id) then
    update public.job_bin b set doc = new.doc, fp = new.fp, last_modified = new.last_modified
      where b.user_id = old.user_id and b.id = old.id and b.restored_at is null and b.gone_at is null;
    new.doc := old.doc;
    new.fp := old.fp;
    new.deleted := true;
  end if;
  return new;
end;
$$;
drop trigger if exists bin_catch on public.sessions;
create trigger bin_catch before update on public.sessions
  for each row execute function public.bin_catch();

-- The same for a photo row of a binned job (a photo taken before the job went,
-- sent after): kept in the entry, the row stays deleted, the file is kept.
create or replace function public.bin_catch_photo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.deleted and (tg_op = 'INSERT' or old.deleted)
     and public._bin_live(new.user_id, new.session_id) then
    update public.job_bin b
       set photos = b.photos || jsonb_build_array(jsonb_build_object('id', new.id, 'path', new.storage_path))
     where b.user_id = new.user_id and b.id = new.session_id and b.restored_at is null and b.gone_at is null
       and not exists (select 1 from jsonb_array_elements(b.photos) e where e ->> 'id' = new.id);
    new.deleted := true;
  end if;
  return new;
end;
$$;
drop trigger if exists bin_catch_photo on public.photos;
create trigger bin_catch_photo before insert or update on public.photos
  for each row execute function public.bin_catch_photo();

-- A binned job's photo files can't be deleted by anyone signed in (its own phone
-- included) — they go with the entry, by the Edge Function, or come back with it.
create or replace function public.photo_file_binned(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photos p
                 join public.job_bin b on b.user_id = p.user_id and b.id = p.session_id
                 where b.restored_at is null and b.gone_at is null
                   and p.storage_path in (name, regexp_replace(name, '_t\.jpg$', '.jpg')))
$$;
revoke all on function public.photo_file_binned(text) from public, anon;
grant execute on function public.photo_file_binned(text) to authenticated;
drop policy if exists "photo files in Recently deleted" on storage.objects;
create policy "photo files in Recently deleted" on storage.objects
  as restrictive for delete to authenticated
  using (bucket_id <> 'photos' or not (select public.photo_file_binned(name)));

-- ---------------------------------------------------------------- the list
-- Everything in Recently deleted that the caller may restore (the Owner of its
-- business). Newest first; at most 500.
create or replace function public.bin_list()
returns table (n bigint, user_id uuid, id text, org_id uuid, org_name text,
               site text, name text, job_date text, engineer text,
               items integer, fails integer, photos integer, cert_no text, locked boolean,
               binned_at timestamptz, binned_name text, binned_role text, by_you boolean,
               purge_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.n, b.user_id, b.id, b.org_id, coalesce(o.name, ''),
         coalesce(b.doc ->> 'site', ''), coalesce(b.doc ->> 'name', ''), coalesce(b.doc ->> 'date', ''),
         coalesce(nullif(btrim(m.name), ''), nullif(b.doc ->> 'engineer', ''), split_part(u.email, '@', 1), ''),
         public.job_item_count(b.doc),
         (select count(*)::integer from jsonb_array_elements(case when jsonb_typeof(b.doc -> 'items') = 'array' then b.doc -> 'items' else '[]'::jsonb end) e
           where e ->> 'result' = 'fail'),
         jsonb_array_length(b.photos), nullif(b.doc ->> 'certNo', ''), (b.doc -> 'locked') = 'true'::jsonb,
         b.binned_at, b.binned_name, b.binned_role, b.binned_by is not distinct from auth.uid(), b.purge_at
  from public.job_bin b
  left join public.organisations o on o.id = b.org_id
  left join public.memberships m on m.org_id = b.org_id and m.user_id = b.user_id
  left join auth.users u on u.id = b.user_id
  where b.restored_at is null and b.gone_at is null and auth.uid() is not null
    and public._bin_mine(b.org_id)
  order by b.binned_at desc, b.n desc
  limit 500
$$;
revoke all on function public.bin_list() from public, anon;
grant execute on function public.bin_list() to authenticated;

-- ---------------------------------------------------------------- restore (10A)
--   patgo_bin_signed_out / patgo_bin_gone (not in Recently deleted now) /
--   patgo_bin_not_allowed (not the Owner of its business)
-- The entry is closed FIRST, so bin_catch / bin_catch_photo let the rows back.
create or replace function public.bin_restore(entry bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  b record;
  nm text; rl text;
begin
  if me is null then raise exception 'patgo_bin_signed_out'; end if;
  select x.* into b from public.job_bin x where x.n = entry for update;
  if not found or b.restored_at is not null or b.gone_at is not null or b.doc is null then
    raise exception 'patgo_bin_gone';
  end if;
  if not public._bin_mine(b.org_id) then raise exception 'patgo_bin_not_allowed'; end if;
  select w.nm, w.rl into nm, rl from public._bin_who(b.org_id) w;
  update public.job_bin x set restored_at = now(), restored_by = me, restored_name = left(coalesce(nm, 'Someone'), 80)
    where x.n = entry;
  update public.sessions x set doc = b.doc, fp = b.fp, deleted = false,
         last_modified = coalesce(b.last_modified, now())
    where x.user_id = b.user_id and x.id = b.id;
  update public.photos p set deleted = false, last_modified = now()
    where p.user_id = b.user_id and p.session_id = b.id
      and p.id in (select e ->> 'id' from jsonb_array_elements(b.photos) e);
  return jsonb_build_object('user', b.user_id, 'id', b.id);
end;
$$;
revoke all on function public.bin_restore(bigint) from public, anon;
grant execute on function public.bin_restore(bigint) to authenticated;

-- ---------------------------------------------------------------- gone for good
-- The entry's job is emptied (its trail line is kept), its photo files listed for
-- the Edge Function; the job and photo rows stay as the deleted markers phones read.
create or replace function public._bin_empty(entry bigint, who uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.job_bin b
     set doc = null, fp = null, gone_at = now(), gone_by = who,
         files_left = jsonb_array_length(b.photos) > 0
   where b.n = entry and b.restored_at is null and b.gone_at is null
$$;
revoke all on function public._bin_empty(bigint, uuid) from public, anon, authenticated;

-- Ask the Edge Function to delete what is waiting (only if it is set up).
create or replace function public.bin_files_nudge()
returns text language plpgsql security definer set search_path = '' as $$
declare url text;
begin
  select s.files_url into url from public.bin_settings s where s.id = 1;
  if coalesce(url, '') !~ '^https://[^/]+/functions/v1/bin-files$' then return 'no address'; end if;
  if not exists (select 1 from public.job_bin b where b.files_left) then return 'nothing waiting'; end if;
  perform net.http_post(url := url, body := '{"from":"database"}'::jsonb,
                        headers := '{"content-type":"application/json"}'::jsonb);
  return 'asked';
end;
$$;
revoke all on function public.bin_files_nudge() from public, anon, authenticated;

-- 11A: the Owner deletes it for good now.
--   patgo_bin_signed_out / patgo_bin_gone / patgo_bin_not_allowed
create or replace function public.bin_forget(entry bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  b record;
begin
  if me is null then raise exception 'patgo_bin_signed_out'; end if;
  select x.* into b from public.job_bin x where x.n = entry for update;
  if not found or b.restored_at is not null or b.gone_at is not null then raise exception 'patgo_bin_gone'; end if;
  if not public._bin_mine(b.org_id) then raise exception 'patgo_bin_not_allowed'; end if;
  perform public._bin_empty(entry, me);
  begin
    perform public.bin_files_nudge();
  exception when others then null;   -- the hourly run asks again
  end;
  return jsonb_build_object('photos', jsonb_array_length(b.photos));
end;
$$;
revoke all on function public.bin_forget(bigint) from public, anon;
grant execute on function public.bin_forget(bigint) to authenticated;

-- After 30 days, by itself (hourly). Returns how many were emptied.
create or replace function public.bin_purge()
returns integer language plpgsql security definer set search_path = '' as $$
declare k bigint; c integer := 0;
begin
  for k in select b.n from public.job_bin b
           where b.restored_at is null and b.gone_at is null and b.purge_at <= now()
           order by b.n limit 1000 loop
    perform public._bin_empty(k, null);
    c := c + 1;
  end loop;
  begin
    perform public.bin_files_nudge();
  exception when others then null;
  end;
  return c;
end;
$$;
revoke all on function public.bin_purge() from public, anon, authenticated;
select cron.schedule('patgo-bin', '23 * * * *', 'select public.bin_purge()');

-- The Edge Function's two calls (service key only — never the app).
create or replace function public.bin_files_due()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('n', x.n, 'paths', x.paths) order by x.n), '[]'::jsonb)
  from (select b.n, (select coalesce(jsonb_agg(p), '[]'::jsonb) from (
               select e ->> 'path' as p from jsonb_array_elements(b.photos) e where coalesce(e ->> 'path', '') <> ''
               union all
               select regexp_replace(e ->> 'path', '\.jpg$', '_t.jpg') from jsonb_array_elements(b.photos) e
                 where coalesce(e ->> 'path', '') ~ '\.jpg$') q) as paths
        from public.job_bin b where b.files_left order by b.n limit 50) x
$$;
revoke all on function public.bin_files_due() from public, anon, authenticated;
grant execute on function public.bin_files_due() to service_role;

create or replace function public.bin_files_done(entries bigint[])
returns integer language sql volatile security definer set search_path = '' as $$
  with d as (update public.job_bin b set files_left = false
             where b.n = any(entries) and b.files_left returning 1)
  select count(*)::integer from d
$$;
revoke all on function public.bin_files_done(bigint[]) from public, anon, authenticated;
grant execute on function public.bin_files_done(bigint[]) to service_role;
-- ================================================================ end V172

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

-- ================================================================ V176
-- One shared client and site list per business. KEEP IN STEP with
-- supabase/v176-shared-lists.sql (the same, plus self-checks N1–N6). Kept in
-- step by harness 120.
--
-- Round R87 (16 Dec, Peter — 0A 1A 2A 3A 4A 5A 6A 7A, the defaults): the Owner, a
-- Team leader and the Office add, rename and remove; an Engineer only ADDS, by
-- starting a job somewhere new (1A); businesses with more than one person (2A —
-- the app offers it); the Owner ticks which of their own clients to share (3A);
-- everyone in the business reads and edits the site notes, with who and when (5A);
-- a leaver stops seeing the list at once — it was never theirs (6A); a rename
-- changes the list, never a job (7A).
-- HOW. One table, closed to the app: read and written only through the functions
-- below, each checking the caller's role in THAT business. The people's own lists
-- (records, kind client / site) are untouched. A list is "on" once it has a row:
-- an Engineer can't start one (Claude's call — until then New job works as V175).

create table if not exists public.business_places (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organisations(id) on delete cascade,
  kind        text not null check (kind in ('client','site')),
  client_id   uuid references public.business_places(id) on delete cascade,   -- a site's client (null: no client)
  name        text not null check (length(name) between 1 and 120),
  key         text not null,                                                  -- the name as compared (_place_key)
  notes       text not null default '' check (length(notes) <= 2400),
  notes_at    timestamptz,
  notes_by    uuid,
  notes_name  text not null default '',
  added_at    timestamptz not null default now(),
  added_by    uuid,
  added_name  text not null default '',
  check (kind = 'site' or client_id is null)
);
-- The same name in other capitals or spacing is the same place.
create unique index if not exists business_places_one on public.business_places
  (org_id, kind, coalesce(client_id, '00000000-0000-0000-0000-000000000000'::uuid), key);
create index if not exists business_places_client on public.business_places (client_id);
alter table public.business_places enable row level security;
revoke all on public.business_places from public, anon, authenticated;

create or replace function public._place_clean(t text)
returns text language sql immutable set search_path = '' as $$
  select btrim(left(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), 120))
$$;
create or replace function public._place_key(t text)
returns text language sql immutable set search_path = '' as $$
  select lower(public._place_clean(t))
$$;

-- Who is asking, checked once for every change. `manage`: the Owner, a Team leader
-- or the Office only. Refused (raise — nothing written):
--   patgo_place_signed_out, patgo_place_role, patgo_place_plan (the plan has ended)
create or replace function public._place_gate(o uuid, manage boolean)
returns text language plpgsql stable security definer set search_path = '' as $$
declare r text; nm text;
begin
  if auth.uid() is null then raise exception 'patgo_place_signed_out'; end if;
  r := public.my_role(o);
  if r is null or (manage and r not in ('owner','team_leader','office')) then
    raise exception 'patgo_place_role';
  end if;
  if not public.can_upload(o) then raise exception 'patgo_place_plan'; end if;
  select w.nm into nm from public._bin_who(o) w;
  return left(coalesce(nm, 'Someone'), 80);
end;
$$;

-- One entry in, or the one already there. `want` is the id the phone gave it while
-- it had no signal: used when it is free, so the phone's jobs keep their link.
create or replace function public._place_put(o uuid, k text, parent uuid, n text, want uuid, who text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; nm text := public._place_clean(n);
begin
  if nm = '' then raise exception 'patgo_place_bad'; end if;
  select p.id into rid from public.business_places p
    where p.org_id = o and p.kind = k and p.client_id is not distinct from parent and p.key = public._place_key(nm);
  if found then return rid; end if;
  if (select count(*) from public.business_places p where p.org_id = o) >= 5000 then
    raise exception 'patgo_place_full';
  end if;
  if want is null or exists (select 1 from public.business_places p where p.id = want) then want := gen_random_uuid(); end if;
  insert into public.business_places (id, org_id, kind, client_id, name, key, added_by, added_name)
    values (want, o, k, parent, nm, public._place_key(nm), auth.uid(), who)
    on conflict do nothing;
  -- two phones at once: whichever got there first
  select p.id into rid from public.business_places p
    where p.org_id = o and p.kind = k and p.client_id is not distinct from parent and p.key = public._place_key(nm);
  return rid;
end;
$$;

-- Add a client, a site under it, or a site with no client (1A: anyone in the
-- business; an Engineer only once the list is on). Answer: {"client": id, "site": id}.
create or replace function public.place_add(o uuid, client text, site text, cid uuid default null, sid uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c uuid; s uuid;
begin
  who := public._place_gate(o, false);
  if public.my_role(o) = 'engineer' and not exists (select 1 from public.business_places p where p.org_id = o) then
    raise exception 'patgo_place_off';
  end if;
  if public._place_clean(client) = '' and public._place_clean(site) = '' then raise exception 'patgo_place_bad'; end if;
  if public._place_clean(client) <> '' then c := public._place_put(o, 'client', null, client, cid, who); end if;
  if public._place_clean(site) <> '' then s := public._place_put(o, 'site', c, site, sid, who); end if;
  return jsonb_build_object('client', c, 'site', s);
end;
$$;

-- A site's notes (5A: anyone in the business). `was` is the note the writer was
-- looking at: if someone has changed it since, nothing is written and theirs comes
-- back ({"changed": true, …}) for the phone to keep both. Never a silent loss.
create or replace function public.place_notes(o uuid, place uuid, notes text, was text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_places; t text := btrim(coalesce(place_notes.notes, ''), E' \t\r\n');
begin
  who := public._place_gate(o, false);
  if length(t) > 2400 then raise exception 'patgo_place_long'; end if;
  select * into r from public.business_places p where p.id = place and p.org_id = o and p.kind = 'site' for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  if r.notes <> t then
    if r.notes <> btrim(coalesce(was, ''), E' \t\r\n') then
      return jsonb_build_object('changed', true, 'notes', r.notes, 'by', r.notes_name, 'at', r.notes_at);
    end if;
    update public.business_places p
       set notes = t, notes_at = clock_timestamp(), notes_by = auth.uid(), notes_name = who
     where p.id = place returning * into r;
  end if;
  return jsonb_build_object('changed', false, 'notes', r.notes, 'by', r.notes_name, 'at', r.notes_at);
end;
$$;

-- Rename, and (a site) put it under another client — null for none. Managers (1A).
-- No job is touched: each keeps the name it was tested under (7A).
create or replace function public.place_edit(o uuid, place uuid, name text, parent uuid default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r public.business_places; nm text := public._place_clean(place_edit.name);
begin
  perform public._place_gate(o, true);
  if nm = '' then raise exception 'patgo_place_bad'; end if;
  select * into r from public.business_places p where p.id = place and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  if r.kind = 'client' then parent := null;
  elsif parent is not null and not exists (select 1 from public.business_places p
      where p.id = parent and p.org_id = o and p.kind = 'client') then
    raise exception 'patgo_place_gone';
  end if;
  begin
    update public.business_places p set name = nm, key = public._place_key(nm), client_id = parent where p.id = place;
  exception when unique_violation then raise exception 'patgo_place_same';
  end;
  return true;
end;
$$;

-- Take one off the list — a client with its sites. Managers (1A). Never a job.
create or replace function public.place_remove(o uuid, place uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  perform public._place_gate(o, true);
  select count(*)::integer into n from public.business_places p where p.org_id = o and (p.id = place or p.client_id = place);
  delete from public.business_places p where p.org_id = o and p.id = place;
  if not found then raise exception 'patgo_place_gone'; end if;
  return n;
end;
$$;

-- 3A: the Owner shares the clients they ticked — [{"name", "sites": [{"name",
-- "notes"}]}], name '' for sites with no client. A copy: their own list is
-- untouched. One already there is kept; its notes are filled only if empty.
create or replace function public.places_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c jsonb; s jsonb; cid uuid; sid uuid; t text; n0 integer; n1 integer;
begin
  who := public._place_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) = 0 then raise exception 'patgo_place_bad'; end if;
  select count(*) into n0 from public.business_places p where p.org_id = o;
  for c in select * from jsonb_array_elements(list) loop
    cid := null;
    if public._place_clean(c ->> 'name') <> '' then
      cid := public._place_put(o, 'client', null, c ->> 'name', null, who);
    end if;
    if jsonb_typeof(c -> 'sites') = 'array' then
      for s in select * from jsonb_array_elements(c -> 'sites') loop
        continue when public._place_clean(s ->> 'name') = '';
        sid := public._place_put(o, 'site', cid, s ->> 'name', null, who);
        t := left(btrim(coalesce(s ->> 'notes', ''), E' \t\r\n'), 2400);
        if t <> '' then
          update public.business_places p
             set notes = t, notes_at = clock_timestamp(), notes_by = auth.uid(), notes_name = who
           where p.id = sid and p.notes = '';
        end if;
      end loop;
    end if;
  end loop;
  select count(*) into n1 from public.business_places p where p.org_id = o;
  return jsonb_build_object('added', n1 - n0);
end;
$$;

-- The phone's read: every list of a business I'm in, whole, as ONE value (a row
-- limit on the way out could never cut it short). o business, k c|s, c the site's
-- client, n name, t notes, b / a who last changed them and when.
create or replace function public.business_places()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'o', p.org_id, 'id', p.id, 'k', left(p.kind, 1), 'c', p.client_id, 'n', p.name,
           't', nullif(p.notes, ''), 'b', nullif(p.notes_name, ''), 'a', p.notes_at))
         order by p.org_id, p.key, p.id), '[]'::jsonb)
  from public.business_places p
  join public.memberships m on m.org_id = p.org_id and m.user_id = auth.uid()
$$;

revoke all on function public._place_clean(text), public._place_key(text), public._place_gate(uuid, boolean),
  public._place_put(uuid, text, uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.place_add(uuid, text, text, uuid, uuid), public.place_notes(uuid, uuid, text, text),
  public.place_edit(uuid, uuid, text, uuid), public.place_remove(uuid, uuid), public.places_share(uuid, jsonb),
  public.business_places() from public, anon;
grant execute on function public.place_add(uuid, text, text, uuid, uuid), public.place_notes(uuid, uuid, text, text),
  public.place_edit(uuid, uuid, text, uuid), public.place_remove(uuid, uuid), public.places_share(uuid, jsonb),
  public.business_places() to authenticated;
-- ================================================================ end V176

-- ================================================================ V177
-- A business's shared setup: Quick Pick presets, fail reasons, multi-picks. KEEP IN
-- STEP with supabase/v177-shared-setup.sql (the same, plus self-checks P1–P6). Kept
-- in step by harness 121.
--
-- Round R88 (16 Dec, Peter — 0A 1C 2A 3A 4A 5A 6B 7B 8A): the Owner, a Team leader
-- and the Office change them (3A); the Owner shares copies of their own (4A); one
-- preset is the business's usual (5A).
-- HOW. One table, closed to the app: read and written only through the functions
-- below, each checking the caller's role in THAT business (V176's _place_gate). The
-- people's own (records) are untouched. Each kind is "on" once it has a row. `rev`
-- counts the changes to a row: a save names the one it was looking at, and one made
-- over somebody else's newer change writes nothing and gets theirs back.

create table if not exists public.business_kit (
  id          uuid primary key default gen_random_uuid(),
  seq         bigint generated always as identity,                            -- the order they were added
  org_id      uuid not null references public.organisations(id) on delete cascade,
  kind        text not null check (kind in ('preset','fails','multi')),
  name        text not null default '' check (length(name) <= 60),
  key         text not null default '',                                       -- the name as compared (_place_key)
  doc         jsonb not null,
  usual       boolean not null default false check (kind = 'preset' or not usual),
  rev         integer not null default 1,
  changed_at  timestamptz not null default now(),
  changed_by  uuid,
  changed_name text not null default ''
);
create index if not exists business_kit_org on public.business_kit (org_id);
-- One preset of a name, one list of fail reasons, one usual preset — per business.
create unique index if not exists business_kit_preset on public.business_kit (org_id, key) where kind = 'preset';
create unique index if not exists business_kit_fails on public.business_kit (org_id) where kind = 'fails';
create unique index if not exists business_kit_usual on public.business_kit (org_id) where usual;
alter table public.business_kit enable row level security;
revoke all on public.business_kit from public, anon, authenticated;

-- A list of words, tidied: trimmed, blanks out, `most` at the top end; `once`: the
-- same word in other capitals only once (a multi-pick may repeat — Lead, PC, Lead).
create or replace function public._kit_words(v jsonb, most integer, once boolean)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare e jsonb; w text; seen text[] := '{}'; out jsonb := '[]'::jsonb;
begin
  if v is null or jsonb_typeof(v) <> 'array' then return out; end if;
  for e in select * from jsonb_array_elements(v) loop
    exit when jsonb_array_length(out) >= most;
    continue when jsonb_typeof(e) <> 'string';
    w := btrim(left(public._place_clean(e #>> '{}'), 100));
    continue when w = '' or (once and lower(w) = any(seen));
    seen := seen || lower(w);
    out := out || to_jsonb(w);
  end loop;
  return out;
end;
$$;

-- What a row may hold, and nothing else. Null: nothing usable in it.
create or replace function public._kit_doc(k text, d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare l jsonb; t jsonb := '{}'::jsonb; r text; q text;
begin
  if k is null or k not in ('preset','fails','multi') or d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  if k = 'fails' then
    l := public._kit_words(d -> 'reasons', 6, true);
    if jsonb_array_length(l) = 0 then return null; end if;
    for r in select * from jsonb_array_elements_text(l) loop
      q := d -> 'tags' ->> r;
      if q in ('earth','insulation','leakage') then t := t || jsonb_build_object(r, q); end if;   -- absent = visual
    end loop;
    return jsonb_build_object('reasons', l, 'tags', t);
  end if;
  l := public._kit_words(d -> 'items', case when k = 'preset' then 9 else 40 end, k = 'preset');
  if jsonb_array_length(l) = 0 then return null; end if;
  if k = 'multi' and (d ->> 'qp') in ('1','2','3') then
    return jsonb_build_object('items', l, 'qp', (d ->> 'qp')::integer);
  end if;
  return jsonb_build_object('items', l);
end;
$$;

-- One row as the phone reads it: o business, id, k p|f|m, n name, d what it holds,
-- u usual, r its count of changes, b / a who last changed it and when.
create or replace function public._kit_row(r public.business_kit)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('o', r.org_id, 'id', r.id, 'k', left(r.kind, 1), 'n', nullif(r.name, ''),
    'd', r.doc, 'u', case when r.usual then true end, 'r', r.rev, 'b', nullif(r.changed_name, ''), 'a', r.changed_at))
$$;

-- A new row. Refused: patgo_kit_bad (nothing in it), _same (that preset name is
-- taken), _full (30 presets, 6 multi-picks).
create or replace function public._kit_put(o uuid, k text, n text, d jsonb, who text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare nm text := btrim(left(public._place_clean(n), 60)); body jsonb := public._kit_doc(k, d); c integer; rid uuid;
begin
  if k not in ('preset','fails','multi') or body is null or (k = 'preset' and nm = '') then raise exception 'patgo_kit_bad'; end if;
  if k = 'fails' then nm := ''; end if;
  select count(*) into c from public.business_kit x where x.org_id = o and x.kind = k;
  if c >= (case k when 'preset' then 30 when 'multi' then 6 else 1 end) then raise exception 'patgo_kit_full'; end if;
  begin
    insert into public.business_kit (org_id, kind, name, key, doc, usual, changed_by, changed_name)
      values (o, k, nm, public._place_key(nm), body,
        k = 'preset' and not exists (select 1 from public.business_kit x where x.org_id = o and x.usual), auth.uid(), who)
      returning id into rid;
  exception when unique_violation then raise exception 'patgo_kit_same';
  end;
  return rid;
end;
$$;

-- One change to a business's setup at a time.
create or replace function public._kit_gate(o uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare who text := public._place_gate(o, true);
begin
  perform pg_advisory_xact_lock(hashtextextended('patgo_kit:' || o::text, 0));
  return who;
end;
$$;

-- A Quick Pick tile holds one multi-pick: the latest to ask for it has it.
create or replace function public._kit_tile(o uuid, entry uuid, who text)
returns void language sql volatile security definer set search_path = '' as $$
  update public.business_kit x
     set doc = x.doc - 'qp', rev = x.rev + 1, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
   where x.org_id = o and x.kind = 'multi' and x.id <> entry
     and x.doc -> 'qp' = (select y.doc -> 'qp' from public.business_kit y where y.id = entry)
$$;

-- Add (entry null) or change one. `was`: the rev the writer was looking at. Answer:
-- {"id", "changed": false}, or {"changed": true, "row": theirs} with nothing written.
create or replace function public.kit_save(o uuid, entry uuid, kind text, name text, doc jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_kit; nm text; body jsonb; rid uuid;
begin
  who := public._kit_gate(o);
  if entry is null then
    if kit_save.kind = 'fails' then
      select * into r from public.business_kit x where x.org_id = o and x.kind = 'fails';
      if found then return jsonb_build_object('changed', true, 'row', public._kit_row(r)); end if;
    end if;
    rid := public._kit_put(o, kit_save.kind, kit_save.name, kit_save.doc, who);
    if kit_save.kind = 'multi' then perform public._kit_tile(o, rid, who); end if;
    return jsonb_build_object('changed', false, 'id', rid);
  end if;
  select * into r from public.business_kit x where x.id = entry and x.org_id = o for update;
  if not found then raise exception 'patgo_kit_gone'; end if;
  if r.rev is distinct from was then return jsonb_build_object('changed', true, 'row', public._kit_row(r)); end if;
  nm := case when r.kind = 'fails' then '' else btrim(left(public._place_clean(kit_save.name), 60)) end;
  body := public._kit_doc(r.kind, kit_save.doc);
  if body is null or (r.kind = 'preset' and nm = '') then raise exception 'patgo_kit_bad'; end if;
  begin
    update public.business_kit x set name = nm, key = public._place_key(nm), doc = body, rev = x.rev + 1,
        changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
      where x.id = entry;
  exception when unique_violation then raise exception 'patgo_kit_same';
  end;
  if r.kind = 'multi' then perform public._kit_tile(o, entry, who); end if;
  return jsonb_build_object('changed', false, 'id', entry);
end;
$$;

-- 5A: the preset a job opens on.
create or replace function public.kit_usual(o uuid, entry uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._kit_gate(o);
  if not exists (select 1 from public.business_kit x where x.id = entry and x.org_id = o and x.kind = 'preset') then
    raise exception 'patgo_kit_gone';
  end if;
  update public.business_kit x set usual = false where x.org_id = o and x.usual and x.id <> entry;
  update public.business_kit x set usual = true where x.id = entry and not x.usual;
  return true;
end;
$$;

-- Take one off. The usual preset gone: the oldest left is the usual.
create or replace function public.kit_remove(o uuid, entry uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r public.business_kit;
begin
  perform public._kit_gate(o);
  delete from public.business_kit x where x.id = entry and x.org_id = o returning * into r;
  if not found then raise exception 'patgo_kit_gone'; end if;
  if r.usual then
    update public.business_kit x set usual = true
     where x.id = (select y.id from public.business_kit y where y.org_id = o and y.kind = 'preset' order by y.seq limit 1);
  end if;
  return true;
end;
$$;

-- 4A: the Owner shares copies of their own — [{"kind", "name", "doc"}]. One already
-- there (a preset of that name, the fail reasons, the same multi-pick) is kept as it is.
create or replace function public.kit_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; e jsonb; k text; d jsonb; n integer := 0;
begin
  who := public._kit_gate(o);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) = 0 then raise exception 'patgo_kit_bad'; end if;
  for e in select * from jsonb_array_elements(list) loop
    k := e ->> 'kind';
    d := public._kit_doc(k, e -> 'doc');
    continue when d is null or (k = 'preset' and public._place_clean(e ->> 'name') = '');
    continue when exists (select 1 from public.business_kit x where x.org_id = o and x.kind = k and (k = 'fails'
      or (k = 'preset' and x.key = public._place_key(left(public._place_clean(e ->> 'name'), 60)))
      or (k = 'multi' and x.doc -> 'items' = d -> 'items')));
    if k = 'multi' and exists (select 1 from public.business_kit x where x.org_id = o and x.kind = 'multi' and x.doc -> 'qp' = d -> 'qp') then
      d := d - 'qp';   -- that tile is taken: shared, not on Quick Pick
    end if;
    perform public._kit_put(o, k, e ->> 'name', d, who);
    n := n + 1;
  end loop;
  return jsonb_build_object('added', n);
end;
$$;

-- The phone's read: the setup of every business I'm in, as ONE value. `have` is the
-- stamp of what the phone holds: the same → {"same": true} and nothing is sent again.
create or replace function public.business_kit(have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; s text;
begin
  select coalesce(jsonb_agg(public._kit_row(x) order by x.org_id, x.seq), '[]'::jsonb) into rows
    from public.business_kit x join public.memberships m on m.org_id = x.org_id and m.user_id = auth.uid();
  s := md5(rows::text);
  if s = have then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', s, 'rows', rows);
end;
$$;

revoke all on function public._kit_words(jsonb, integer, boolean), public._kit_doc(text, jsonb), public._kit_row(public.business_kit),
  public._kit_put(uuid, text, text, jsonb, text), public._kit_gate(uuid), public._kit_tile(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.kit_save(uuid, uuid, text, text, jsonb, integer), public.kit_usual(uuid, uuid),
  public.kit_remove(uuid, uuid), public.kit_share(uuid, jsonb), public.business_kit(text) from public, anon;
grant execute on function public.kit_save(uuid, uuid, text, text, jsonb, integer), public.kit_usual(uuid, uuid),
  public.kit_remove(uuid, uuid), public.kit_share(uuid, jsonb), public.business_kit(text) to authenticated;
-- ================================================================ end V177

-- ================================================================ V178
-- A business's shared descriptions list. KEEP IN STEP with
-- supabase/v178-shared-descriptions.sql (the same, plus self-checks Q1–Q6). Kept in
-- step by harness 122.
--
-- Round R88 (16 Dec, Peter — 1C 3A 4A 8A, 9 with NO approval step): the Owner shares
-- their list; from then on anything new typed on the business's jobs goes straight on
-- it for everyone; the Owner, a Team leader and the Office fix a spelling or take one
-- off; a phone downloads only what changed since it last looked.
-- HOW. One table, closed to the app: read and written only through the functions
-- below, each checking the caller's role in THAT business (V176's _place_gate).
-- `n` is the change number: every change takes the business's next one, so "newer
-- than the last I have" is everything a phone is missing. ⚠ Numbers are handed out
-- under one lock per business (_word_gate), held to the end of the change — without
-- it a higher number could be seen before a lower one, and that one never sent.
-- One taken off stays as a marker (gone), or phones would never hear of it; one
-- RESPELLED also remembers what it became (fixed_to), so the old spelling, typed
-- again or sent late by a phone with no signal, doesn't come back.
-- The people's own lists (records) are untouched, and no job is ever changed.

create table if not exists public.business_words (
  org_id       uuid not null references public.organisations(id) on delete cascade,
  key          text not null check (key <> ''),                                -- the words as compared (_word_key)
  name         text not null check (length(name) between 1 and 100),
  n            bigint not null,
  gone         boolean not null default false,
  fixed_to     text not null default '' check (gone or fixed_to = ''),
  changed_at   timestamptz not null default now(),
  changed_by   uuid,
  changed_name text not null default '',
  primary key (org_id, key)
);
create index if not exists business_words_newer on public.business_words (org_id, n);
alter table public.business_words enable row level security;
revoke all on public.business_words from public, anon, authenticated;

-- A description tidied, '' for nothing usable. ⚠ Longer than 100 is refused, not cut.
create or replace function public._word_clean(t text)
returns text language sql immutable set search_path = '' as $$
  select case when length(w) > 100 then '' else w end
    from (select btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')) as w) x
$$;
create or replace function public._word_key(t text)
returns text language sql immutable set search_path = '' as $$
  select lower(public._word_clean(t))
$$;

-- Who is asking (V176's refusals: patgo_place_signed_out / _role / _plan), and one
-- change to a business's list at a time.
create or replace function public._word_gate(o uuid, manage boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare who text := public._place_gate(o, manage);
begin
  perform pg_advisory_xact_lock(hashtextextended('patgo_words:' || o::text, 0));
  return who;
end;
$$;

create or replace function public._word_next(o uuid)
returns bigint language sql volatile security definer set search_path = '' as $$
  select coalesce(max(x.n), 0) + 1 from public.business_words x where x.org_id = o
$$;

-- Words in, at change number `num`: new, or back after being taken off. A spelling
-- that was fixed comes back only when `again`. Already there: kept as it is. Answer:
-- how many went on. Refused: patgo_word_full (5,000 on the list).
create or replace function public._word_put(o uuid, list jsonb, num bigint, again boolean, who text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare c integer;
begin
  with w as (
    select distinct on (public._word_key(e #>> '{}')) public._word_key(e #>> '{}') as k, public._word_clean(e #>> '{}') as nm
      from jsonb_array_elements(list) with ordinality t(e, i)
     where jsonb_typeof(e) = 'string' and public._word_clean(e #>> '{}') <> ''
     order by public._word_key(e #>> '{}'), i
  )
  insert into public.business_words as x (org_id, key, name, n, changed_at, changed_by, changed_name)
    select o, w.k, w.nm, num, clock_timestamp(), auth.uid(), who from w
    on conflict (org_id, key) do update
      set name = excluded.name, n = excluded.n, gone = false, fixed_to = '', changed_at = excluded.changed_at,
          changed_by = excluded.changed_by, changed_name = excluded.changed_name
      where x.gone and (again or x.fixed_to = '');
  get diagnostics c = row_count;
  if (select count(*) from public.business_words x where x.org_id = o and not x.gone) > 5000 then
    raise exception 'patgo_word_full';
  end if;
  return c;
end;
$$;

-- What a phone typed on the business's jobs (anyone in it; no approval — 9), or what
-- someone who manages the list adds by hand (`again`: even a spelling fixed before).
-- 200 at a time. patgo_word_off: nothing is shared — only the Owner starts a list, so
-- nobody's suggestions ever shrink to one word. Answer: {"added", "fixed": [[old key,
-- what it became]]} — the ones that stay off.
create or replace function public.words_add(o uuid, list jsonb, again boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c integer; f jsonb;
begin
  who := public._word_gate(o, coalesce(again, false));
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) not between 1 and 200 then raise exception 'patgo_word_bad'; end if;
  if not exists (select 1 from public.business_words x where x.org_id = o and not x.gone) then raise exception 'patgo_word_off'; end if;
  c := public._word_put(o, list, public._word_next(o), coalesce(again, false), who);
  select coalesce(jsonb_agg(distinct jsonb_build_array(x.key, x.fixed_to)), '[]'::jsonb) into f
    from jsonb_array_elements(list) e
    join public.business_words x on x.org_id = o and x.key = public._word_key(e #>> '{}') and x.gone
   where jsonb_typeof(e) = 'string';
  return jsonb_build_object('added', c, 'fixed', f);
end;
$$;

-- Fix a spelling (3A). The right one already there: the wrong one just goes.
create or replace function public.words_fix(o uuid, old text, new text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare who text; num bigint; ok text := public._word_key(old); nk text := public._word_key(new); nm text := public._word_clean(new);
begin
  who := public._word_gate(o, true);
  if nm = '' then raise exception 'patgo_word_bad'; end if;
  perform 1 from public.business_words x where x.org_id = o and x.key = ok and not x.gone;
  if not found then raise exception 'patgo_word_gone'; end if;
  num := public._word_next(o);
  if ok = nk then   -- the same words, other capitals
    update public.business_words x set name = nm, n = num, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
      where x.org_id = o and x.key = ok;
    return true;
  end if;
  perform public._word_put(o, jsonb_build_array(nm), num, true, who);
  select x.name into nm from public.business_words x where x.org_id = o and x.key = nk;   -- as the list spells it
  update public.business_words x set gone = true, fixed_to = nm, n = num, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
    where x.org_id = o and x.key = ok;
  -- what had been fixed to the old spelling now leads to the new one
  update public.business_words x set fixed_to = nm, n = num where x.org_id = o and x.gone and x.fixed_to <> '' and public._word_key(x.fixed_to) = ok;
  return true;
end;
$$;

-- Take one off (3A). Typed again on a job, it comes back: nothing is refused.
create or replace function public.words_remove(o uuid, old text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare who text;
begin
  who := public._word_gate(o, true);
  update public.business_words x set gone = true, fixed_to = '', n = public._word_next(o), changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
    where x.org_id = o and x.key = public._word_key(old) and not x.gone;
  if not found then raise exception 'patgo_word_gone'; end if;
  return true;
end;
$$;

-- The Owner shares a copy of their list (4A) …
create or replace function public.words_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c integer;
begin
  who := public._word_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) not between 1 and 5000 then raise exception 'patgo_word_bad'; end if;
  c := public._word_put(o, list, public._word_next(o), false, who);
  if not exists (select 1 from public.business_words x where x.org_id = o and not x.gone) then raise exception 'patgo_word_bad'; end if;
  return jsonb_build_object('added', c);
end;
$$;

-- … and stops sharing: everyone is back on their own.
create or replace function public.words_stop(o uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare who text; c integer; num bigint;
begin
  who := public._word_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  num := public._word_next(o);
  update public.business_words x set gone = true, fixed_to = '', n = num, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
    where x.org_id = o and not x.gone;
  get diagnostics c = row_count;
  return c;
end;
$$;

-- The phone's read, as ONE value: {"<business>": {"n": last change number, "all":
-- true, "rows": [[key, words] | [key, null] | [key, null, what it became]]}} for each
-- business with something this phone hasn't got. `have`: {"<business>": the last
-- number it holds}. Nothing held, or a number this list never reached → the whole list
-- ("all": take it in place of what you have), and only then.
create or replace function public.business_words(have jsonb default '{}')
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.org_id, jsonb_strip_nulls(jsonb_build_object('n', t.top, 'all', case when t.had = 0 then true end,
      'rows', (select coalesce(jsonb_agg(case when not x.gone then jsonb_build_array(x.key, x.name)
            when x.fixed_to = '' then jsonb_build_array(x.key, null) else jsonb_build_array(x.key, null, x.fixed_to) end order by x.n, x.key), '[]'::jsonb)
          from public.business_words x where x.org_id = t.org_id and x.n > t.had and (t.had > 0 or not x.gone or x.fixed_to <> ''))))), '{}'::jsonb)
    from (select s.org_id, s.top, case when s.h > s.top then 0 else s.h end as had
      from (select m.org_id, (select max(x.n) from public.business_words x where x.org_id = m.org_id) as top,
            case when jsonb_typeof(have -> m.org_id::text) = 'number' and (have ->> m.org_id::text) ~ '^[0-9]{1,15}$'
              then (have ->> m.org_id::text)::bigint else 0 end as h
          from public.memberships m where m.user_id = auth.uid()) s
      where s.top is not null) t
    where t.had < t.top
$$;

revoke all on function public._word_clean(text), public._word_key(text), public._word_gate(uuid, boolean), public._word_next(uuid),
  public._word_put(uuid, jsonb, bigint, boolean, text) from public, anon, authenticated;
revoke all on function public.words_add(uuid, jsonb, boolean), public.words_fix(uuid, text, text), public.words_remove(uuid, text),
  public.words_share(uuid, jsonb), public.words_stop(uuid), public.business_words(jsonb) from public, anon;
grant execute on function public.words_add(uuid, jsonb, boolean), public.words_fix(uuid, text, text), public.words_remove(uuid, text),
  public.words_share(uuid, jsonb), public.words_stop(uuid), public.business_words(jsonb) to authenticated;
-- ================================================================ end V178

-- ================================================================ V179
-- A business's rules: what its jobs ask for. KEEP IN STEP with
-- supabase/v179-business-rules.sql (the same, plus self-checks R1–R6). Kept in step
-- by harness 123.
--
-- Round R89 (16 Dec, Peter — 1A 2A 3A 4A 5A 6A 7A 8A): the Owner, a Team leader and
-- the Office set them (8A); readings have one switch to turn off (2A).
-- HOW. One row per business, closed to the app: read and written only through the two
-- functions below, the write checking the caller's role in THAT business (V176's
-- _place_gate). The database only keeps the rules: the phone asks, and can always carry
-- on (1A), so no job or item is ever refused for one. `rev` counts the changes: a save
-- names the one it was looking at, and one made over somebody else's newer change
-- writes nothing and gets theirs back.

create table if not exists public.business_rules (
  org_id       uuid primary key references public.organisations(id) on delete cascade,
  doc          jsonb not null,
  rev          integer not null default 1,
  changed_at   timestamptz not null default now(),
  changed_by   uuid,
  changed_name text not null default ''
);
alter table public.business_rules enable row level security;
revoke all on public.business_rules from public, anon, authenticated;

-- What a row may hold, and nothing else: every key, each in its own shape. Null: not
-- an object. `need` keeps its ticks while readings are off, for the next time.
create or replace function public._rules_doc(d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare need jsonb; e text := d ->> 'earth';
begin
  if d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  select coalesce(jsonb_agg(k order by i), '[]'::jsonb) into need
    from unnest(array['earth','insulation','leakage','polarity']) with ordinality t(k, i)
   where jsonb_typeof(d -> 'need') = 'array' and (d -> 'need') ? k;
  if e is null or e !~ '^0\.[0-9]{1,2}$' or e::numeric not between 0.10 and 0.50 then e := '0.15'; end if;
  return jsonb_build_object(
    'readings', coalesce(d -> 'readings' = 'true'::jsonb, false),
    'need',     need,
    'blank',    coalesce(d -> 'blank' = 'true'::jsonb, false),
    'earth',    to_char(e::numeric, 'FM0.00'),
    'photo',    coalesce(d -> 'photo' = 'true'::jsonb, false),
    'reason',   coalesce(d -> 'reason' = 'true'::jsonb, false),
    'place',    coalesce(d -> 'place' = 'true'::jsonb, false));
end;
$$;

-- The row as the phone reads it: o business, d the rules, r its count of changes,
-- b / a who last changed it and when.
create or replace function public._rules_row(r public.business_rules)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('o', r.org_id, 'd', r.doc, 'r', r.rev,
    'b', nullif(r.changed_name, ''), 'a', r.changed_at))
$$;

-- Set them. `was`: the rev the writer was looking at (null: none yet). Answer:
-- {"changed": false, "row"}, or {"changed": true, "row": theirs} with nothing written.
create or replace function public.rules_save(o uuid, doc jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_rules; body jsonb;
begin
  who := public._place_gate(o, true);
  perform pg_advisory_xact_lock(hashtextextended('patgo_rules:' || o::text, 0));   -- one change at a time
  body := public._rules_doc(rules_save.doc);
  if body is null then raise exception 'patgo_rules_bad'; end if;
  select * into r from public.business_rules x where x.org_id = o;
  if r.rev is distinct from was then
    return jsonb_build_object('changed', true, 'row', case when r.org_id is null then null else public._rules_row(r) end);
  end if;
  insert into public.business_rules as x (org_id, doc, changed_at, changed_by, changed_name)
    values (o, body, clock_timestamp(), auth.uid(), who)
    on conflict (org_id) do update set doc = excluded.doc, rev = x.rev + 1,
      changed_at = excluded.changed_at, changed_by = excluded.changed_by, changed_name = excluded.changed_name
    returning * into r;
  return jsonb_build_object('changed', false, 'row', public._rules_row(r));
end;
$$;

-- The phone's read: the rules of every business I'm in, as ONE value. `have` is the
-- stamp of what the phone holds: the same → {"same": true} and nothing is sent again.
create or replace function public.business_rules(have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; s text;
begin
  select coalesce(jsonb_agg(public._rules_row(x) order by x.org_id), '[]'::jsonb) into rows
    from public.business_rules x join public.memberships m on m.org_id = x.org_id and m.user_id = auth.uid();
  s := md5(rows::text);
  if s = have then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', s, 'rows', rows);
end;
$$;

revoke all on function public._rules_doc(jsonb), public._rules_row(public.business_rules) from public, anon, authenticated;
revoke all on function public.rules_save(uuid, jsonb, integer), public.business_rules(text) from public, anon;
grant execute on function public.rules_save(uuid, jsonb, integer), public.business_rules(text) to authenticated;
-- ================================================================ end V179

-- ================================================================ V180
-- The paid seat rule (R90 — Peter, 17 Dec: 8C 9A 10A). You can only start work for a
-- business that's paying. Someone with a paid seat (Engineer or Team leader) whose own
-- business is just them, and isn't paid for — a free trial doesn't count — works for
-- the business that has the seat: their own business is "put aside".
--
--   • Their main business is one they have a seat in, and can't be changed back.
--   • A NEW job for the business put aside is refused. Jobs already there carry on.
--   • It follows the plan by itself: subscribed → back; ended → aside again.
--   • Nothing is moved or deleted, and nobody else can see the business put aside.
--
-- Never put aside: a business with other people in it; a paid or free (comped) one;
-- anyone's who is only Office elsewhere (Office is not a paid seat — 9A).

-- When this membership became a paid seat (null: it isn't one). Jobs from before it
-- are never refused.
alter table public.memberships add column if not exists seat_since timestamptz;
update public.memberships set seat_since = now() where seat_since is null and public.paid_role(role);

create or replace function public.seat_since_set()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.paid_role(new.role) then
    new.seat_since := null;
  elsif tg_op = 'INSERT' then
    new.seat_since := coalesce(new.seat_since, now());
  elsif not public.paid_role(old.role) then
    new.seat_since := now();
  end if;
  return new;
end;
$$;
drop trigger if exists seat_since_set on public.memberships;
create trigger seat_since_set before insert or update of role on public.memberships
  for each row execute function public.seat_since_set();

-- The business someone has a paid seat in: their main one if it is one, else the first.
create or replace function public._seat_org(u uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.org_id from public.memberships m
  where m.user_id = u and public.paid_role(m.role)
  order by m.is_default desc, m.created_at, m.org_id limit 1
$$;

-- Is business o, which u owns, put aside?
create or replace function public._own_aside(o uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.role = 'owner' and x.plan not in ('active', 'comped')
           and public.org_size(o) = 1 and public._seat_org(u) is not null
    from public.memberships m join public.organisations x on x.id = m.org_id
    where m.org_id = o and m.user_id = u), false)
$$;

-- The main business moves off one that's put aside.
create or replace function public._main_to_seat(u uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare cur uuid := public.default_org(u); tgt uuid;
begin
  if cur is null or not public._own_aside(cur, u) then return; end if;
  tgt := public._seat_org(u);
  update public.memberships set is_default = false where user_id = u and org_id = cur;
  update public.memberships set is_default = true where user_id = u and org_id = tgt;
end;
$$;

-- One main business at a time: choosing one lets go of the other first.
create or replace function public.main_only_one()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.memberships set is_default = false
  where user_id = new.user_id and is_default and org_id <> new.org_id;
  return new;
end;
$$;
drop trigger if exists main_only_one on public.memberships;
create trigger main_only_one before insert or update of is_default on public.memberships
  for each row when (new.is_default) execute function public.main_only_one();

-- However someone joins, leaves, changes role or changes main, the rule holds after it.
create or replace function public.main_follows_seat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid := coalesce(new.user_id, old.user_id); o uuid := coalesce(new.org_id, old.org_id); x uuid;
begin
  if tg_op = 'DELETE' and old.is_default and public.default_org(who) is null then
    select m.org_id into x from public.memberships m where m.user_id = who
    order by (m.role = 'owner') desc, (m.role = 'office'), m.created_at, m.org_id limit 1;
    if x is not null then update public.memberships set is_default = true where user_id = who and org_id = x; end if;
  end if;
  perform public._main_to_seat(who);
  -- the last other person out of a business: its owner may have a seat elsewhere
  if tg_op = 'DELETE' then
    for x in select m.user_id from public.memberships m where m.org_id = o and m.role = 'owner' and m.user_id <> who loop
      perform public._main_to_seat(x);
    end loop;
  end if;
  return null;
end;
$$;
drop trigger if exists main_follows_seat on public.memberships;
create trigger main_follows_seat after insert or delete or update of role, is_default on public.memberships
  for each row execute function public.main_follows_seat();

-- Their own plan ends → their own business is put aside from that moment.
create or replace function public.main_follows_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select m.user_id from public.memberships m where m.org_id = new.id and m.role = 'owner' loop
    perform public._main_to_seat(x);
  end loop;
  return null;
end;
$$;
drop trigger if exists main_follows_plan on public.organisations;
create trigger main_follows_plan after update of plan on public.organisations
  for each row when (new.plan is distinct from old.plan) execute function public.main_follows_plan();

-- Make main: refused in words the phone knows (V159's, + the business put aside).
create or replace function public.set_main_business(o uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.my_role(o) is null then raise exception 'patgo_not_allowed'; end if;
  if public.my_role(o) = 'office' then raise exception 'patgo_main_office'; end if;
  if public._own_aside(o, auth.uid()) then raise exception 'patgo_main_aside'; end if;
  update public.memberships set is_default = false where user_id = auth.uid() and is_default and org_id <> o;
  update public.memberships set is_default = true where user_id = auth.uid() and org_id = o and not is_default;
  return true;
end;
$$;

-- A new job for a business put aside. "New" = the cloud hasn't got it AND it is dated
-- after the seat began (or the plan ended), with a day to spare: a phone with no signal
-- may not have heard yet, and work done in good faith is never turned away.
-- ⚠ The refusal carries V143's word, so every phone since V168 holds back that
--   business's jobs alone and carries on with the rest.
create or replace function public.seat_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare since date; d text := new.doc ->> 'date';
begin
  if auth.uid() is null or coalesce(new.deleted, false) or not public._own_aside(new.org_id, new.user_id) then return new; end if;
  if exists (select 1 from public.sessions s where s.user_id = new.user_id and s.id = new.id) then return new; end if;
  select greatest((select min(m.seat_since) from public.memberships m where m.user_id = new.user_id and public.paid_role(m.role)),
                  case when x.plan = 'lapsed' then x.lapsed_at end)::date
    into since from public.organisations x where x.id = new.org_id;
  if d ~ '^\d{4}-\d{2}-\d{2}$' and d > to_char(since + 1, 'YYYY-MM-DD') then
    raise exception 'patgo_plan_locked: a new job for your own business needs its own PATGo plan (patgo_seat_only)'
      using errcode = '42501', hint = 'Settings, Account & Sync, Account: PATGo for your own work.';
  end if;
  return new;
end;
$$;
-- ⚠ Named to run after org_stamp and plan_guard (name order): the business is known by then.
drop trigger if exists plan_guard_seat on public.sessions;
create trigger plan_guard_seat before insert on public.sessions
  for each row execute function public.seat_guard();

-- V143's plan check, with one change: a person's SETTINGS are theirs, not one
-- business's — taken while any business they're in may upload. ⚠ Before this, an
-- engineer whose own trial had ended two weeks ago had their settings refused, and the
-- phone took that for the main business's plan and paused the firm's jobs.
create or replace function public.plan_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if auth.uid() is null then return new; end if;
  ok := public.can_upload(new.org_id);
  if not ok and tg_table_name = 'records' then
    ok := exists (select 1 from public.memberships m where m.user_id = new.user_id and public.can_upload(m.org_id));
  end if;
  -- V180.1: leaving (or being removed) takes a person's own settings back to their own
  -- business (V163, _member_depart) — nothing new is written, so an ended plan there
  -- mustn't stop it. ⚠ Before this, someone whose own plan had ended couldn't leave.
  if not ok and tg_table_name = 'records' and tg_op = 'UPDATE' then
    ok := coalesce(current_setting('patgo.lists_follow', true), '') = new.user_id::text || '/' || new.org_id::text;
  end if;
  if not ok then
    raise exception 'patgo_plan_locked: this business''s PATGo plan has ended, so the cloud is not taking changes'
      using errcode = '42501', hint = 'Renew in PATGo: Settings, Account & Sync, Subscription.';
  end if;
  return new;
end;
$$;

-- The business someone pays for: their main one when they own it, else their own.
-- (Before V180 an engineer had to make their own business main to subscribe for it.)
create or replace function public._billing_org(u uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.org_id from public.memberships m
  where m.user_id = u and (m.role = 'owner' or m.is_default)
  order by (m.is_default and m.role = 'owner') desc, (m.role = 'owner') desc, m.created_at, m.org_id limit 1
$$;

-- The payment functions' read (V169's, for _billing_org).
create or replace function public.billing_context(u uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'org_id', o.id,
    'role', m.role,
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'stripe_customer', o.stripe_customer,
    'stripe_subscription', o.stripe_subscription,
    'status', o.billing_status,
    'every', o.billing_interval,
    'cancelling', o.cancel_at_period_end,
    'seats', public.paid_seats(o.id))
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = u and m.org_id = public._billing_org(u)
  limit 1
$$;

-- The Subscription page's read for someone whose main business is somebody else's:
-- their own business's plan, in my_billing's shape. null: not such a person.
create or replace function public.my_own_billing()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'own_business', o.id,
    'plan', o.plan,
    'trial_ends_at', o.trial_ends_at,
    'lapsed_at', o.lapsed_at,
    'status', o.billing_status,
    'interval', o.billing_interval,
    'period_end', o.period_end,
    'cancel_at_period_end', o.cancel_at_period_end,
    'has_customer', o.stripe_customer is not null,
    'has_subscription', o.stripe_subscription is not null,
    'role', m.role,
    'can_manage', true,
    'cover', (select to_jsonb(c) from public.plan_cover(auth.uid()) c))
  from public.memberships m
  join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid() and m.role = 'owner' and not m.is_default
    and m.org_id = public._billing_org(auth.uid())
  limit 1
$$;

revoke all on function public.seat_since_set(), public._seat_org(uuid), public._own_aside(uuid, uuid), public._main_to_seat(uuid),
  public.main_only_one(), public.main_follows_seat(), public.main_follows_plan(), public.seat_guard(), public.plan_guard(),
  public._billing_org(uuid) from public, anon, authenticated;
revoke all on function public.billing_context(uuid) from public, anon, authenticated;
grant execute on function public.billing_context(uuid) to service_role;
revoke all on function public.set_main_business(uuid), public.my_own_billing() from public, anon;
grant execute on function public.set_main_business(uuid), public.my_own_billing() to authenticated;

-- Everyone already in a team: their main business follows the rule from now.
do $fix$
declare u uuid;
begin
  for u in select distinct m.user_id from public.memberships m where m.is_default and m.role = 'owner' loop
    perform public._main_to_seat(u);
  end loop;
end $fix$;
-- ================================================================ end V180

-- ================================================================ V181
-- The simpler engineer mode: one switch per business, and what it hides. KEEP IN STEP
-- with supabase/v181-simpler-mode.sql (the same, plus self-checks U1–U5). Kept in step
-- by harness 125.
--
-- Round R90 (17 Dec, Peter — 1A 2 4B 5A 7A): set by the Owner, a Team leader or the
-- Office, beside the rules (V179) and kept in the same row: `simple` on or off, `hide`
-- the things it hides. The phone does the hiding; the database refuses nothing for it.
-- rules_save and _rules_doc are V179's, re-made whole. ⚠ A phone before V181 saves rules
-- without these two keys: what the row already says is kept, never switched off by it.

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
    'hide',     hide);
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
  if r.org_id is not null then   -- a phone before V181 doesn't name them: kept as they are
    if not body ? 'simple' and r.doc ? 'simple' then body := body || jsonb_build_object('simple', r.doc -> 'simple'); end if;
    if not body ? 'hide' and r.doc ? 'hide' then body := body || jsonb_build_object('hide', r.doc -> 'hide'); end if;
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

revoke all on function public._rules_doc(jsonb) from public, anon, authenticated;
revoke all on function public.rules_save(uuid, jsonb, integer) from public, anon;
grant execute on function public.rules_save(uuid, jsonb, integer) to authenticated;
-- ================================================================ end V181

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

-- ================================================================ V188
-- Contacts, Regular customer and the retest period on a business's shared list.
-- KEEP IN STEP with supabase/v188-place-details.sql (the same, plus self-checks
-- D1–D6). Kept in step by harness 133.
--
-- Round R97 (21 Dec, Peter). 10A every business has a client and site list —
-- a business of one already has: its owner's own (records, kind client / site,
-- which carry the same new fields in their doc; nothing here). 11A a contact
-- name, phone and email on a client, and a site contact on a site — all
-- optional. 12A a "Regular customer" tick on a site, with 13A its own retest
-- period. 26A an Engineer may set a SITE's contact (they are the one standing
-- there), never a client's, and never Regular or the period. 27A nothing to copy:
-- a sole trader's list is already theirs.
--
-- HOW. New columns on business_places (V176 — still closed to the app); one new
-- function, place_details, by the same gate as notes; the phone's read
-- (business_places) and the Owner's share (places_share) RE-MADE whole so they
-- carry the new fields. ⚠ Re-running v176-shared-lists.sql puts the older two
-- back: run v188-place-details.sql again after.
-- A change says who and when (details_by / details_name / details_at). `was` is
-- what the writer was looking at, as for notes (V176 5A): if someone has changed
-- any field being written since, nothing is written and theirs comes back.

alter table public.business_places add column if not exists contact_name  text not null default '';
alter table public.business_places add column if not exists contact_phone text not null default '';
alter table public.business_places add column if not exists contact_email text not null default '';
alter table public.business_places add column if not exists regular       boolean not null default false;
alter table public.business_places add column if not exists every         smallint;
alter table public.business_places add column if not exists details_at    timestamptz;
alter table public.business_places add column if not exists details_by    uuid;
alter table public.business_places add column if not exists details_name  text not null default '';

do $cons$
begin
  if not exists (select 1 from pg_constraint where conname = 'business_places_contact_len') then
    alter table public.business_places add constraint business_places_contact_len
      check (length(contact_name) <= 80 and length(contact_phone) <= 40 and length(contact_email) <= 120);
  end if;
  -- the period belongs to a Regular site, and only a site is Regular (12A 13A)
  if not exists (select 1 from pg_constraint where conname = 'business_places_regular') then
    alter table public.business_places add constraint business_places_regular
      check ((every is null or (regular and every between 1 and 120)) and (kind = 'site' or not regular));
  end if;
end
$cons$;

-- One contact field, cleaned as the phone cleans it; null = not acceptable.
--   n name (80), p phone (40: digits, spaces and + ( ) - . only), m email (120, one @).
create or replace function public._place_contact(kind text, v text)
returns text language plpgsql immutable set search_path = '' as $$
declare t text := btrim(regexp_replace(coalesce(v, ''), '\s+', ' ', 'g'));
begin
  if kind = 'n' then return case when length(t) <= 80 then t end; end if;
  if kind = 'p' then return case when length(t) <= 40 and t ~ '^[0-9 +().-]*$' then t end; end if;
  if kind = 'm' then return case when length(t) <= 120 and (t = '' or t ~ '^[^@ ]+@[^@ ]+$') then t end; end if;
  return null;
end;
$$;

-- One place as the phone reads it. Empty fields are left out (strip_nulls).
create or replace function public._place_json(p public.business_places)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'o', p.org_id, 'id', p.id, 'k', left(p.kind, 1), 'c', p.client_id, 'n', p.name,
    't', nullif(p.notes, ''), 'b', nullif(p.notes_name, ''), 'a', p.notes_at,
    'cn', nullif(p.contact_name, ''), 'cp', nullif(p.contact_phone, ''), 'ce', nullif(p.contact_email, ''),
    'r', case when p.regular then true end, 'e', p.every,
    'db', nullif(p.details_name, ''), 'da', p.details_at))
$$;

-- Set a place's details. `d` holds only the fields being changed, by the phone's
-- names: cn cp ce (any place), r (true / false) and e (months, or null) — a site
-- only. Answer: {"changed": false, "row": …} or, if someone else changed one of
-- those fields since `was`, {"changed": true, "row": theirs} and nothing written.
-- Refused (raise): patgo_place_role (26A: an Engineer — a site's contact only),
-- patgo_place_gone, patgo_place_bad (a field that isn't acceptable).
create or replace function public.place_details(o uuid, place uuid, d jsonb, was jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; role text; r public.business_places; k text; cur jsonb; nv text;
        cn text; cp text; ce text; reg boolean; ev smallint;
begin
  who := public._place_gate(o, false);
  role := public.my_role(o);
  if d is null or jsonb_typeof(d) <> 'object' or d = '{}'::jsonb then raise exception 'patgo_place_bad'; end if;
  if was is null or jsonb_typeof(was) <> 'object' then was := '{}'::jsonb; end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('cn','cp','ce','r','e') then raise exception 'patgo_place_bad'; end if;
  end loop;
  select * into r from public.business_places p where p.id = place and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  -- 26A: an Engineer sets a site's contact, nothing else
  if role = 'engineer' and (r.kind <> 'site' or d ? 'r' or d ? 'e') then raise exception 'patgo_place_role'; end if;
  if r.kind <> 'site' and (d ? 'r' or d ? 'e') then raise exception 'patgo_place_bad'; end if;

  cn := r.contact_name; cp := r.contact_phone; ce := r.contact_email; reg := r.regular; ev := r.every;
  if d ? 'cn' then cn := public._place_contact('n', d ->> 'cn'); end if;
  if d ? 'cp' then cp := public._place_contact('p', d ->> 'cp'); end if;
  if d ? 'ce' then ce := public._place_contact('m', d ->> 'ce'); end if;
  if cn is null or cp is null or ce is null then raise exception 'patgo_place_bad'; end if;
  if d ? 'r' then
    if jsonb_typeof(d -> 'r') <> 'boolean' then raise exception 'patgo_place_bad'; end if;
    reg := (d ->> 'r')::boolean;
  end if;
  if d ? 'e' then
    if jsonb_typeof(d -> 'e') = 'null' then ev := null;
    elsif jsonb_typeof(d -> 'e') = 'number' and (d ->> 'e') ~ '^[0-9]{1,3}$' and (d ->> 'e')::int between 1 and 120 then ev := (d ->> 'e')::int;
    else raise exception 'patgo_place_bad';
    end if;
  end if;
  if not reg then ev := null; end if;          -- the period belongs to a Regular site

  -- Someone else changed a field being written since the writer looked: theirs back.
  cur := public._place_json(r);
  for k in select jsonb_object_keys(d) loop
    if coalesce(cur -> k, 'null'::jsonb) is distinct from coalesce(was -> k, 'null'::jsonb) then
      nv := null;
      if k = 'cn' then nv := cn; elsif k = 'cp' then nv := cp; elsif k = 'ce' then nv := ce;
      elsif k = 'r' then nv := reg::text; elsif k = 'e' then nv := ev::text; end if;
      -- …unless they changed it to what this writer wants anyway
      if coalesce(cur ->> k, case when k = 'r' then 'false' end, '') is distinct from coalesce(nv, case when k = 'r' then 'false' end, '') then
        return jsonb_build_object('changed', true, 'row', cur);
      end if;
    end if;
  end loop;

  if cn is distinct from r.contact_name or cp is distinct from r.contact_phone or ce is distinct from r.contact_email
     or reg is distinct from r.regular or ev is distinct from r.every then
    update public.business_places p
       set contact_name = cn, contact_phone = cp, contact_email = ce, regular = reg, every = ev,
           details_at = clock_timestamp(), details_by = auth.uid(), details_name = who
     where p.id = place returning * into r;
  end if;
  return jsonb_build_object('changed', false, 'row', public._place_json(r));
end;
$$;

-- RE-MADE from V176: the phone's read now carries the details (via _place_json).
create or replace function public.business_places()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._place_json(p) order by p.org_id, p.key, p.id), '[]'::jsonb)
  from public.business_places p
  join public.memberships m on m.org_id = p.org_id and m.user_id = auth.uid()
$$;

-- RE-MADE from V176 (3A): the Owner shares the clients they ticked — now with each
-- one's contact, and each site's contact, Regular tick and period. As before, a
-- copy; one already there is kept, and only its EMPTY fields are filled.
--   [{"name", "cn", "cp", "ce", "sites": [{"name", "notes", "cn", "cp", "ce", "r", "e"}]}]
create or replace function public.places_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c jsonb; s jsonb; cid uuid; sid uuid; t text; n0 integer; n1 integer; ev smallint;
begin
  who := public._place_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) = 0 then raise exception 'patgo_place_bad'; end if;
  select count(*) into n0 from public.business_places p where p.org_id = o;
  for c in select * from jsonb_array_elements(list) loop
    cid := null;
    if public._place_clean(c ->> 'name') <> '' then
      cid := public._place_put(o, 'client', null, c ->> 'name', null, who);
      update public.business_places p
         set contact_name  = case when p.contact_name  = '' then coalesce(public._place_contact('n', c ->> 'cn'), '') else p.contact_name end,
             contact_phone = case when p.contact_phone = '' then coalesce(public._place_contact('p', c ->> 'cp'), '') else p.contact_phone end,
             contact_email = case when p.contact_email = '' then coalesce(public._place_contact('m', c ->> 'ce'), '') else p.contact_email end
       where p.id = cid;
    end if;
    if jsonb_typeof(c -> 'sites') = 'array' then
      for s in select * from jsonb_array_elements(c -> 'sites') loop
        continue when public._place_clean(s ->> 'name') = '';
        sid := public._place_put(o, 'site', cid, s ->> 'name', null, who);
        t := left(btrim(coalesce(s ->> 'notes', ''), E' \t\r\n'), 2400);
        if t <> '' then
          update public.business_places p
             set notes = t, notes_at = clock_timestamp(), notes_by = auth.uid(), notes_name = who
           where p.id = sid and p.notes = '';
        end if;
        ev := case when jsonb_typeof(s -> 'e') = 'number' and (s ->> 'e') ~ '^[0-9]{1,3}$'
                        and (s ->> 'e')::int between 1 and 120 then (s ->> 'e')::int end;
        update public.business_places p
           set contact_name  = case when p.contact_name  = '' then coalesce(public._place_contact('n', s ->> 'cn'), '') else p.contact_name end,
               contact_phone = case when p.contact_phone = '' then coalesce(public._place_contact('p', s ->> 'cp'), '') else p.contact_phone end,
               contact_email = case when p.contact_email = '' then coalesce(public._place_contact('m', s ->> 'ce'), '') else p.contact_email end,
               regular = case when not p.regular and (s -> 'r') = 'true'::jsonb then true else p.regular end,
               every   = case when not p.regular and (s -> 'r') = 'true'::jsonb then ev else p.every end
         where p.id = sid;
      end loop;
    end if;
  end loop;
  select count(*) into n1 from public.business_places p where p.org_id = o;
  return jsonb_build_object('added', n1 - n0);
end;
$$;

revoke all on function public._place_contact(text, text), public._place_json(public.business_places) from public, anon, authenticated;
revoke all on function public.place_details(uuid, uuid, jsonb, jsonb), public.business_places(), public.places_share(uuid, jsonb) from public, anon;
grant execute on function public.place_details(uuid, uuid, jsonb, jsonb), public.business_places(), public.places_share(uuid, jsonb) to authenticated;
-- ================================================================ end V188

-- ================================================================ V189
-- Every job linked to its site, "Tidy your sites", and the cloud's due list.
-- KEEP IN STEP with supabase/v189-site-links.sql (the same, plus self-checks
-- E1–E6). Kept in step by harness 134.
--
-- Round R98 (21 Dec, Peter: 1A–6A).
--   1A every team has a shared list: one with none yet is filled from the team's
--      own jobs (and jobs given out), once — now, and when a second person joins.
--      Details come from the Owner's own record of the same place (notes, contact,
--      Regular, period). A business of one keeps using its Owner's own list (V188).
--   2A nothing is ever written into a job to link it. A job's site is its own link
--      (siteId) first, then its name — and a merge keeps the name merged away on the
--      place that stays ("also known as", aka), so old jobs and leavers' jobs land
--      on the right site untouched. A phone still holding the old name adds nothing
--      new: _place_put knows the aka too.
--   3A near-matches are found on the phone (the list is already there); merging and
--      "keep apart" are here. 4A the Owner, a Team leader or the Office. 5A a merge
--      changes the list only: the name chosen stays; what the place kept hasn't got
--      is filled from the other; `take` picks the other's where both have one.
--   6A retest_due: every site with a locked job, worked out here, for the line on
--      Settings → Clients (and V190's planner page).
-- ⚠ It RE-MAKES _place_put and _place_json. Re-running v176-shared-lists.sql or
--   v188-place-details.sql puts the older ones back → run this file again after.

alter table public.business_places add column if not exists aka   text[] not null default '{}';   -- names merged into this one, as compared
alter table public.business_places add column if not exists apart uuid[] not null default '{}';   -- chosen to be kept apart from this one

do $cons$
begin
  if not exists (select 1 from pg_constraint where conname = 'business_places_links_len') then
    alter table public.business_places add constraint business_places_links_len
      check (cardinality(aka) <= 40 and cardinality(apart) <= 200);
  end if;
end
$cons$;

-- RE-MADE from V188: + ak (the names merged in) and ap (kept apart), only when there are some.
create or replace function public._place_json(p public.business_places)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'o', p.org_id, 'id', p.id, 'k', left(p.kind, 1), 'c', p.client_id, 'n', p.name,
    't', nullif(p.notes, ''), 'b', nullif(p.notes_name, ''), 'a', p.notes_at,
    'cn', nullif(p.contact_name, ''), 'cp', nullif(p.contact_phone, ''), 'ce', nullif(p.contact_email, ''),
    'r', case when p.regular then true end, 'e', p.every,
    'db', nullif(p.details_name, ''), 'da', p.details_at,
    'ak', case when cardinality(p.aka) > 0 then to_jsonb(p.aka) end,
    'ap', case when cardinality(p.apart) > 0 then to_jsonb(p.apart) end))
$$;

-- RE-MADE from V176: a name merged away (aka) finds the place it went into, so a
-- phone that still has the old name — or a job started with it — adds nothing new.
create or replace function public._place_put(o uuid, k text, parent uuid, n text, want uuid, who text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; nm text := public._place_clean(n); ky text;
begin
  if nm = '' then raise exception 'patgo_place_bad'; end if;
  ky := public._place_key(nm);
  select p.id into rid from public.business_places p
    where p.org_id = o and p.kind = k and p.client_id is not distinct from parent and (p.key = ky or ky = any(p.aka))
    order by (p.key = ky) desc limit 1;
  if found then return rid; end if;
  if (select count(*) from public.business_places p where p.org_id = o) >= 5000 then
    raise exception 'patgo_place_full';
  end if;
  if want is null or exists (select 1 from public.business_places p where p.id = want) then want := gen_random_uuid(); end if;
  insert into public.business_places (id, org_id, kind, client_id, name, key, added_by, added_name)
    values (want, o, k, parent, nm, ky, auth.uid(), who)
    on conflict do nothing;
  -- two phones at once: whichever got there first
  select p.id into rid from public.business_places p
    where p.org_id = o and p.kind = k and p.client_id is not distinct from parent and p.key = ky;
  return rid;
end;
$$;

-- A job's printed "Client — Site" as two keys, the way the phone splits it
-- (clients.js splitSiteSnapshot): no dash = a site with no client.
create or replace function public._job_place_keys(t text, out ck text, out sk text)
language sql immutable set search_path = '' as $$
  select case when strpos(x, ' — ') > 0 then public._place_key(left(x, strpos(x, ' — ') - 1)) else '' end,
         public._place_key(case when strpos(x, ' — ') > 0 then substr(x, strpos(x, ' — ') + 3) else x end)
  from (select btrim(coalesce(t, '')) as x) z
$$;

-- 1A: fill an empty team list from the team's jobs, once. 0 when there is nothing to do.
create or replace function public._places_seed(o uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare own uuid; j record; cid uuid; n0 integer; n1 integer;
begin
  if o is null or public.org_size(o) < 2 then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('patgo_places_seed'), hashtext(o::text));   -- two joins at once: one fills
  if exists (select 1 from public.business_places p where p.org_id = o) then return 0; end if;
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  select count(*) into n0 from public.business_places p where p.org_id = o;
  for j in
    select q.c, q.s from (
      select case when strpos(t, ' — ') > 0 then btrim(left(t, strpos(t, ' — ') - 1)) else '' end as c,
             case when strpos(t, ' — ') > 0 then btrim(substr(t, strpos(t, ' — ') + 3)) else t end as s
        from (select btrim(coalesce(x.doc ->> 'site', '')) as t from public.sessions x where x.org_id = o and not x.deleted) a
      union all
      select btrim(a.client), btrim(a.site) from public.assigned_jobs a where a.org_id = o and a.ended_at is null
    ) q
    where public._place_clean(q.c) <> '' or public._place_clean(q.s) <> ''
    group by q.c, q.s
    order by min(q.c), min(q.s)
    limit 4000
  loop
    cid := null;
    if public._place_clean(j.c) <> '' then cid := public._place_put(o, 'client', null, j.c, null, 'PATGo'); end if;
    if public._place_clean(j.s) <> '' then perform public._place_put(o, 'site', cid, j.s, null, 'PATGo'); end if;
  end loop;
  -- The Owner's own record of the same place lends its details (V98 notes, V188 contact, Regular, period).
  if own is not null then
    update public.business_places p
       set contact_name  = coalesce(public._place_contact('n', r.doc ->> 'contactName'), ''),
           contact_phone = coalesce(public._place_contact('p', r.doc ->> 'contactPhone'), ''),
           contact_email = coalesce(public._place_contact('m', r.doc ->> 'contactEmail'), '')
      from public.records r
     where p.org_id = o and p.kind = 'client' and r.user_id = own and r.kind = 'client' and not r.deleted
       and public._place_key(r.doc ->> 'name') = p.key;
    update public.business_places p
       set notes = left(btrim(coalesce(r.doc ->> 'notes', ''), E' \t\r\n'), 2400),
           notes_at = case when btrim(coalesce(r.doc ->> 'notes', '')) <> '' then clock_timestamp() end,
           notes_name = case when btrim(coalesce(r.doc ->> 'notes', '')) <> '' then 'PATGo' else '' end,
           contact_name  = coalesce(public._place_contact('n', r.doc ->> 'contactName'), ''),
           contact_phone = coalesce(public._place_contact('p', r.doc ->> 'contactPhone'), ''),
           contact_email = coalesce(public._place_contact('m', r.doc ->> 'contactEmail'), ''),
           regular = coalesce((r.doc -> 'regular') = 'true'::jsonb, false),
           every = case when (r.doc -> 'regular') = 'true'::jsonb and jsonb_typeof(r.doc -> 'every') = 'number'
                         and (r.doc ->> 'every') ~ '^[0-9]{1,3}$' and (r.doc ->> 'every')::int between 1 and 120
                        then (r.doc ->> 'every')::int end
      from public.records r
      left join public.records rc on rc.user_id = r.user_id and rc.kind = 'client' and not rc.deleted
                                  and rc.id = coalesce(r.doc ->> 'clientId', '')
     where p.org_id = o and p.kind = 'site' and r.user_id = own and r.kind = 'site' and not r.deleted
       and public._place_key(r.doc ->> 'name') = p.key
       and coalesce(public._place_key(rc.doc ->> 'name'), '')
           = coalesce((select c.key from public.business_places c where c.id = p.client_id), '');
  end if;
  select count(*) into n1 from public.business_places p where p.org_id = o;
  return n1 - n0;
end;
$$;

-- …when the second person joins. Never stops a join: anything wrong here is skipped.
create or replace function public._places_seed_on_join()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform public._places_seed(new.org_id);
  exception when others then
    null;
  end;
  return null;
end;
$$;
drop trigger if exists places_seed_on_join on public.memberships;
create trigger places_seed_on_join after insert on public.memberships
  for each row execute function public._places_seed_on_join();

-- …and every team there is now.
do $seed$
declare o uuid;
begin
  for o in select m.org_id from public.memberships m group by m.org_id having count(*) > 1 loop
    perform public._places_seed(o);
  end loop;
end
$seed$;

-- Fold place `gone` into place `keep` (5A), then remove `gone`. `nm` is the name
-- that stays (either one's). What `keep` hasn't got is filled from `gone`; a group
-- in `take` ('contact', 'notes', 'regular') is taken from `gone` where it has one;
-- `join_notes`: two different notes are kept together (a site moved with its client).
-- A Regular tick is never lost. The name that goes, and every name `gone` was
-- known by, are kept on `keep` (aka) — 2A. Answers `keep` as it now is.
create or replace function public._place_fold(keep uuid, gone uuid, take text[], join_notes boolean, nm text, who text)
returns public.business_places language plpgsql volatile security definer set search_path = '' as $$
declare k public.business_places; g public.business_places; ky text;
        cn text; cp text; ce text; nt text; reg boolean; ev smallint; ak text[]; ap uuid[];
begin
  select * into k from public.business_places p where p.id = keep for update;
  select * into g from public.business_places p where p.id = gone for update;
  cn := k.contact_name; cp := k.contact_phone; ce := k.contact_email;
  if 'contact' = any(take) and (g.contact_name <> '' or g.contact_phone <> '' or g.contact_email <> '') then
    cn := g.contact_name; cp := g.contact_phone; ce := g.contact_email;
  else
    if cn = '' then cn := g.contact_name; end if;
    if cp = '' then cp := g.contact_phone; end if;
    if ce = '' then ce := g.contact_email; end if;
  end if;
  nt := k.notes;
  if g.notes <> '' then
    if nt = '' or ('notes' = any(take)) then nt := g.notes;
    elsif join_notes and nt <> g.notes then nt := left(nt || E'\n\n' || g.notes, 2400);
    end if;
  end if;
  reg := k.regular; ev := k.every;
  if g.regular and (not k.regular or 'regular' = any(take)) then reg := true; ev := g.every; end if;
  ky := public._place_key(nm);
  ak := array(select distinct a from unnest(k.aka || g.aka || array[k.key, g.key]) a where a <> ky and a <> '' order by a);
  ak := ak[1:40];
  ap := array(select distinct a from unnest(k.apart || g.apart) a where a <> keep and a <> gone order by a);
  ap := ap[1:200];
  delete from public.business_places p where p.id = gone;
  update public.business_places p
     set name = nm, key = ky, aka = ak, apart = ap,
         contact_name = cn, contact_phone = cp, contact_email = ce, regular = reg, every = case when reg then ev end,
         details_at   = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then clock_timestamp() else p.details_at end,
         details_by   = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then auth.uid() else p.details_by end,
         details_name = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then who else p.details_name end,
         notes = nt,
         notes_at   = case when nt is distinct from k.notes then clock_timestamp() else p.notes_at end,
         notes_by   = case when nt is distinct from k.notes then auth.uid() else p.notes_by end,
         notes_name = case when nt is distinct from k.notes then who else p.notes_name end
   where p.id = keep
   returning * into k;
  return k;
end;
$$;

-- places_merge(org, keep, gone, name, take) — "Tidy your sites": Merge (4A 5A).
-- Two clients, or two sites under the same client (3A). A client's sites go with it;
-- one with the same name (or a name it was known by) as a site already there joins it.
-- `take`: 'contact', 'notes', 'regular' — the other's; 'both-notes' — the two notes kept together.
-- Answer: {"row": the place that stayed, "moved": sites that went with a client}.
-- Refused (raise): patgo_place_role, patgo_place_gone, patgo_place_bad.
create or replace function public.places_merge(o uuid, keep uuid, gone uuid, name text, take jsonb default '[]'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; k public.business_places; g public.business_places; x public.business_places; y public.business_places;
        nm text := public._place_clean(name); t text[]; n integer := 0;
begin
  who := public._place_gate(o, true);
  if keep is null or gone is null or keep = gone then raise exception 'patgo_place_bad'; end if;
  if take is null then take := '[]'::jsonb; end if;
  if jsonb_typeof(take) <> 'array' then raise exception 'patgo_place_bad'; end if;
  t := array(select jsonb_array_elements_text(take));
  if exists (select 1 from unnest(t) a where a not in ('contact', 'notes', 'both-notes', 'regular')) then raise exception 'patgo_place_bad'; end if;
  select * into k from public.business_places p where p.id = keep and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  select * into g from public.business_places p where p.id = gone and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  if k.kind <> g.kind or (k.kind = 'site' and k.client_id is distinct from g.client_id) then raise exception 'patgo_place_bad'; end if;
  if nm <> k.name and nm <> g.name then raise exception 'patgo_place_bad'; end if;
  if k.kind = 'client' then
    for x in select * from public.business_places p where p.client_id = gone order by p.key, p.id loop
      select * into y from public.business_places p
        where p.client_id = keep and (p.key = x.key or x.key = any(p.aka) or p.key = any(x.aka))
        order by (p.key = x.key) desc limit 1;
      if found then
        perform public._place_fold(y.id, x.id, '{}', true, y.name, who);
      else
        update public.business_places p set client_id = keep where p.id = x.id;
      end if;
      n := n + 1;
    end loop;
  end if;
  k := public._place_fold(keep, gone, t, 'both-notes' = any(t), nm, who);   -- 'both-notes': two notes kept together
  return jsonb_build_object('row', public._place_json(k), 'moved', n);
end;
$$;

-- places_apart(org, a, b) — "Tidy your sites": Keep apart (25A). Never suggested again.
create or replace function public.places_apart(o uuid, a uuid, b uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; n integer;
begin
  who := public._place_gate(o, true);
  if a is null or b is null or a = b then raise exception 'patgo_place_bad'; end if;
  select count(*) into n from public.business_places p where p.org_id = o and p.id in (a, b);
  if n <> 2 then raise exception 'patgo_place_gone'; end if;
  update public.business_places p set apart = (p.apart || b)[1:200] where p.id = a and not (b = any(p.apart));
  update public.business_places p set apart = (p.apart || a)[1:200] where p.id = b and not (a = any(p.apart));
  return jsonb_build_object('ok', true);
end;
$$;

-- A job's own date (the app writes YYYY-MM-DD), or null for anything that isn't one.
create or replace function public._due_date(t text)
returns date language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(t, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then return null; end if;
  return left(t, 10)::date;
exception when others then
  return null;
end;
$$;

-- retest_due(org) — every site with a locked job, and when it is due (6A; V190's planner).
-- The list is the business's shared one when it has one, else its Owner's own (V188 10A).
-- A job's site: its own link first, then its name — or a name merged into the site (2A).
-- The period (13A): the site's (Regular), else the latest job's own, else the business's
-- certificate setting (else its Owner's own), else 12. `next`: a newer job there not yet
-- locked, or one given out and not started — the site is then in hand (3A).
--   {"month": "YYYY-MM", "list": "shared" | "own", "rows": [{id, n, c, cid, r, e, cn, cp, ce,
--    ccn, ccp, cce, job, u, on, who, items, fails, m, src, due, next: {k, who, on}}]}
-- Owner, Team leader and Office (R97 1A; 9A: an Engineer gets the work as planned jobs).
create or replace function public.retest_due(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare own uuid; shared boolean; per integer := 12; psrc text := 'default'; cs jsonb; mon text; rows jsonb;
begin
  if auth.uid() is null then raise exception 'patgo_due_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_due_role';
  end if;
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  shared := exists (select 1 from public.business_places p where p.org_id = o);
  select c.settings into cs from public.cert_settings c where c.org_id = o;
  if cs is null then
    select x.doc -> 'settings' into cs from public.records x
     where x.user_id = own and x.kind = 'settings' and x.id = 'settings_report' and not x.deleted;
  end if;
  if jsonb_typeof(cs -> 'retestMonths') = 'number' and (cs ->> 'retestMonths') ~ '^[0-9]{1,3}$'
     and (cs ->> 'retestMonths')::int between 1 and 120 then
    per := (cs ->> 'retestMonths')::int; psrc := 'business';
  end if;
  mon := to_char((now() at time zone 'Europe/London')::date, 'YYYY-MM');

  with pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.name, p.key, p.aka,
           p.regular as r, p.every::int as e, p.contact_name as cn, p.contact_phone as cp, p.contact_email as ce
      from public.business_places p where shared and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''), btrim(coalesce(x.doc ->> 'name', '')),
           public._place_key(x.doc ->> 'name'),
           array(select public._place_key(a) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) a),
           coalesce((x.doc -> 'regular') = 'true'::jsonb, false),
           case when (x.doc -> 'regular') = 'true'::jsonb and jsonb_typeof(x.doc -> 'every') = 'number'
                     and (x.doc ->> 'every') ~ '^[0-9]{1,3}$' and (x.doc ->> 'every')::int between 1 and 120
                then (x.doc ->> 'every')::int end,
           coalesce(x.doc ->> 'contactName', ''), coalesce(x.doc ->> 'contactPhone', ''), coalesce(x.doc ->> 'contactEmail', '')
      from public.records x
     where not shared and x.user_id = own and x.kind in ('client', 'site') and not x.deleted
  ),
  jb as (
    select s.user_id, s.id, s.n_items, s.n_fails, public._due_date(s.doc ->> 'date') as d,
           coalesce((s.doc -> 'locked') = 'true'::jsonb, false) as locked,
           btrim(coalesce(s.doc ->> 'engineer', '')) as eng,
           case when (s.doc -> 'retestTrack') = 'true'::jsonb and jsonb_typeof(s.doc -> 'retestMonths') = 'number'
                     and (s.doc ->> 'retestMonths') ~ '^[0-9]{1,3}$' and (s.doc ->> 'retestMonths')::int between 1 and 120
                then (s.doc ->> 'retestMonths')::int end as jm,
           btrim(coalesce(s.doc ->> 'siteId', '')) as sid, k.ck, k.sk
      from public.sessions s
      cross join lateral public._job_place_keys(s.doc ->> 'site') k
     where s.org_id = o and not s.deleted
  ),
  linked as (
    select jb.*, (
      select p.id from pl p
       where p.kind = 'site'
         and (p.id = jb.sid
              or (jb.sk <> '' and (p.key = jb.sk or jb.sk = any(p.aka))
                  and case when jb.ck = '' then p.cid is null
                           else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid
                                          and (c.key = jb.ck or jb.ck = any(c.aka))) end))
       order by (p.id = jb.sid) desc, (p.key = jb.sk) desc, p.id
       limit 1) as site
      from jb where jb.d is not null
  ),
  latest as (
    select distinct on (l.site) l.* from linked l
     where l.locked and l.site is not null
     order by l.site, l.d desc, l.id desc
  ),
  plans as (
    select a.on_date, a.made_at, k.ck, k.sk,
           left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80) as who
      from public.assigned_jobs a
      cross join lateral public._job_place_keys(btrim(a.client) || ' — ' || btrim(a.site)) k
      left join public.memberships m on m.org_id = a.org_id and m.user_id = a.engineer
      left join auth.users u on u.id = a.engineer
     where a.org_id = o and a.started_at is null and a.ended_at is null
  )
  select coalesce(jsonb_agg(z.j order by z.due, z.c, z.n, z.id), '[]'::jsonb) into rows from (
    select s.id, s.name as n, coalesce(c.name, '') as c,
           to_char(date_trunc('month', l.d) + make_interval(months => q.m), 'YYYY-MM') as due,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'n', s.name, 'c', c.name, 'cid', s.cid,
             'r', case when s.r then true end, 'e', s.e,
             'cn', nullif(s.cn, ''), 'cp', nullif(s.cp, ''), 'ce', nullif(s.ce, ''),
             'ccn', nullif(c.cn, ''), 'ccp', nullif(c.cp, ''), 'cce', nullif(c.ce, ''),
             'job', l.id, 'u', l.user_id, 'on', to_char(l.d, 'YYYY-MM-DD'),
             'who', left(coalesce(nullif(l.eng, ''), nullif(btrim(mm.name), ''), 'Someone'), 80),
             'items', coalesce(l.n_items, 0), 'fails', coalesce(l.n_fails, 0),
             'm', q.m, 'src', q.src,
             'due', to_char(date_trunc('month', l.d) + make_interval(months => q.m), 'YYYY-MM'),
             'next', coalesce(
               (select jsonb_build_object('k', 'started', 'who', left(coalesce(nullif(n2.eng, ''), 'Someone'), 80), 'on', to_char(n2.d, 'YYYY-MM-DD'))
                  from linked n2 where n2.site = s.id and n2.id <> l.id and not n2.locked and n2.d >= l.d
                 order by n2.d desc limit 1),
               (select jsonb_strip_nulls(jsonb_build_object('k', 'planned', 'who', p2.who, 'on', p2.on_date))
                  from plans p2
                 where (p2.sk = s.key or p2.sk = any(s.aka))
                   and case when p2.ck = '' then s.cid is null
                            else c.id is not null and (p2.ck = c.key or p2.ck = any(c.aka)) end
                 order by p2.on_date nulls last, p2.made_at limit 1))
           )) as j
      from latest l
      join pl s on s.id = l.site and s.kind = 'site'
      left join pl c on c.kind = 'client' and c.id = s.cid
      left join public.memberships mm on mm.org_id = o and mm.user_id = l.user_id
      cross join lateral (select
           case when s.r and s.e is not null then s.e when l.jm is not null then l.jm else per end as m,
           case when s.r and s.e is not null then 'site' when l.jm is not null then 'job' else psrc end as src) q
  ) z;
  return jsonb_build_object('month', mon, 'list', case when shared then 'shared' else 'own' end, 'rows', rows);
end;
$$;

revoke all on function public._job_place_keys(text), public._places_seed(uuid), public._places_seed_on_join(),
  public._place_fold(uuid, uuid, text[], boolean, text, text), public._due_date(text) from public, anon, authenticated;
revoke all on function public.places_merge(uuid, uuid, uuid, text, jsonb), public.places_apart(uuid, uuid, uuid),
  public.retest_due(uuid) from public, anon;
grant execute on function public.places_merge(uuid, uuid, uuid, text, jsonb), public.places_apart(uuid, uuid, uuid),
  public.retest_due(uuid) to authenticated;
-- ================================================================ end V189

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

-- ================================================================ V191
-- The planner on the phone: one read that carries the old reminders over, and marks that
-- can wait for a signal. KEEP IN STEP with supabase/v191-retest-phone.sql (the same, plus
-- self-checks G1–G6). Kept in step by harness 136.
--
-- Round R100 (21 Dec, Peter: 1A–7A).
--   1A a job ticked "Remind me to chase this for retest" (retestTrack, before V191) makes
--      its site a Repeat site (`regular`, as V188 stores it), with the job's own period;
--      Booked / Declined on the site's latest job become that site's mark. ONCE per job:
--      retest_ticks remembers each one, so a site unticked afterwards stays unticked. A
--      ticked job locked later is carried when the list is next read. The job itself is
--      never written to.
--   2A a ticked job the list can't show (not locked, no site, its site not on the list) is
--      answered in `off`, from the month before it is due (V87), until it is put right or
--      taken off (retest_tick_off).
--   6A retest_mark_add: `ref` is the phone's own id for the mark, so one sent twice (a lost
--      answer) is one mark; `seen` is the mark the phone was looking at (null: none), so a
--      mark sent late never goes over someone's newer one — theirs comes back instead.
--   retest_list(org, have): retest_page's answer + `off` + `stamp`; the same stamp → "same".
-- ⚠ retest_mark and retest_page stay as V190 made them: a V190 phone still uses them.

alter table public.retest_marks add column if not exists ref uuid;
create unique index if not exists retest_marks_ref on public.retest_marks (org_id, ref) where ref is not null;

create table if not exists public.retest_ticks (
  org_id   uuid not null references public.organisations(id) on delete cascade,
  user_id  uuid not null,
  job      text not null,
  how      text not null check (how in ('carried','off')),
  at       timestamptz not null default clock_timestamp(),
  primary key (org_id, user_id, job)
);
alter table public.retest_ticks enable row level security;
revoke all on public.retest_ticks from public, anon, authenticated;

-- The jobs ticked the old way and not dealt with yet: their period, what was said, the site.
create or replace function public._retest_ticked(o uuid)
returns table (site text, job text, holder uuid, d date, locked boolean, eng text, line text, months integer, said text, said_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.site, l.job, l.holder, l.d, l.locked, l.eng, btrim(coalesce(s.doc ->> 'site', '')),
         case when jsonb_typeof(s.doc -> 'retestMonths') = 'number' and (s.doc ->> 'retestMonths') ~ '^[0-9]{1,3}$'
                   and (s.doc ->> 'retestMonths')::int between 1 and 120 then (s.doc ->> 'retestMonths')::int else 12 end,
         case when s.doc #>> '{retestContact,status}' in ('booked','declined') then s.doc #>> '{retestContact,status}' end,
         case when s.doc #>> '{retestContact,at}' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|1[0-9]|2[0-8])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]'
              then (left(s.doc #>> '{retestContact,at}', 19) || 'Z')::timestamptz end
    from public._retest_links(o) l
    join public.sessions s on s.user_id = l.holder and s.id = l.job
   where (s.doc -> 'retestTrack') = 'true'::jsonb
     and not exists (select 1 from public.retest_ticks t where t.org_id = o and t.user_id = l.holder and t.job = l.job)
$$;

-- 1A: carry what can be carried. Returns how many jobs were dealt with.
create or replace function public._retest_carry(o uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare j record; own uuid; shared boolean; per integer; mk text; n integer := 0;
begin
  if o is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('patgo_retest_carry'), hashtext(o::text));   -- two phones at once: one carries
  shared := exists (select 1 from public.business_places p where p.org_id = o);
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  for j in select t.* from public._retest_ticked(o) t where t.locked and t.site is not null order by t.d desc, t.job desc loop
    -- the site: a Repeat site, with this job's period — unless it already is one
    if shared then
      update public.business_places p
         set regular = true, every = j.months, details_at = clock_timestamp(), details_by = null, details_name = 'PATGo'
       where p.org_id = o and p.id::text = j.site and p.kind = 'site' and not p.regular;
      select p.every into per from public.business_places p where p.org_id = o and p.id::text = j.site;
    else
      update public.records x
         set doc = x.doc || jsonb_build_object('regular', true, 'every', j.months), last_modified = clock_timestamp()
       where x.user_id = own and x.kind = 'site' and x.id = j.site and not x.deleted
         and (x.doc -> 'regular') is distinct from 'true'::jsonb;
      select case when jsonb_typeof(x.doc -> 'every') = 'number' and (x.doc ->> 'every') ~ '^[0-9]{1,3}$' then (x.doc ->> 'every')::int end
        into per from public.records x where x.user_id = own and x.kind = 'site' and x.id = j.site and not x.deleted;
    end if;
    -- what was said about it: a mark, for the site's latest job only, never over one already there
    if j.said is not null
       and not exists (select 1 from public._retest_links(o) l where l.site = j.site and l.locked and (l.d, l.job) > (j.d, j.job)) then
      mk := to_char(date_trunc('month', j.d) + make_interval(months => coalesce(per, j.months)), 'YYYY-MM');
      if not exists (select 1 from public.retest_marks m where m.org_id = o and m.site = j.site and m.due = mk) then
        insert into public.retest_marks (org_id, site, k, due, by_user, by_name, made_at)
        values (o, j.site, j.said, mk, j.holder,
                left(coalesce((select nullif(btrim(m.name), '') from public.memberships m where m.org_id = o and m.user_id = j.holder), nullif(j.eng, ''), 'PATGo'), 80),
                least(coalesce(j.said_at, clock_timestamp()), clock_timestamp()));
      end if;
    end if;
    insert into public.retest_ticks (org_id, user_id, job, how) values (o, j.holder, j.job, 'carried') on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- retest_list(org, have) — what the phone keeps: retest_page's answer, `off` (2A) and a stamp.
create or replace function public.retest_list(o uuid, have text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare d jsonb; f jsonb; st text; soon date;
begin
  perform public._retest_gate(o);
  begin
    perform public._retest_carry(o);
  exception when others then
    null;                                      -- a plan that has ended, say: the list is still read; carried another time
  end;
  d := public.retest_page(o);
  soon := (date_trunc('month', (now() at time zone 'Europe/London')::date) + interval '1 month')::date;
  select coalesce(jsonb_agg(z.j order by z.due, z.job), '[]'::jsonb) into f from (
    select t.job, to_char(date_trunc('month', t.d) + make_interval(months => t.months), 'YYYY-MM') as due,
           jsonb_strip_nulls(jsonb_build_object('id', t.job, 'u', t.holder, 'n', left(t.line, 250), 'on', to_char(t.d, 'YYYY-MM-DD'),
             'who', left(coalesce(nullif(t.eng, ''), nullif(btrim(mm.name), ''), 'Someone'), 80),
             'due', to_char(date_trunc('month', t.d) + make_interval(months => t.months), 'YYYY-MM'),
             'lk', case when t.locked then true end,
             'why', case when t.site is not null then 'lock' when k.sk = '' or strpos(t.line, ' — ') = 0 and exists (
                       select 1 from public.sessions s where s.user_id = t.holder and s.id = t.job
                         and coalesce(s.doc ->> 'clientId', '') <> '' and coalesce(s.doc ->> 'siteId', '') = '') then 'site' else 'list' end)) as j
      from public._retest_ticked(o) t
      cross join lateral public._job_place_keys(t.line) k
      left join public.memberships mm on mm.org_id = o and mm.user_id = t.holder
     where t.said is null
       and date_trunc('month', t.d) + make_interval(months => t.months) <= soon
       and (t.site is null or (not t.locked and not exists (
             select 1 from public._retest_links(o) l where l.site = t.site and l.locked)))
     order by 2, 1 limit 200) z;
  d := d || jsonb_build_object('off', f);
  st := md5(d::text);
  if coalesce(have, '') = st then return jsonb_build_object('same', true, 'stamp', st); end if;
  return d || jsonb_build_object('stamp', st);
end;
$$;

-- retest_tick_off(org, holder, job) — 2A: this ticked job is no longer chased.
create or replace function public.retest_tick_off(o uuid, holder uuid, job text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._retest_gate(o);
  if not exists (select 1 from public.sessions s where s.user_id = holder and s.id = job and s.org_id = o) then
    raise exception 'patgo_retest_gone';
  end if;
  insert into public.retest_ticks (org_id, user_id, job, how) values (o, holder, job, 'off') on conflict do nothing;
  return true;
end;
$$;

-- retest_mark_add(org, site, k, due, on, note, ref, seen) — a mark, once, never unseen (6A).
--   {"mark": …} saved (or already saved); {"changed": true, "mark": theirs or absent} nothing written.
create or replace function public.retest_mark_add(o uuid, site text, k text, due text, on_d date, note text, ref uuid, seen uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r public.retest_marks; j jsonb; own boolean;
begin
  perform public._retest_gate(o);
  if ref is null then raise exception 'patgo_retest_bad'; end if;
  perform pg_advisory_xact_lock(hashtext('patgo_retest_mark'), hashtext(o::text || '/' || coalesce(site, '')));
  select * into r from public.retest_marks m where m.org_id = o and m.ref = retest_mark_add.ref;
  if found then return jsonb_build_object('mark', public._retest_mark_json(r)); end if;
  select * into r from public.retest_marks m where m.org_id = o and m.site = retest_mark_add.site
   order by m.made_at desc, m.id desc limit 1;
  own := found;
  if own and r.k = 'clear' and r.id is distinct from seen then own := false; end if;   -- taken off = no mark
  if (case when own then r.id end) is distinct from seen then
    return jsonb_strip_nulls(jsonb_build_object('changed', true, 'mark', case when own then public._retest_mark_json(r) end));
  end if;
  j := public.retest_mark(o, site, k, due, on_d, note);
  update public.retest_marks m set ref = retest_mark_add.ref where m.id = (j ->> 'id')::uuid;
  return jsonb_build_object('mark', j);
end;
$$;

revoke all on function public._retest_ticked(uuid), public._retest_carry(uuid) from public, anon, authenticated;
revoke all on function public.retest_list(uuid, text), public.retest_tick_off(uuid, uuid, text),
  public.retest_mark_add(uuid, text, text, text, date, text, uuid, uuid) from public, anon;
grant execute on function public.retest_list(uuid, text), public.retest_tick_off(uuid, uuid, text),
  public.retest_mark_add(uuid, text, text, text, date, text, uuid, uuid) to authenticated;
-- ================================================================ end V191

-- ================================================================ V193
-- The Today page: who is testing now, what was done today, what waits. KEEP IN STEP with
-- supabase/v193-today.sql (the same, plus self-checks T1–T5). Kept in step by harness 138.
--
-- Round R101 (22 Dec, Peter: 4 a computer opens on Today; 9B "testing now" is heard from
-- within one hour; 10A a button on a phone). Two reads, for the Owner, a Team leader or the
-- Office of the business (a business of one: its Owner). Nothing is written or kept.
--
--   today_board(org, have)  — about once a minute while the page is open, so it reads only the
--       jobs that reached the cloud today (sessions_org_updated). The same answer as last time
--       is "same" and nothing else.
--   today_counts(org)       — when the page opens and every few minutes: jobs waiting for a
--       certificate, and the month's figures.
--
-- "Today" is the day in the UK. An item counts on the day it was logged (its `ts`, which every
-- phone writes as UTC text, 2026-12-22T14:06:00.000Z), so a job carried on from yesterday
-- counts only today's items, and one sent late counts on the day the work was done.
-- `at` is when the cloud last heard about the job: its own clock, never the phone's.

-- Who may look: refused patgo_today_signed_out, patgo_today_role.
create or replace function public._today_gate(o uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'patgo_today_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_today_role';
  end if;
end;
$$;

-- A moment as the phones write one, and only that: anything else is '' and never "today".
create or replace function public._today_text(v text)
returns text language sql immutable set search_path = '' as $$
  select case when v ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then v else '' end collate "C"
$$;

-- The start of a UK day, written the same way, so the two compare as text.
create or replace function public._today_from(d date)
returns text language sql stable set search_path = '' as $$
  select to_char((d::timestamp at time zone 'Europe/London') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') collate "C"
$$;

-- today_board(org, have) → {stamp, now, day, jobs, people}, or {same, now}
--   jobs    [{u, id, w who, s site line, g planned row, n items, f fails, ti / tf today's, at heard,
--             lk locked, la locked at}] — worked on, dated or locked today; 200 at most
--   people  [{u, n}] — everyone who tests there
create or replace function public.today_board(o uuid, have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; a text; z text; jobs jsonb; people jsonb; st text;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  a := public._today_from(d);
  z := public._today_from(d + 1);
  select coalesce(jsonb_agg(q.j order by q.at desc, q.id), '[]'::jsonb) into jobs from (
    select s.updated_at as at, s.id, jsonb_strip_nulls(jsonb_build_object(
             'u', s.user_id, 'id', s.id,
             'w', left(coalesce(nullif(btrim(m.name), ''), nullif(btrim(x.engineer), ''), 'Someone'), 80),
             's', left(coalesce(nullif(btrim(x.site), ''), nullif(btrim(x.name), ''), ''), 250),
             'g', x.given ->> 'id',
             'n', coalesce(s.n_items, 0), 'f', coalesce(s.n_fails, 0), 'ti', c.ti, 'tf', c.tf, 'at', s.updated_at,
             'lk', case when x.locked = 'true' then true end,
             'la', case when x.locked = 'true' then nullif(public._today_text(x."lockedAt"), '') end)) as j
      from public.sessions s
      left join public.memberships m on m.org_id = s.org_id and m.user_id = s.user_id
      -- the job's own fields, taken out of it once
      cross join lateral jsonb_to_record(s.doc) as x(site text, name text, engineer text, date text, locked text, "lockedAt" text, given jsonb, items jsonb)
      cross join lateral (
        select count(*)::int as ti, (count(*) filter (where it ->> 'result' = 'fail'))::int as tf
          from jsonb_array_elements(case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end) it
         where jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= a and public._today_text(it ->> 'ts') < z) c
     where s.org_id = o and not s.deleted and s.updated_at >= (d::timestamp at time zone 'Europe/London')
       and coalesce(s.n_items, 0) > 0
       and (c.ti > 0
            or left(x.date, 10) = to_char(d, 'YYYY-MM-DD')
            or (x.locked = 'true' and public._today_text(x."lockedAt") >= a and public._today_text(x."lockedAt") < z))
     order by s.updated_at desc, s.id limit 200) q;
  select coalesce(jsonb_agg(jsonb_build_object('u', m.user_id,
             'n', left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80))
           order by lower(coalesce(nullif(btrim(m.name), ''), u.email)), m.user_id), '[]'::jsonb) into people
    from public.memberships m join auth.users u on u.id = m.user_id
   where m.org_id = o and m.role in ('owner','team_leader','engineer');
  st := md5(d::text || jobs::text || people::text);
  if coalesce(have, '') = st then return jsonb_build_object('same', true, 'now', now()); end if;
  return jsonb_build_object('stamp', st, 'now', now(), 'day', d, 'jobs', jobs, 'people', people);
end;
$$;

-- today_counts(org) → {cert, redo, open, mi, mf}
--   cert  locked in the last 30 days with no certificate since, its own or a combined one
--   redo  corrected, or opened again, since its certificate — touched in the last 90 days
--   open  dated in the last 30 days, not locked, nothing sent today
--   mi mf items and fails logged this month
-- The certificate rules are the Jobs list's own (sync.js _syncCertBits, session.js). Older
-- jobs aren't counted: plenty are finished with a CSV, and would stand here for ever.
create or replace function public.today_counts(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; a text; since text; mon text; out_ jsonb;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  a := public._today_from(d);
  since := public._today_from(d - 30);
  mon := public._today_from(date_trunc('month', d)::date);
  with j as (
    select coalesce(s.n_items, 0) as n, s.updated_at,
           x.locked = 'true' as lk, public._today_text(x."lockedAt") as la, left(coalesce(x.date, ''), 10) as dt,
           coalesce(x."certNo", '') <> '' as cn, coalesce(x.combined ->> 'at', '') <> '' as cb,
           public._today_text(x."reportAt") as rp, public._today_text(x."correctedAt") as co, public._today_text(x.combined ->> 'at') as ca,
           case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end as items
      from public.sessions s
      cross join lateral jsonb_to_record(s.doc) as x(date text, locked text, "lockedAt" text, "certNo" text, "reportAt" text, "correctedAt" text, combined jsonb, items jsonb)
     where s.org_id = o and not s.deleted and s.updated_at >= ((d - 90)::timestamp at time zone 'Europe/London')
  ), k as (
    select j.*, coalesce(j.lk, false) as locked,
           j.rp <> '' and j.rp >= j.la as made,   -- numbering switched off: made, with no number
           (j.rp <> '' and j.co > j.rp) or (j.ca <> '' and (j.co > j.ca or j.la > j.ca)) as again
      from j
  )
  select jsonb_build_object(
      'cert', count(*) filter (where k.locked and not k.again and not k.cn and not k.cb and not k.made and k.n > 0
                                 and case when k.la <> '' then k.la >= since else k.dt >= to_char(d - 30, 'YYYY-MM-DD') end),
      'redo', count(*) filter (where k.locked and k.again),
      'open', count(*) filter (where not k.locked and k.n > 0 and k.dt >= to_char(d - 30, 'YYYY-MM-DD') and k.dt < to_char(d, 'YYYY-MM-DD')
                                 and k.updated_at < (d::timestamp at time zone 'Europe/London')),
      'mi', coalesce(sum(i.n), 0), 'mf', coalesce(sum(i.f), 0)) into out_
    from k cross join lateral (
      select count(*)::int as n, (count(*) filter (where it ->> 'result' = 'fail'))::int as f
        from jsonb_array_elements(k.items) it
       where jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= mon) i;
  return out_;
end;
$$;

revoke all on function public._today_gate(uuid), public._today_text(text), public._today_from(date) from public, anon, authenticated;
revoke all on function public.today_board(uuid, text), public.today_counts(uuid) from public, anon;
grant execute on function public.today_board(uuid, text), public.today_counts(uuid) to authenticated;
-- ================================================================ end V193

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

-- ================================================================ V200
-- Jobs that don't need a certificate. KEEP IN STEP with supabase/v200-no-certificate.sql (the
-- same, plus self-checks N1–N6). Kept in step by harness 146.
--
-- Round R106 (24 Dec, Peter: 1A 2A 3A 4A 5A 6B). A client or a site can say its jobs need no
-- certificate; a site can say the opposite of its client; a job can say the opposite of both.
-- 1A nothing is written into the jobs there: the answer is worked out when it is asked for —
--   the job's own (doc certNeed 'no' / 'yes'), else its site's, else its client's, else yes.
-- 3A places: the Owner, a Team leader, the Office (place_details, x). A locked job of anyone's:
--   the same three (cert_need); an engineer their own, on their phone, until it is locked.
-- A business that doesn't make PDF reports at all has none waiting.
-- ⚠ today_counts repeats the phone's rule (clients.js certNeedFinder). Change both.
-- ⚠ It RE-MAKES _place_json, _places_seed, _place_fold (V189), place_details, places_share
--   (V188), today_counts (V193) and people_jobs (V198): re-running any of those files puts the
--   older ones back → run this file again after.

alter table public.business_places add column if not exists cert text not null default '';   -- 'no' = needs none, 'yes' = needs one (a site, against its client)
do $cons$
begin
  if not exists (select 1 from pg_constraint where conname = 'business_places_cert') then
    alter table public.business_places add constraint business_places_cert
      check (cert in ('', 'no') or (cert = 'yes' and kind = 'site'));
  end if;
end
$cons$;

-- What a place, and a job, may say. Anything else is nothing said.
create or replace function public._place_cert(kind text, v text)
returns text language sql immutable set search_path = '' as $$
  select case when v = 'no' or (v = 'yes' and kind = 'site') then v else '' end
$$;
create or replace function public._job_cert(d jsonb)
returns text language sql immutable set search_path = '' as $$
  select case when d ->> 'certNeed' in ('no', 'yes') then d ->> 'certNeed' end
$$;

-- cert_need(holder, job, org, need) — a LOCKED job, anyone's: 'no', 'yes', or '' (as its site).
-- It says who and when (certNeedBy). Refused: patgo_certneed_signed_out, _bad, _gone, _moved,
-- _not_allowed, _unlocked (an unlocked one is its engineer's, on their phone).
create or replace function public.cert_need(holder uuid, job text, org uuid, need text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); s record; d jsonb; nm text; rl text; v text := coalesce(need, '');
begin
  if me is null then raise exception 'patgo_certneed_signed_out'; end if;
  if holder is null or job is null or v not in ('', 'no', 'yes') then raise exception 'patgo_certneed_bad'; end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted then raise exception 'patgo_certneed_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_certneed_moved'; end if;
  if s.org_id is null or coalesce(public.my_role(s.org_id), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_certneed_not_allowed';
  end if;
  d := s.doc;
  if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
    raise exception 'patgo_certneed_unlocked';
  end if;
  if coalesce(public._job_cert(d), '') <> v then
    select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), m.role into nm, rl
      from public.memberships m join auth.users u on u.id = m.user_id
     where m.org_id = s.org_id and m.user_id = me;
    d := (d - 'certNeed' - 'certNeedBy')
         || case when v = '' then '{}'::jsonb else jsonb_build_object('certNeed', v) end
         || jsonb_build_object('certNeedBy', jsonb_build_object(
              'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'name', left(coalesce(nm, 'Someone'), 80), 'role', rl));
    update public.sessions x set doc = d, last_modified = now() where x.user_id = holder and x.id = job;
  end if;
  return jsonb_build_object('doc', d);
end;
$$;

-- RE-MADE from V189: + x (cert), only when set.
create or replace function public._place_json(p public.business_places)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'o', p.org_id, 'id', p.id, 'k', left(p.kind, 1), 'c', p.client_id, 'n', p.name,
    't', nullif(p.notes, ''), 'b', nullif(p.notes_name, ''), 'a', p.notes_at,
    'cn', nullif(p.contact_name, ''), 'cp', nullif(p.contact_phone, ''), 'ce', nullif(p.contact_email, ''),
    'r', case when p.regular then true end, 'e', p.every, 'x', nullif(p.cert, ''),
    'db', nullif(p.details_name, ''), 'da', p.details_at,
    'ak', case when cardinality(p.aka) > 0 then to_jsonb(p.aka) end,
    'ap', case when cardinality(p.apart) > 0 then to_jsonb(p.apart) end))
$$;

-- RE-MADE from V188: + x.
create or replace function public.place_details(o uuid, place uuid, d jsonb, was jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; role text; r public.business_places; k text; cur jsonb; nv text;
        cn text; cp text; ce text; reg boolean; ev smallint; ct text;
begin
  who := public._place_gate(o, false);
  role := public.my_role(o);
  if d is null or jsonb_typeof(d) <> 'object' or d = '{}'::jsonb then raise exception 'patgo_place_bad'; end if;
  if was is null or jsonb_typeof(was) <> 'object' then was := '{}'::jsonb; end if;
  for k in select jsonb_object_keys(d) loop
    if k not in ('cn','cp','ce','r','e','x') then raise exception 'patgo_place_bad'; end if;
  end loop;
  select * into r from public.business_places p where p.id = place and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  -- 26A: an Engineer sets a site's contact, nothing else
  if role = 'engineer' and (r.kind <> 'site' or d ? 'r' or d ? 'e' or d ? 'x') then raise exception 'patgo_place_role'; end if;
  if r.kind <> 'site' and (d ? 'r' or d ? 'e') then raise exception 'patgo_place_bad'; end if;

  cn := r.contact_name; cp := r.contact_phone; ce := r.contact_email; reg := r.regular; ev := r.every; ct := r.cert;
  if d ? 'cn' then cn := public._place_contact('n', d ->> 'cn'); end if;
  if d ? 'cp' then cp := public._place_contact('p', d ->> 'cp'); end if;
  if d ? 'ce' then ce := public._place_contact('m', d ->> 'ce'); end if;
  if cn is null or cp is null or ce is null then raise exception 'patgo_place_bad'; end if;
  if d ? 'x' then
    ct := coalesce(d ->> 'x', '');
    if ct <> public._place_cert(r.kind, ct) then raise exception 'patgo_place_bad'; end if;
  end if;
  if d ? 'r' then
    if jsonb_typeof(d -> 'r') <> 'boolean' then raise exception 'patgo_place_bad'; end if;
    reg := (d ->> 'r')::boolean;
  end if;
  if d ? 'e' then
    if jsonb_typeof(d -> 'e') = 'null' then ev := null;
    elsif jsonb_typeof(d -> 'e') = 'number' and (d ->> 'e') ~ '^[0-9]{1,3}$' and (d ->> 'e')::int between 1 and 120 then ev := (d ->> 'e')::int;
    else raise exception 'patgo_place_bad';
    end if;
  end if;
  if not reg then ev := null; end if;          -- the period belongs to a Regular site

  -- Someone else changed a field being written since the writer looked: theirs back.
  cur := public._place_json(r);
  for k in select jsonb_object_keys(d) loop
    if coalesce(cur -> k, 'null'::jsonb) is distinct from coalesce(was -> k, 'null'::jsonb) then
      nv := null;
      if k = 'cn' then nv := cn; elsif k = 'cp' then nv := cp; elsif k = 'ce' then nv := ce;
      elsif k = 'r' then nv := reg::text; elsif k = 'e' then nv := ev::text; elsif k = 'x' then nv := ct; end if;
      -- …unless they changed it to what this writer wants anyway
      if coalesce(cur ->> k, case when k = 'r' then 'false' end, '') is distinct from coalesce(nv, case when k = 'r' then 'false' end, '') then
        return jsonb_build_object('changed', true, 'row', cur);
      end if;
    end if;
  end loop;

  if cn is distinct from r.contact_name or cp is distinct from r.contact_phone or ce is distinct from r.contact_email
     or reg is distinct from r.regular or ev is distinct from r.every or ct is distinct from r.cert then
    update public.business_places p
       set contact_name = cn, contact_phone = cp, contact_email = ce, regular = reg, every = ev, cert = ct,
           details_at = clock_timestamp(), details_by = auth.uid(), details_name = who
     where p.id = place returning * into r;
  end if;
  return jsonb_build_object('changed', false, 'row', public._place_json(r));
end;
$$;

-- RE-MADE from V188: a client's and a site's x go with the copy; only an empty one is filled.
create or replace function public.places_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c jsonb; s jsonb; cid uuid; sid uuid; t text; n0 integer; n1 integer; ev smallint;
begin
  who := public._place_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) = 0 then raise exception 'patgo_place_bad'; end if;
  select count(*) into n0 from public.business_places p where p.org_id = o;
  for c in select * from jsonb_array_elements(list) loop
    cid := null;
    if public._place_clean(c ->> 'name') <> '' then
      cid := public._place_put(o, 'client', null, c ->> 'name', null, who);
      update public.business_places p
         set contact_name  = case when p.contact_name  = '' then coalesce(public._place_contact('n', c ->> 'cn'), '') else p.contact_name end,
             contact_phone = case when p.contact_phone = '' then coalesce(public._place_contact('p', c ->> 'cp'), '') else p.contact_phone end,
             contact_email = case when p.contact_email = '' then coalesce(public._place_contact('m', c ->> 'ce'), '') else p.contact_email end,
             cert = case when p.cert = '' then public._place_cert('client', c ->> 'x') else p.cert end
       where p.id = cid;
    end if;
    if jsonb_typeof(c -> 'sites') = 'array' then
      for s in select * from jsonb_array_elements(c -> 'sites') loop
        continue when public._place_clean(s ->> 'name') = '';
        sid := public._place_put(o, 'site', cid, s ->> 'name', null, who);
        t := left(btrim(coalesce(s ->> 'notes', ''), E' \t\r\n'), 2400);
        if t <> '' then
          update public.business_places p
             set notes = t, notes_at = clock_timestamp(), notes_by = auth.uid(), notes_name = who
           where p.id = sid and p.notes = '';
        end if;
        ev := case when jsonb_typeof(s -> 'e') = 'number' and (s ->> 'e') ~ '^[0-9]{1,3}$'
                        and (s ->> 'e')::int between 1 and 120 then (s ->> 'e')::int end;
        update public.business_places p
           set contact_name  = case when p.contact_name  = '' then coalesce(public._place_contact('n', s ->> 'cn'), '') else p.contact_name end,
               contact_phone = case when p.contact_phone = '' then coalesce(public._place_contact('p', s ->> 'cp'), '') else p.contact_phone end,
               contact_email = case when p.contact_email = '' then coalesce(public._place_contact('m', s ->> 'ce'), '') else p.contact_email end,
               cert = case when p.cert = '' then public._place_cert('site', s ->> 'x') else p.cert end,
               regular = case when not p.regular and (s -> 'r') = 'true'::jsonb then true else p.regular end,
               every   = case when not p.regular and (s -> 'r') = 'true'::jsonb then ev else p.every end
         where p.id = sid;
      end loop;
    end if;
  end loop;
  select count(*) into n1 from public.business_places p where p.org_id = o;
  return jsonb_build_object('added', n1 - n0);
end;
$$;

-- RE-MADE from V189: the Owner's own record lends its cert too.
create or replace function public._places_seed(o uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare own uuid; j record; cid uuid; n0 integer; n1 integer;
begin
  if o is null or public.org_size(o) < 2 then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('patgo_places_seed'), hashtext(o::text));   -- two joins at once: one fills
  if exists (select 1 from public.business_places p where p.org_id = o) then return 0; end if;
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  select count(*) into n0 from public.business_places p where p.org_id = o;
  for j in
    select q.c, q.s from (
      select case when strpos(t, ' — ') > 0 then btrim(left(t, strpos(t, ' — ') - 1)) else '' end as c,
             case when strpos(t, ' — ') > 0 then btrim(substr(t, strpos(t, ' — ') + 3)) else t end as s
        from (select btrim(coalesce(x.doc ->> 'site', '')) as t from public.sessions x where x.org_id = o and not x.deleted) a
      union all
      select btrim(a.client), btrim(a.site) from public.assigned_jobs a where a.org_id = o and a.ended_at is null
    ) q
    where public._place_clean(q.c) <> '' or public._place_clean(q.s) <> ''
    group by q.c, q.s
    order by min(q.c), min(q.s)
    limit 4000
  loop
    cid := null;
    if public._place_clean(j.c) <> '' then cid := public._place_put(o, 'client', null, j.c, null, 'PATGo'); end if;
    if public._place_clean(j.s) <> '' then perform public._place_put(o, 'site', cid, j.s, null, 'PATGo'); end if;
  end loop;
  -- The Owner's own record of the same place lends its details (V98 notes, V188 contact, Regular, period).
  if own is not null then
    update public.business_places p
       set contact_name  = coalesce(public._place_contact('n', r.doc ->> 'contactName'), ''),
           contact_phone = coalesce(public._place_contact('p', r.doc ->> 'contactPhone'), ''),
           contact_email = coalesce(public._place_contact('m', r.doc ->> 'contactEmail'), ''),
           cert = public._place_cert('client', r.doc ->> 'certNeed')
      from public.records r
     where p.org_id = o and p.kind = 'client' and r.user_id = own and r.kind = 'client' and not r.deleted
       and public._place_key(r.doc ->> 'name') = p.key;
    update public.business_places p
       set notes = left(btrim(coalesce(r.doc ->> 'notes', ''), E' \t\r\n'), 2400),
           notes_at = case when btrim(coalesce(r.doc ->> 'notes', '')) <> '' then clock_timestamp() end,
           notes_name = case when btrim(coalesce(r.doc ->> 'notes', '')) <> '' then 'PATGo' else '' end,
           contact_name  = coalesce(public._place_contact('n', r.doc ->> 'contactName'), ''),
           contact_phone = coalesce(public._place_contact('p', r.doc ->> 'contactPhone'), ''),
           contact_email = coalesce(public._place_contact('m', r.doc ->> 'contactEmail'), ''),
           cert = public._place_cert('site', r.doc ->> 'certNeed'),
           regular = coalesce((r.doc -> 'regular') = 'true'::jsonb, false),
           every = case when (r.doc -> 'regular') = 'true'::jsonb and jsonb_typeof(r.doc -> 'every') = 'number'
                         and (r.doc ->> 'every') ~ '^[0-9]{1,3}$' and (r.doc ->> 'every')::int between 1 and 120
                        then (r.doc ->> 'every')::int end
      from public.records r
      left join public.records rc on rc.user_id = r.user_id and rc.kind = 'client' and not rc.deleted
                                  and rc.id = coalesce(r.doc ->> 'clientId', '')
     where p.org_id = o and p.kind = 'site' and r.user_id = own and r.kind = 'site' and not r.deleted
       and public._place_key(r.doc ->> 'name') = p.key
       and coalesce(public._place_key(rc.doc ->> 'name'), '')
           = coalesce((select c.key from public.business_places c where c.id = p.client_id), '');
  end if;
  select count(*) into n1 from public.business_places p where p.org_id = o;
  return n1 - n0;
end;
$$;

-- RE-MADE from V189: the place that stays keeps its own answer, else takes the other's.
create or replace function public._place_fold(keep uuid, gone uuid, take text[], join_notes boolean, nm text, who text)
returns public.business_places language plpgsql volatile security definer set search_path = '' as $$
declare k public.business_places; g public.business_places; ky text;
        cn text; cp text; ce text; nt text; reg boolean; ev smallint; ak text[]; ap uuid[];
begin
  select * into k from public.business_places p where p.id = keep for update;
  select * into g from public.business_places p where p.id = gone for update;
  cn := k.contact_name; cp := k.contact_phone; ce := k.contact_email;
  if 'contact' = any(take) and (g.contact_name <> '' or g.contact_phone <> '' or g.contact_email <> '') then
    cn := g.contact_name; cp := g.contact_phone; ce := g.contact_email;
  else
    if cn = '' then cn := g.contact_name; end if;
    if cp = '' then cp := g.contact_phone; end if;
    if ce = '' then ce := g.contact_email; end if;
  end if;
  nt := k.notes;
  if g.notes <> '' then
    if nt = '' or ('notes' = any(take)) then nt := g.notes;
    elsif join_notes and nt <> g.notes then nt := left(nt || E'\n\n' || g.notes, 2400);
    end if;
  end if;
  reg := k.regular; ev := k.every;
  if g.regular and (not k.regular or 'regular' = any(take)) then reg := true; ev := g.every; end if;
  ky := public._place_key(nm);
  ak := array(select distinct a from unnest(k.aka || g.aka || array[k.key, g.key]) a where a <> ky and a <> '' order by a);
  ak := ak[1:40];
  ap := array(select distinct a from unnest(k.apart || g.apart) a where a <> keep and a <> gone order by a);
  ap := ap[1:200];
  delete from public.business_places p where p.id = gone;
  update public.business_places p
     set name = nm, key = ky, aka = ak, apart = ap,
         contact_name = cn, contact_phone = cp, contact_email = ce,
         cert = case when k.cert = '' then g.cert else k.cert end, regular = reg, every = case when reg then ev end,
         details_at   = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then clock_timestamp() else p.details_at end,
         details_by   = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then auth.uid() else p.details_by end,
         details_name = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then who else p.details_name end,
         notes = nt,
         notes_at   = case when nt is distinct from k.notes then clock_timestamp() else p.notes_at end,
         notes_by   = case when nt is distinct from k.notes then auth.uid() else p.notes_by end,
         notes_name = case when nt is distinct from k.notes then who else p.notes_name end
   where p.id = keep
   returning * into k;
  return k;
end;
$$;

-- RE-MADE from V198: + the job's links and its own answer.
create or replace function public.people_jobs(o uuid, u uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare out_ jsonb;
begin
  perform public._people_gate(o);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', q.id, 'site', left(q.doc ->> 'site', 250), 'name', left(q.doc ->> 'name', 120), 'date', q.dt, 'engineer', left(q.doc ->> 'engineer', 80),
           'locked', q.doc ->> 'locked', 'certNo', q.doc ->> 'certNo', 'n_items', q.n_items, 'n_fails', q.n_fails,
           'rep', q.doc ->> 'reportAt', 'cor', q.doc ->> 'correctedAt', 'lk', q.doc ->> 'lockedAt',
           'clientId', q.doc ->> 'clientId', 'siteId', q.doc ->> 'siteId', 'need', public._job_cert(q.doc),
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

-- RE-MADE from V193: a job that needs no certificate isn't waiting for one.
create or replace function public.today_counts(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; a text; since text; mon text; out_ jsonb; own uuid; shared boolean; cs jsonb; off_ boolean;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  a := public._today_from(d);
  since := public._today_from(d - 30);
  mon := public._today_from(date_trunc('month', d)::date);
  -- V200: whose list says which places need no certificate (as retest_due), and whether the
  -- business makes certificates at all (PDF reports switched on).
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  shared := exists (select 1 from public.business_places p where p.org_id = o);
  select c.settings into cs from public.cert_settings c where c.org_id = o;
  if cs is null then
    select x.doc -> 'settings' into cs from public.records x
     where x.user_id = own and x.kind = 'settings' and x.id = 'settings_report' and not x.deleted;
  end if;
  off_ := (cs -> 'enabled') is distinct from 'true'::jsonb;
  with pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.key, p.aka, p.cert
      from public.business_places p where shared and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''), public._place_key(x.doc ->> 'name'),
           array(select public._place_key(e) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) e),
           public._place_cert(x.kind, x.doc ->> 'certNeed')
      from public.records x
     where not shared and x.user_id = own and x.kind in ('client', 'site') and not x.deleted
  ), j as (
    select public._job_cert(s.doc) as need, btrim(coalesce(s.doc ->> 'siteId', '')) as sid, btrim(coalesce(s.doc ->> 'clientId', '')) as cid,
           s.doc ->> 'site' as line, coalesce(s.n_items, 0) as n, s.updated_at,
           x.locked = 'true' as lk, public._today_text(x."lockedAt") as la, left(coalesce(x.date, ''), 10) as dt,
           coalesce(x."certNo", '') <> '' as cn, coalesce(x.combined ->> 'at', '') <> '' as cb,
           public._today_text(x."reportAt") as rp, public._today_text(x."correctedAt") as co, public._today_text(x.combined ->> 'at') as ca,
           case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end as items
      from public.sessions s
      cross join lateral jsonb_to_record(s.doc) as x(date text, locked text, "lockedAt" text, "certNo" text, "reportAt" text, "correctedAt" text, combined jsonb, items jsonb)
     where s.org_id = o and not s.deleted and s.updated_at >= ((d - 90)::timestamp at time zone 'Europe/London')
  ), k as (
    select j.*, coalesce(j.lk, false) as locked,
           j.rp <> '' and j.rp >= j.la as made,   -- numbering switched off: made, with no number
           (j.rp <> '' and j.co > j.rp) or (j.ca <> '' and (j.co > j.ca or j.la > j.ca)) as again
      from j
  ), w as (   -- what is waiting, then what its site or client says
    select k.*, k.locked and not k.again and not k.cn and not k.cb and not k.made and k.n > 0
           and case when k.la <> '' then k.la >= since else k.dt >= to_char(d - 30, 'YYYY-MM-DD') end as waits
      from k
  )
  select jsonb_build_object(
      'cert', count(*) filter (where k.waits and coalesce(k.need, pc.cert, case when off_ then 'no' end, 'yes') <> 'no'),
      'redo', count(*) filter (where k.locked and k.again),
      'open', count(*) filter (where not k.locked and k.n > 0 and k.dt >= to_char(d - 30, 'YYYY-MM-DD') and k.dt < to_char(d, 'YYYY-MM-DD')
                                 and k.updated_at < (d::timestamp at time zone 'Europe/London')),
      'mi', coalesce(sum(i.n), 0), 'mf', coalesce(sum(i.f), 0)) into out_
    from w k
    left join lateral (
      select coalesce(nullif(st.cert, ''), nullif(cl.cert, '')) as cert
        from (select 1) one
        cross join lateral public._job_place_keys(k.line) q
        left join lateral (
          select p.cid, p.cert from pl p
           where p.kind = 'site'
             and (p.id = k.sid
                  or (q.sk <> '' and (p.key = q.sk or q.sk = any(p.aka))
                      and case when q.ck = '' then p.cid is null
                               else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid and (c.key = q.ck or q.ck = any(c.aka))) end))
           order by (p.id = k.sid) desc, (p.key = q.sk) desc, p.id limit 1) st on true
        left join lateral (
          select c.cert from pl c
           where c.kind = 'client'
             and case when st.cert is not null then c.id = st.cid
                      else c.id = k.cid or (case when q.ck <> '' then q.ck else q.sk end) in (select c.key union all select unnest(c.aka)) end
           order by (c.id = k.cid) desc, (c.key = case when q.ck <> '' then q.ck else q.sk end) desc, c.id limit 1) cl on true
    ) pc on k.waits and k.need is null and exists (select 1 from pl where pl.cert <> '')
    cross join lateral (
      select count(*)::int as n, (count(*) filter (where it ->> 'result' = 'fail'))::int as f
        from jsonb_array_elements(k.items) it
       where jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= mon) i;
  return out_;
end;
$$;

revoke all on function public._place_cert(text, text), public._job_cert(jsonb), public._place_json(public.business_places),
  public._places_seed(uuid), public._place_fold(uuid, uuid, text[], boolean, text, text) from public, anon, authenticated;
revoke all on function public.cert_need(uuid, text, uuid, text), public.place_details(uuid, uuid, jsonb, jsonb), public.places_share(uuid, jsonb),
  public.people_jobs(uuid, uuid), public.today_counts(uuid) from public, anon;
grant execute on function public.cert_need(uuid, text, uuid, text), public.place_details(uuid, uuid, jsonb, jsonb), public.places_share(uuid, jsonb),
  public.people_jobs(uuid, uuid), public.today_counts(uuid) to authenticated;
-- ================================================================ end V200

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

-- ================================================================ V203
-- A business's testers: what they are, when they were calibrated, who has each one.
-- KEEP IN STEP with supabase/v203-testers.sql (the same, plus self-checks J1–J7).
-- Kept in step by harness 150.
--
-- Round R109 (24 Dec, Peter — 1A 2A 3A 4A "but optional field" 5A 6A 7A 8A).
-- HOW. One table, closed to the app: read and written only through the functions
-- below. The Owner, a Team leader and the Office add, change, remove and hand out
-- (2A); anyone who tests there says "I have this one" for themselves (3A), and it
-- moves off whoever had it. Each person's own testers (records) are untouched.
-- A job names its tester by id; what a LOCKED job prints is its own copy (V170), so
-- nothing here ever changes a finished certificate.

create table if not exists public.business_testers (
  id           uuid primary key,                                              -- the phone's own, so a second try is the same one
  org_id       uuid not null references public.organisations(id) on delete cascade,
  make         text not null default '' check (length(make) <= 80),
  model        text not null default '' check (length(model) <= 80),
  serial       text not null default '' check (length(serial) <= 60),
  cal_date     date,
  cal_cert     text not null default '' check (length(cal_cert) <= 80),
  cal_due      date,
  holder       uuid,                                                          -- who has it; null = nobody
  held_at      timestamptz,
  src          text not null default '',                                      -- the person's own saved tester it was copied from (8A)
  rev          integer not null default 1,                                    -- changes to its details, not to who has it
  changed_at   timestamptz not null default now(),
  changed_by   uuid,
  changed_name text not null default ''
);
create index if not exists business_testers_org on public.business_testers (org_id);
alter table public.business_testers enable row level security;
revoke all on public.business_testers from public, anon, authenticated;

-- Who is asking. `manage`: the Owner, a Team leader or the Office. Answers their name.
create or replace function public._tester_gate(o uuid, manage boolean)
returns text language plpgsql stable security definer set search_path = '' as $$
declare r text; nm text;
begin
  if auth.uid() is null then raise exception 'patgo_tester_signed_out'; end if;
  r := public.my_role(o);
  if r is null or (manage and r not in ('owner','team_leader','office')) then raise exception 'patgo_tester_role'; end if;
  if not public.can_upload(o) then raise exception 'patgo_tester_plan'; end if;
  select w.nm into nm from public._bin_who(o) w;
  return left(coalesce(nm, 'Someone'), 80);
end;
$$;

-- What someone is called in a business.
create or replace function public._tester_name(o uuid, u uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(coalesce(nullif(btrim(m.name), ''), split_part(x.email, '@', 1), ''), 80)
    from auth.users x left join public.memberships m on m.user_id = x.id and m.org_id = o where x.id = u
$$;

-- A date as the phones write one, or nothing. One that isn't a date is nothing.
create or replace function public._tester_date(v text)
returns date language plpgsql immutable set search_path = '' as $$
begin
  if v is null or v !~ '^(19|20)[0-9]{2}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  return make_date(substr(v, 1, 4)::integer, substr(v, 6, 2)::integer, substr(v, 9, 2)::integer);
exception when others then return null;
end;
$$;

-- One as the phone reads it. h / hn / ha: who has it, their name, since when.
create or replace function public._tester_row(t public.business_testers)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('o', t.org_id, 'id', t.id, 'mk', nullif(t.make, ''), 'md', nullif(t.model, ''), 'sn', nullif(t.serial, ''),
    'cd', to_char(t.cal_date, 'YYYY-MM-DD'), 'cc', nullif(t.cal_cert, ''), 'du', to_char(t.cal_due, 'YYYY-MM-DD'),
    'h', t.holder, 'hn', case when t.holder is not null then nullif(public._tester_name(t.org_id, t.holder), '') end, 'ha', t.held_at,
    's', nullif(t.src, ''), 'r', t.rev, 'b', nullif(t.changed_name, ''), 'a', t.changed_at))
$$;

-- May this person be given one there: they test for that business.
create or replace function public._tester_can_hold(o uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.org_id = o and m.user_id = u and m.role <> 'office')
$$;

-- Add one (was null) or change one (was = the rev looked at). d: {mk, md, sn, cd, cc, du},
-- the whole set, and h ('' = nobody) only when who has it is being changed too. Answers
-- {"changed": false, "row"}, or {"changed": true, "row": theirs} with nothing written.
-- Refused: patgo_tester_signed_out / _role / _plan / _bad / _who / _same / _gone / _full.
create or replace function public.tester_save(o uuid, entry uuid, d jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; t public.business_testers; mk text; md text; sn text; cc text; cd date; du date; hv uuid; sets boolean := false;
begin
  who := public._tester_gate(o, true);
  if entry is null or d is null or jsonb_typeof(d) <> 'object' then raise exception 'patgo_tester_bad'; end if;
  perform pg_advisory_xact_lock(hashtextextended('patgo_testers:' || o::text, 0));
  mk := btrim(left(public._place_clean(d ->> 'mk'), 80)); md := btrim(left(public._place_clean(d ->> 'md'), 80));
  sn := btrim(left(public._place_clean(d ->> 'sn'), 60)); cc := btrim(left(public._place_clean(d ->> 'cc'), 80));
  cd := public._tester_date(d ->> 'cd'); du := public._tester_date(d ->> 'du');
  if coalesce(mk, '') = '' and coalesce(md, '') = '' then raise exception 'patgo_tester_bad'; end if;
  if (coalesce(d ->> 'cd', '') <> '' and cd is null) or (coalesce(d ->> 'du', '') <> '' and du is null) then raise exception 'patgo_tester_bad'; end if;
  if d ? 'h' then
    sets := true;
    if coalesce(d ->> 'h', '') <> '' then
      if (d ->> 'h') !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then raise exception 'patgo_tester_who'; end if;
      hv := (d ->> 'h')::uuid;
      if not public._tester_can_hold(o, hv) then raise exception 'patgo_tester_who'; end if;
    end if;
  end if;
  select * into t from public.business_testers x where x.id = entry for update;
  if found and t.org_id <> o then raise exception 'patgo_tester_bad'; end if;
  if found and was is null then return jsonb_build_object('changed', false, 'row', public._tester_row(t)); end if;   -- a lost answer, tried again
  if not found and was is not null then raise exception 'patgo_tester_gone'; end if;
  if was is not null and t.rev <> was then return jsonb_build_object('changed', true, 'row', public._tester_row(t)); end if;
  if coalesce(sn, '') <> '' and exists (select 1 from public.business_testers x where x.org_id = o and x.id <> entry
      and lower(x.serial) = lower(sn) and lower(x.make) = lower(coalesce(mk, '')) and lower(x.model) = lower(coalesce(md, ''))) then
    raise exception 'patgo_tester_same';
  end if;
  if was is null then
    if (select count(*) from public.business_testers x where x.org_id = o) >= 200 then raise exception 'patgo_tester_full'; end if;
    insert into public.business_testers (id, org_id, make, model, serial, cal_date, cal_cert, cal_due, holder, held_at, changed_by, changed_name)
      values (entry, o, coalesce(mk, ''), coalesce(md, ''), coalesce(sn, ''), cd, coalesce(cc, ''), du, hv, case when hv is not null then clock_timestamp() end, auth.uid(), who)
      returning * into t;
  else
    update public.business_testers x set make = coalesce(mk, ''), model = coalesce(md, ''), serial = coalesce(sn, ''), cal_date = cd, cal_cert = coalesce(cc, ''), cal_due = du,
        holder = case when sets then hv else x.holder end, held_at = case when sets then clock_timestamp() else x.held_at end,
        rev = x.rev + 1, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
      where x.id = entry returning * into t;
  end if;
  return jsonb_build_object('changed', false, 'row', public._tester_row(t));
end;
$$;

-- 3A: "I have this one" (who = me), "I haven't got it any more" (who null, mine only), or
-- the office handing it to somebody. `ago`: how many seconds since it was said, for one
-- said with no signal — a change made since then stands. Answers {"changed", "row"}.
create or replace function public.tester_hold(o uuid, entry uuid, who uuid, ago integer default 0)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.business_testers; at timestamptz := clock_timestamp() - make_interval(secs => least(greatest(coalesce(ago, 0), 0), 31536000)); boss boolean;
begin
  perform public._tester_gate(o, false);
  boss := public.my_role(o) in ('owner','team_leader','office');
  select * into t from public.business_testers x where x.id = entry and x.org_id = o for update;
  if not found then raise exception 'patgo_tester_gone'; end if;
  if not boss and who is not null and who <> me then raise exception 'patgo_tester_role'; end if;
  if who is not null and not public._tester_can_hold(o, who) then raise exception 'patgo_tester_who'; end if;
  if t.held_at > at then return jsonb_build_object('changed', true, 'row', public._tester_row(t)); end if;
  if not boss and who is null and t.holder is distinct from me then
    return jsonb_build_object('changed', t.holder is not null, 'row', public._tester_row(t));   -- not theirs to put down
  end if;
  update public.business_testers x set holder = who, held_at = at where x.id = entry returning * into t;
  return jsonb_build_object('changed', false, 'row', public._tester_row(t));
end;
$$;

-- Take one off the list. Jobs that used it keep their own copy of its details.
create or replace function public.tester_remove(o uuid, entry uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._tester_gate(o, true);
  delete from public.business_testers x where x.id = entry and x.org_id = o;
  if not found then raise exception 'patgo_tester_gone'; end if;
  return true;
end;
$$;

-- 8A: the testers people have already saved for themselves and aren't on the list yet —
-- only of people who work purely for this business (it is their main one). Used by the two below.
create or replace function public._testers_found(o uuid)
returns table (u uuid, id text, doc jsonb, used boolean) language sql stable security definer set search_path = '' as $$
  select r.user_id, r.id, r.doc, coalesce(s.doc ->> 'instrumentId' = r.id, false)
    from public.memberships m
    join public.records r on r.user_id = m.user_id and r.kind = 'instrument' and not r.deleted
    left join public.records s on s.user_id = m.user_id and s.kind = 'settings' and s.id = 'settings_instrument' and not s.deleted
   where m.org_id = o and m.is_default and m.role <> 'office' and jsonb_typeof(r.doc) = 'object'
     and (coalesce(btrim(r.doc ->> 'make'), '') <> '' or coalesce(btrim(r.doc ->> 'model'), '') <> '')
     and not exists (select 1 from public.business_testers t where t.org_id = o and t.src = r.id)
$$;

-- For the page of somebody who may change the list: who can have one, and (the Owner) 8A's.
create or replace function public.testers_setup(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ppl jsonb; f jsonb := '[]'::jsonb;
begin
  perform public._tester_gate(o, true);
  select coalesce(jsonb_agg(jsonb_build_object('u', m.user_id, 'n', public._tester_name(o, m.user_id)) order by lower(public._tester_name(o, m.user_id)), m.user_id), '[]'::jsonb)
    into ppl from public.memberships m where m.org_id = o and m.role <> 'office';
  if public.my_role(o) = 'owner' then
    select coalesce(jsonb_agg(jsonb_build_object('u', x.u, 'n', public._tester_name(o, x.u), 'id', x.id, 'use', x.used,
        'mk', left(coalesce(x.doc ->> 'make', ''), 80), 'md', left(coalesce(x.doc ->> 'model', ''), 80), 'sn', left(coalesce(x.doc ->> 'serial', ''), 60),
        'du', to_char(public._tester_date(x.doc ->> 'calDue'), 'YYYY-MM-DD')) order by lower(public._tester_name(o, x.u)), x.u, x.used desc, x.id), '[]'::jsonb)
      into f from (select * from public._testers_found(o) limit 200) x;
  end if;
  return jsonb_build_object('people', ppl, 'found', f);
end;
$$;

-- 8A: the Owner ticks which of those are the business's — [{"u", "id"}]. A copy is taken; the
-- one somebody has in use starts as theirs to have.
create or replace function public.testers_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare nm text; x record; n integer := 0;
begin
  nm := public._tester_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_tester_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) = 0 then raise exception 'patgo_tester_bad'; end if;
  perform pg_advisory_xact_lock(hashtextextended('patgo_testers:' || o::text, 0));
  for x in select f.* from public._testers_found(o) f
            where exists (select 1 from jsonb_array_elements(list) e where e ->> 'u' = f.u::text and e ->> 'id' = f.id) loop
    if (select count(*) from public.business_testers t where t.org_id = o) >= 200 then raise exception 'patgo_tester_full'; end if;
    insert into public.business_testers (id, org_id, make, model, serial, cal_date, cal_cert, cal_due, holder, held_at, src, changed_by, changed_name)
      values (gen_random_uuid(), o, btrim(left(public._place_clean(coalesce(x.doc ->> 'make', '')), 80)), btrim(left(public._place_clean(coalesce(x.doc ->> 'model', '')), 80)),
        btrim(left(public._place_clean(coalesce(x.doc ->> 'serial', '')), 60)), public._tester_date(x.doc ->> 'calDate'),
        btrim(left(public._place_clean(coalesce(x.doc ->> 'calCertNo', '')), 80)), public._tester_date(x.doc ->> 'calDue'),
        case when x.used then x.u end, case when x.used then clock_timestamp() end, x.id, auth.uid(), nm);
    n := n + 1;
  end loop;
  return jsonb_build_object('added', n);
end;
$$;

-- The phone's read: the testers of every business I'm in, as ONE value. `have` is the
-- stamp of what the phone holds: the same → {"same": true} and nothing is sent again.
create or replace function public.business_testers(have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; s text;
begin
  select coalesce(jsonb_agg(public._tester_row(x) order by x.org_id, lower(x.make), lower(x.model), lower(x.serial), x.id), '[]'::jsonb) into rows
    from public.business_testers x join public.memberships m on m.org_id = x.org_id and m.user_id = auth.uid();
  s := md5(rows::text);
  if s = have then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', s, 'rows', rows);
end;
$$;

-- Somebody who leaves, or goes over to the Office, hasn't got one any more.
create or replace function public.tester_let_go()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.role <> 'office' then return null; end if;
  update public.business_testers t set holder = null, held_at = clock_timestamp() where t.org_id = old.org_id and t.holder = old.user_id;
  return null;
end;
$$;
drop trigger if exists tester_let_go on public.memberships;
create trigger tester_let_go after delete or update of role on public.memberships
  for each row execute function public.tester_let_go();

-- V202's History: a line for each one added, changed, passed on or removed. As every
-- history trigger, a fault in it never stops the change (its name keeps clear of V202's own count).
create or replace function public.tester_history()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare c jsonb := '[]'::jsonb; nm text; e record;
begin
  begin
    if tg_op = 'DELETE' then
      perform public._history_add(old.org_id, 'setup', 'tester_gone', jsonb_build_object('w', btrim(old.make || ' ' || old.model), 'sn', nullif(old.serial, '')));
      return null;
    end if;
    nm := btrim(new.make || ' ' || new.model);
    if tg_op = 'INSERT' then
      perform public._history_add(new.org_id, 'setup', 'tester_new', jsonb_build_object('w', nm, 'sn', nullif(new.serial, ''),
        'y', case when new.holder is not null then public._tester_name(new.org_id, new.holder) end));
      return null;
    end if;
    for e in select * from (values ('make', old.make, new.make), ('model', old.model, new.model), ('serial', old.serial, new.serial),
        ('calDate', coalesce(old.cal_date::text, ''), coalesce(new.cal_date::text, '')), ('calCertNo', old.cal_cert, new.cal_cert),
        ('calDue', coalesce(old.cal_due::text, ''), coalesce(new.cal_due::text, ''))) v(f, x, y) where v.x <> v.y loop
      c := c || jsonb_build_array(jsonb_build_object('f', e.f, 'x', e.x, 'y', e.y));
    end loop;
    if c <> '[]'::jsonb then
      perform public._history_add(new.org_id, 'setup', 'tester', jsonb_build_object('w', nm, 'sn', nullif(new.serial, ''), 'ch', c));
    end if;
    if new.holder is distinct from old.holder then
      perform public._history_add(new.org_id, 'setup', 'tester_held', jsonb_build_object('w', nm, 'sn', nullif(new.serial, ''), 'u', new.holder,
        'x', case when old.holder is not null then nullif(public._tester_name(old.org_id, old.holder), '') end,
        'y', case when new.holder is not null then nullif(public._tester_name(new.org_id, new.holder), '') end));
    end if;
  exception when others then
    raise warning 'patgo history (tester): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists tester_history on public.business_testers;
create trigger tester_history after insert or update or delete on public.business_testers
  for each row execute function public.tester_history();

-- cert_tester (V171.1) again: the tester a job names may be one of the business's, and its
-- serial number goes with it. Everything else as it was.
create or replace function public.cert_tester(holder uuid, job text, org uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  d jsonb;
  inst jsonb;
  src text;
  iid text;
  n int;
  bt public.business_testers;
begin
  if me is null then raise exception 'patgo_certtester_signed_out'; end if;
  if holder is null or job is null then raise exception 'patgo_certtester_bad'; end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted then raise exception 'patgo_certtester_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_certtester_moved'; end if;
  if s.org_id is null or coalesce(public.my_role(s.org_id), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_certtester_not_allowed';
  end if;
  d := s.doc;
  if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
    raise exception 'patgo_certtester_unlocked';
  end if;
  if jsonb_typeof(d -> 'tester') = 'object' then
    return jsonb_build_object('doc', d, 'from', 'job');
  end if;
  iid := case when jsonb_typeof(d -> 'instrumentId') = 'string' then nullif(d ->> 'instrumentId', '') end;
  if iid is not null then
    select r.doc into inst from public.records r
      where r.user_id = holder and r.kind = 'instrument' and r.id = iid and not r.deleted;
    if inst is not null then src := 'instrument'; end if;
    if inst is null then   -- V203: one of the business's
      select t.* into bt from public.business_testers t where t.id::text = iid and t.org_id = s.org_id;
      if found then
        inst := jsonb_build_object('make', bt.make, 'model', bt.model, 'serial', bt.serial, 'calDate', coalesce(bt.cal_date::text, ''), 'calCertNo', bt.cal_cert, 'calDue', coalesce(bt.cal_due::text, ''));
        src := 'business';
      end if;
    end if;
    if inst is null and jsonb_typeof(d -> 'instrumentSnapshot') = 'object' then
      inst := d -> 'instrumentSnapshot'; src := 'snapshot';
    end if;
  else
    select r.doc ->> 'instrumentId' into iid from public.records r
      where r.user_id = holder and r.kind = 'settings' and r.id = 'settings_instrument' and not r.deleted;
    if nullif(iid, '') is not null then
      select r.doc into inst from public.records r
        where r.user_id = holder and r.kind = 'instrument' and r.id = iid and not r.deleted;
      if inst is not null then src := 'in use'; end if;
    end if;
    if inst is null then
      select count(*) into n from public.records r where r.user_id = holder and r.kind = 'instrument' and not r.deleted;
      if n = 1 then
        select r.doc into inst from public.records r where r.user_id = holder and r.kind = 'instrument' and not r.deleted;
        src := 'only';
      end if;
    end if;
  end if;
  if jsonb_typeof(inst) is distinct from 'object' then raise exception 'patgo_certtester_none'; end if;
  d := d || jsonb_build_object('tester', jsonb_build_object(
    'make',      case when jsonb_typeof(inst -> 'make') = 'string' then left(inst ->> 'make', 200) else '' end,
    'model',     case when jsonb_typeof(inst -> 'model') = 'string' then left(inst ->> 'model', 200) else '' end,
    'calDate',   case when jsonb_typeof(inst -> 'calDate') = 'string' then left(inst ->> 'calDate', 40) else '' end,
    'calCertNo', case when jsonb_typeof(inst -> 'calCertNo') = 'string' then left(inst ->> 'calCertNo', 200) else '' end,
    'calDue',    case when jsonb_typeof(inst -> 'calDue') = 'string' then left(inst ->> 'calDue', 40) else '' end,
    'at',        case when jsonb_typeof(d -> 'lockedAt') = 'string' then d ->> 'lockedAt'
                      else to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end)
    || case when jsonb_typeof(inst -> 'serial') = 'string' and btrim(inst ->> 'serial') <> '' then jsonb_build_object('serial', left(btrim(inst ->> 'serial'), 60)) else '{}'::jsonb end);
  update public.sessions x set doc = d, last_modified = now() where x.user_id = holder and x.id = job;
  return jsonb_build_object('doc', d, 'from', src);
end;
$$;
revoke all on function public.cert_tester(uuid, text, uuid) from public, anon;
grant execute on function public.cert_tester(uuid, text, uuid) to authenticated;

revoke all on function public._tester_gate(uuid, boolean), public._tester_name(uuid, uuid), public._tester_date(text), public._tester_row(public.business_testers),
  public._tester_can_hold(uuid, uuid), public._testers_found(uuid), public.tester_let_go(), public.tester_history() from public, anon, authenticated;
revoke all on function public.tester_save(uuid, uuid, jsonb, integer), public.tester_hold(uuid, uuid, uuid, integer), public.tester_remove(uuid, uuid),
  public.testers_setup(uuid), public.testers_share(uuid, jsonb), public.business_testers(text) from public, anon;
grant execute on function public.tester_save(uuid, uuid, jsonb, integer), public.tester_hold(uuid, uuid, uuid, integer), public.tester_remove(uuid, uuid),
  public.testers_setup(uuid), public.testers_share(uuid, jsonb), public.business_testers(text) to authenticated;
-- ================================================================ end V203

-- ================================================================ V206
-- What the full test found that the cloud has a part in. KEEP IN STEP with
-- supabase/v206-full-test.sql (the same, plus self-checks K1–K8). Kept in step by harness 153.
--
-- Round R112 (24 Dec, Peter chose each fix from the list). In the order below:
--   u2       a certificate number is never given out twice, whatever the next number is set to
--   u7       a client or site renamed keeps the old name behind it, so its earlier jobs stay its own
--   c12      the Office sees Recently deleted; only the Owner puts back or deletes for good, as before
--   b3 c2 c3 c4  Today counts certificates by the same rules as the Jobs list, however old the job
--   b11 c14  History: numbers given out, the next number changed, and four things said wrongly
-- ⚠ It makes these again: cert_settings_save, cert_take, combine_save, place_edit, bin_list,
--   today_counts and five history triggers. An older file of theirs run again (v170, v176, v183,
--   v184, v172, v193, v200, v202) puts the older one back: run v206-full-test.sql again after it.

-- ------------------------------------------------------------ certificate numbers (u2)
-- The highest number the business has used after `pre`, as printed: on its jobs, its combined
-- certificates, what is in Recently deleted, and any job since deleted that History remembers.
create or replace function public._cert_high(o uuid, pre text)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(max(substr(x.no, length(coalesce(pre, '')) + 1)::integer), 0) from (
    select s.doc ->> 'certNo' as no from public.sessions s where s.org_id = o
    union all select c.cert_no from public.combined_certs c where c.org_id = o
    union all select b.doc ->> 'certNo' from public.job_bin b where b.org_id = o
    union all select h.d ->> 'no' from public.history h where h.org_id = o and h.d ? 'no') x
   where left(x.no, length(coalesce(pre, ''))) = coalesce(pre, '')
     and substr(x.no, length(coalesce(pre, '')) + 1) ~ '^[0-9]{1,9}$'
$$;
-- What is printed in front of a number this year, by these settings.
create or replace function public._cert_pre(s jsonb)
returns text language sql stable set search_path = '' as $$
  select regexp_replace(coalesce(s ->> 'certPrefix', ''), '\{year\}', to_char(now() at time zone 'Europe/London', 'YYYY'), 'gi')
$$;
-- The next number, taken. One already used with this prefix is stepped over. ⚠ A prefix with the
-- year in it has a series a year: for a job of another year the settings' own counter is left alone.
create or replace function public._cert_next(o uuid, pre text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare r public.cert_settings; hi integer; got integer;
begin
  perform public._cert_row(o);
  select * into r from public.cert_settings c where c.org_id = o for update;
  got := r.next_no;
  if pre is not null then
    hi := public._cert_high(o, pre);
    if got <= hi and exists (
        select 1 from (select s.doc ->> 'certNo' as no from public.sessions s where s.org_id = o
                       union all select c.cert_no from public.combined_certs c where c.org_id = o
                       union all select b.doc ->> 'certNo' from public.job_bin b where b.org_id = o
                       union all select h.d ->> 'no' from public.history h where h.org_id = o and h.d ? 'no') x
         where left(x.no, length(pre)) = pre and substr(x.no, length(pre) + 1) ~ '^[0-9]{1,9}$'
           and substr(x.no, length(pre) + 1)::integer = got) then
      got := hi + 1;
      if pre <> public._cert_pre(r.settings) then return got; end if;
    end if;
  end if;
  update public.cert_settings set next_no = got + 1 where org_id = o;
  return got;
end;
$$;
-- The lowest next number that repeats nothing: asked before a lower one is saved.
create or replace function public.cert_lowest(o uuid, pre text)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(public.my_role(o), '') not in ('owner','office') then
    raise exception 'patgo_cert_not_allowed' using errcode = '42501';
  end if;
  return public._cert_high(o, left(coalesce(pre, ''), 60)) + 1;
end;
$$;

-- RE-MADE from V170: a next number at or below one given out becomes the lowest that is free, and
-- a change to it is in History.
create or replace function public.cert_settings_save(o uuid, s jsonb, n integer default null)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare at timestamptz; was integer; pre text;
begin
  if auth.uid() is null or coalesce(public.my_role(o), '') not in ('owner','office') then
    raise exception 'patgo_cert_not_allowed' using errcode = '42501';
  end if;
  if s is null or jsonb_typeof(s) <> 'object' or octet_length(s::text) > 1500000 then
    raise exception 'patgo_cert_bad' using errcode = '22023';
  end if;
  if n is not null and (n < 1 or n > 999999999) then raise exception 'patgo_cert_bad' using errcode = '22023'; end if;
  perform public._cert_row(o);
  select c.next_no into was from public.cert_settings c where c.org_id = o for update;
  if n is not null then
    pre := public._cert_pre(s);
    n := greatest(n, public._cert_high(o, pre) + 1);
  end if;
  update public.cert_settings
     set settings = s - 'certNextNumber' - 'certSetAt',
         next_no = coalesce(n, next_no), updated_at = now(), updated_by = auth.uid()
   where org_id = o
  returning updated_at into at;
  if n is not null and n <> was then
    begin
      perform public._history_add(o, 'setup', 'certnum', jsonb_build_object('x', was, 'y', n, 'pre', left(pre, 60)));
    exception when others then
      raise warning 'patgo history (next number): %', sqlerrm;
    end;
  end if;
  return at;
end;
$$;

-- RE-MADE from V170, with `pre`: what is printed in front of it. A phone before V206 sends none, and
-- gets the counter as it always did.
drop function if exists public.cert_take(uuid);
create or replace function public.cert_take(o uuid, pre text default null)
returns integer language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(public.my_role(o), '') not in ('owner','team_leader','office') then
    raise exception 'patgo_cert_not_allowed' using errcode = '42501';
  end if;
  return public._cert_next(o, left(pre, 60));
end;
$$;

-- RE-MADE from V184: its number comes the same way. Nothing else in it changes.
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
    got := public._cert_next(org, coalesce(prefix, ''));   -- V206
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

-- ------------------------------------------------------------ a rename keeps the old name (u7)
-- RE-MADE from V176. As places_merge does with the name that goes (V189 2A): a job is never
-- rewritten, so its site is found by the name it was tested under.
create or replace function public.place_edit(o uuid, place uuid, name text, parent uuid default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r public.business_places; nm text := public._place_clean(place_edit.name);
begin
  perform public._place_gate(o, true);
  if nm = '' then raise exception 'patgo_place_bad'; end if;
  select * into r from public.business_places p where p.id = place and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  if r.kind = 'client' then parent := null;
  elsif parent is not null and not exists (select 1 from public.business_places p
      where p.id = parent and p.org_id = o and p.kind = 'client') then
    raise exception 'patgo_place_gone';
  end if;
  begin
    update public.business_places p set name = nm, key = public._place_key(nm), client_id = parent,
           aka = (array(select distinct a from unnest(array[r.key] || p.aka) a where a <> public._place_key(nm) and a <> '' order by a))[1:40]
     where p.id = place;
  exception when unique_violation then raise exception 'patgo_place_same';
  end;
  return true;
end;
$$;

-- The renames History has seen since V202, put right the same way. Again changes nothing.
update public.business_places p
   set aka = (array(select distinct a from unnest(p.aka || q.old) a where a <> p.key and a <> '' order by a))[1:40]
  from (select p2.id, array_agg(distinct public._place_key(e ->> 'x')) as old
          from public.business_places p2
          join public.history h on h.org_id = p2.org_id and h.k = 'place' and h.d ->> 's' = p2.kind
          cross join lateral jsonb_array_elements(case when jsonb_typeof(h.d -> 'ch') = 'array' then h.d -> 'ch' else '[]'::jsonb end) e
         where e ->> 'f' = 'name' and public._place_key(e ->> 'y') = p2.key and coalesce(e ->> 'x', '') <> ''
         group by p2.id) q
 where q.id = p.id and not (q.old <@ (p.aka || p.key));

-- ------------------------------------------------------------ Recently deleted (c12)
-- RE-MADE from V172: the Office sees its business's too (Peter, 24 Dec). bin_restore and bin_forget
-- still ask _bin_mine: the Owner only.
create or replace function public.bin_list()
returns table (n bigint, user_id uuid, id text, org_id uuid, org_name text,
               site text, name text, job_date text, engineer text,
               items integer, fails integer, photos integer, cert_no text, locked boolean,
               binned_at timestamptz, binned_name text, binned_role text, by_you boolean,
               purge_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.n, b.user_id, b.id, b.org_id, coalesce(o.name, ''),
         coalesce(b.doc ->> 'site', ''), coalesce(b.doc ->> 'name', ''), coalesce(b.doc ->> 'date', ''),
         coalesce(nullif(btrim(m.name), ''), nullif(b.doc ->> 'engineer', ''), split_part(u.email, '@', 1), ''),
         public.job_item_count(b.doc),
         (select count(*)::integer from jsonb_array_elements(case when jsonb_typeof(b.doc -> 'items') = 'array' then b.doc -> 'items' else '[]'::jsonb end) e
           where e ->> 'result' = 'fail'),
         jsonb_array_length(b.photos), nullif(b.doc ->> 'certNo', ''), (b.doc -> 'locked') = 'true'::jsonb,
         b.binned_at, b.binned_name, b.binned_role, b.binned_by is not distinct from auth.uid(), b.purge_at
  from public.job_bin b
  left join public.organisations o on o.id = b.org_id
  left join public.memberships m on m.org_id = b.org_id and m.user_id = b.user_id
  left join auth.users u on u.id = b.user_id
  where b.restored_at is null and b.gone_at is null and auth.uid() is not null
    and (public._bin_mine(b.org_id) or coalesce(public.my_role(b.org_id) = 'office', false))
  order by b.binned_at desc, b.n desc
  limit 500
$$;

-- ------------------------------------------------------------ Today's counts (b3, c2, c3, c4)
-- RE-MADE from V200, by the Jobs list's own rules (settings-actions.js cloudJobsModel, sync.js
-- _syncRedo): change both. A job on a combined certificate has one, sent yet or not; one locked again
-- since its certificate needs it made again; so does every job on a combined one gone out of date;
-- and nothing is left out for being more than 30 days old.
create or replace function public.today_counts(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; mon text; out_ jsonb; own uuid; shared boolean; cs jsonb; off_ boolean;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  mon := public._today_from(date_trunc('month', d)::date);
  -- V200: whose list says which places need no certificate (as retest_due), and whether the
  -- business makes certificates at all (PDF reports switched on).
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  shared := exists (select 1 from public.business_places p where p.org_id = o);
  select c.settings into cs from public.cert_settings c where c.org_id = o;
  if cs is null then
    select x.doc -> 'settings' into cs from public.records x
     where x.user_id = own and x.kind = 'settings' and x.id = 'settings_report' and not x.deleted;
  end if;
  off_ := (cs -> 'enabled') is distinct from 'true'::jsonb;
  with pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.key, p.aka, p.cert
      from public.business_places p where shared and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''), public._place_key(x.doc ->> 'name'),
           array(select public._place_key(e) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) e),
           public._place_cert(x.kind, x.doc ->> 'certNeed')
      from public.records x
     where not shared and x.user_id = own and x.kind in ('client', 'site') and not x.deleted
  ), f as (   -- every job there: a certificate is owed however old the job is
    select s.user_id, s.id, public._job_cert(s.doc) as need, btrim(coalesce(s.doc ->> 'siteId', '')) as sid, btrim(coalesce(s.doc ->> 'clientId', '')) as cid,
           s.doc ->> 'site' as line, coalesce(s.n_items, 0) as n, s.updated_at,
           coalesce(x.locked = 'true', false) as locked, public._today_text(x."lockedAt") as la, left(coalesce(x.date, ''), 10) as dt,
           coalesce(x."certNo", '') <> '' as cn, coalesce(x.combined ->> 'no', x.combined ->> 'at', '') <> '' as cb, x.combined ->> 'id' as ci,
           public._today_text(x."reportAt") as rp, public._today_text(x."correctedAt") as co, public._today_text(x.combined ->> 'at') as ca
      from public.sessions s
      cross join lateral jsonb_to_record(s.doc) as x(date text, locked text, "lockedAt" text, "certNo" text, "reportAt" text, "correctedAt" text, combined jsonb)
     where s.org_id = o and not s.deleted and coalesce(s.n_items, 0) > 0
  ), g as (
    select f.*, f.rp <> '' and f.rp >= f.la as made,   -- numbering switched off: made, with no number
           -- made, and corrected or locked again since; or on a combined one that any of its jobs has put out of date
           f.rp <> '' and (f.co > f.rp or f.la > f.rp) as redo,
           f.ca <> '' and (not f.locked or f.co > f.ca or f.la > f.ca) as stale
      from f
  ), k as (
    select g.*, g.redo or (g.ca <> '' and coalesce(bool_or(g.stale) over (partition by g.ci), false)) as again from g
  ), w as (   -- what is waiting, then what its site or client says
    select k.*, k.locked and not k.again and not k.cn and not k.cb and not k.made as waits from k
  ), i as (   -- items tested this month: only a job touched lately can hold one
    select count(*)::int as n, (count(*) filter (where it ->> 'result' = 'fail'))::int as f
      from public.sessions s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.doc -> 'items') = 'array' then s.doc -> 'items' else '[]'::jsonb end) it
     where s.org_id = o and not s.deleted and s.updated_at >= ((d - 90)::timestamp at time zone 'Europe/London')
       and jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= mon
  )
  select jsonb_build_object(
      'cert', count(*) filter (where k.waits and coalesce(k.need, pc.cert, case when off_ then 'no' end, 'yes') <> 'no'),
      'redo', count(*) filter (where k.locked and k.again),
      'open', count(*) filter (where not k.locked and k.dt >= to_char(d - 30, 'YYYY-MM-DD') and k.dt < to_char(d, 'YYYY-MM-DD')
                                 and k.updated_at < (d::timestamp at time zone 'Europe/London')),
      'mi', (select i.n from i), 'mf', (select i.f from i)) into out_
    from w k
    left join lateral (
      select coalesce(nullif(st.cert, ''), nullif(cl.cert, '')) as cert
        from (select 1) one
        cross join lateral public._job_place_keys(k.line) q
        left join lateral (
          select p.cid, p.cert from pl p
           where p.kind = 'site'
             and (p.id = k.sid
                  or (q.sk <> '' and (p.key = q.sk or q.sk = any(p.aka))
                      and case when q.ck = '' then p.cid is null
                               else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid and (c.key = q.ck or q.ck = any(c.aka))) end))
           order by (p.id = k.sid) desc, (p.key = q.sk) desc, p.id limit 1) st on true
        left join lateral (
          select c.cert from pl c
           where c.kind = 'client'
             and case when st.cert is not null then c.id = st.cid
                      else c.id = k.cid or (case when q.ck <> '' then q.ck else q.sk end) in (select c.key union all select unnest(c.aka)) end
           order by (c.id = k.cid) desc, (c.key = case when q.ck <> '' then q.ck else q.sk end) desc, c.id limit 1) cl on true
    ) pc on k.waits and k.need is null and exists (select 1 from pl where pl.cert <> '');
  return out_;
end;
$$;

-- ------------------------------------------------------------ History (b11, c14)
-- Five triggers RE-MADE from V202. What is new in each is marked V206.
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
    if not wasl and not isl and rep is not distinct from wrep and new.deleted = old.deleted and new.doc ->> 'certNo' is not distinct from old.doc ->> 'certNo' then return null; end if;   -- a job being tested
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

    -- V206: a number given to it, before the certificate has gone anywhere. When it does, within the
    -- hour and by the same person, that line takes this one's place.
    if not ins and not new.deleted and coalesce(new.doc ->> 'certNo', '') <> '' and coalesce(old.doc ->> 'certNo', '') = '' and rep is not distinct from wrep then
      perform public._history_add(new.org_id, 'cert', 'numbered', jsonb_build_object('no', left(new.doc ->> 'certNo', 60)), new.user_id, new.id, ttl);
    end if;

    -- A certificate made: downloaded or shared. The same one again within the hour is one line.
    if rep is not null and rep is distinct from wrep
       and (not ins or coalesce(public._history_said(rep)::timestamptz, now()) > now() - interval '30 days')   -- an old phone's jobs arriving aren't news
       and not exists (select 1 from (select y.k, y.by_user, y.at, y.d from public.history y where y.holder = new.user_id and y.job = new.id and y.org_id = new.org_id order by y.n desc limit 1) z
                        where z.k = 'cert' and z.by_user is not distinct from me and z.at > now() - interval '1 hour' and coalesce(z.d ->> 'no', '') = coalesce(left(new.doc ->> 'certNo', 60), '')) then
      delete from public.history y where y.holder = new.user_id and y.job = new.id and y.org_id = new.org_id and y.k = 'numbered'
         and y.by_user is not distinct from me and y.at > now() - interval '1 hour' and y.d ->> 'no' = left(new.doc ->> 'certNo', 60);
      perform public._history_add(new.org_id, 'cert', 'cert', jsonb_build_object('no', left(new.doc ->> 'certNo', 60), 'said', public._history_said(rep), 'again', case when wrep is not null then true end), new.user_id, new.id, ttl);
    end if;
  exception when others then
    raise warning 'patgo history (job): %', sqlerrm;
  end;
  return null;
end;
$$;

create or replace function public.history_combined()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  -- V206: numbered, and not sent yet
  if new.made_at is null then
    if new.cert_no is null or (tg_op = 'UPDATE' and old.cert_no is not null) then return null; end if;
    begin
      perform public._history_add(new.org_id, 'cert', 'numbered', jsonb_build_object('id', new.id, 'no', left(new.cert_no, 60), 'i', jsonb_array_length(new.jobs),
        'j', (select jsonb_agg(left(x ->> 'id', 80)) from jsonb_array_elements(new.jobs) x)), null, null, new.site);
    exception when others then
      raise warning 'patgo history (combined): %', sqlerrm;
    end;
    return null;
  end if;
  if new.made_at is null or (tg_op = 'UPDATE' and new.made_at is not distinct from old.made_at) then return null; end if;
  begin
    if exists (select 1 from public.history y where y.org_id = new.org_id and y.k = 'combined' and y.d ->> 'id' = new.id::text and y.by_user is not distinct from auth.uid() and y.at > now() - interval '1 hour') then return null; end if;
    delete from public.history y where y.org_id = new.org_id and y.k = 'numbered' and y.d ->> 'id' = new.id::text
       and y.by_user is not distinct from auth.uid() and y.at > now() - interval '1 hour';
    perform public._history_add(new.org_id, 'cert', 'combined', jsonb_build_object('id', new.id, 'no', left(new.cert_no, 60), 'i', jsonb_array_length(new.jobs),
      'j', (select jsonb_agg(left(x ->> 'id', 80)) from jsonb_array_elements(new.jobs) x), 'again', case when tg_op = 'UPDATE' and old.made_at is not null then true end), null, null, new.site);
  exception when others then
    raise warning 'patgo history (combined): %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists history_combined on public.combined_certs;
create trigger history_combined after insert or update of made_at, cert_no on public.combined_certs
  for each row execute function public.history_combined();

create or replace function public.history_plan()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare what text; w text; fw text;
begin
  what := case when tg_op = 'INSERT' then 'planned'
               when new.ended_at is not null and old.ended_at is null then 'plan_off'
               when new.engineer is distinct from old.engineer then 'planned'
               when (new.client, new.site, new.on_date, new.preset, new.first_no, new.note) is distinct from (old.client, old.site, old.on_date, old.preset, old.first_no, old.note) then 'plan' end;
  if what is null then return null; end if;
  begin
    select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1)) into w from auth.users u left join public.memberships m on m.user_id = u.id and m.org_id = new.org_id where u.id = new.engineer;
    if tg_op = 'UPDATE' and what = 'planned' and old.engineer is not null then   -- V206: handed on, or taken back: from whom
      select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone') into fw from auth.users u left join public.memberships m on m.user_id = u.id and m.org_id = new.org_id where u.id = old.engineer;
    end if;
    perform public._history_add(new.org_id, 'job', what, jsonb_build_object('w', left(w, 80), 'on', new.on_date, 'fw', left(fw, 80), 'up', case when tg_op = 'UPDATE' and what = 'planned' then true end), new.engineer, new.job, btrim(new.client) || ' — ' || btrim(new.site));
  exception when others then
    raise warning 'patgo history (plan): %', sqlerrm;
  end;
  return null;
end;
$$;

create or replace function public.history_place()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare c jsonb := '[]'::jsonb; cl text; was text; got text[]; kept text;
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
    -- V206: merged with the other one's name kept: that name is then this place's own, not one it was known by
    if new.key <> old.key and exists (select 1 from public.history y where y.org_id = new.org_id and y.at = now() and y.k = 'place_gone' and y.d ->> 's' = new.kind and y.d ->> 'key' = new.key) then
      got := got || new.key;
      kept := old.name;
    end if;
    if cardinality(got) > 0 then   -- places_merge: the other one was removed just before, in the same step
      select string_agg(y.d ->> 'w', ', ' order by y.n) into was from public.history y where y.org_id = new.org_id and y.at = now() and y.k = 'place_gone' and y.d ->> 'key' = any(got);
      delete from public.history y where y.org_id = new.org_id and y.at = now() and y.k = 'place_gone' and y.d ->> 'key' = any(got);
      perform public._history_add(new.org_id, 'place', 'merged', jsonb_build_object('w', new.name, 's', new.kind, 'c', cl, 'x', left(coalesce(kept, was, array_to_string(got, ', ')), 250)));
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

create or replace function public.history_certset()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if new.settings is not distinct from old.settings then return null; end if;   -- next_no moving on is a certificate, not a setting
  begin
    perform public._history_add(new.org_id, 'setup', 'certset', case when old.settings = '{}'::jsonb then '{"first": true}'::jsonb   -- V206: set up, not thirty changes
      else jsonb_build_object('ch', public._history_keys(old.settings, new.settings)) end);
  exception when others then
    raise warning 'patgo history (certificate settings): %', sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function public._cert_high(uuid, text), public._cert_pre(jsonb), public._cert_next(uuid, text), public.history_session(), public.history_combined(),
  public.history_plan(), public.history_place(), public.history_certset() from public, anon, authenticated;
revoke all on function public.cert_lowest(uuid, text), public.cert_take(uuid, text), public.cert_settings_save(uuid, jsonb, integer), public.place_edit(uuid, uuid, text, uuid),
  public.bin_list(), public.today_counts(uuid), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean) from public, anon;
grant execute on function public.cert_lowest(uuid, text), public.cert_take(uuid, text), public.cert_settings_save(uuid, jsonb, integer), public.place_edit(uuid, uuid, text, uuid),
  public.bin_list(), public.today_counts(uuid), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean) to authenticated;
-- ================================================================ end V206

-- ================================================================ V208
-- Lifetime stats follow the account. KEEP IN STEP with supabase/v208-lifetime.sql (the same,
-- plus self-checks M1–M7). Kept in step by harness 155.
--
-- Round R113 (24 Dec, Peter: 1A 2A 3A 4A 5A 6B). "Your lifetime of testing across PATGo on any
-- device": what a person logged themselves, for any business (3A), seen by nobody else (5A).
--
--   tested_jobs    one small line a job, written by the database whenever the job arrives or
--       changes. A job that is deleted keeps its line, so its items still count (2A); one put
--       back just goes on using the same line, so it can never count twice. No names, sites,
--       notes or asset numbers: only how many, in which month, of what kind.
--   tested_before  what a device had counted from jobs deleted before V208: the largest one
--       device can show, never added together (1A).
--
-- An IMPORTED item doesn't count (6B): `imp` on the item (from V208), or, for older files, an
-- item with no time on it in a job still called "Imported: …".
-- A COPY (a duplicated job's item, `copyOf`) is the same test as its original (V102): it counts
-- only when the original was never here, and once however many copies there are.
create table if not exists public.tested_jobs (
  user_id  uuid not null references auth.users(id) on delete cascade,
  id       text not null,
  n        integer not null default 0,
  f        integer not null default 0,
  m        jsonb not null default '{}'::jsonb,    -- {"2026-12": [items, fails]}
  t        jsonb not null default '{}'::jsonb,    -- {"Kettle": 12}
  ks       bigint[] not null default '{}',        -- its own items, as numbers: what a copy is a copy of
  cp       jsonb not null default '[]'::jsonb,    -- its copies: [{k, f, m, t}]
  primary key (user_id, id)
);
create table if not exists public.tested_before (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  n        integer not null default 0,
  f        integer not null default 0,
  t        jsonb not null default '{}'::jsonb,
  at       timestamptz not null default now()
);
alter table public.tested_jobs enable row level security;
alter table public.tested_before enable row level security;
revoke all on public.tested_jobs, public.tested_before from anon, authenticated;

-- The UK month an item was logged in; one from before every item carried a time goes by its
-- job's date. '' when neither can be read.
create or replace function public._tested_month(ts text, d text)
returns text language plpgsql stable set search_path = '' as $$
begin
  if public._today_text(ts) <> '' then
    begin
      return to_char(ts::timestamptz at time zone 'Europe/London', 'YYYY-MM');
    exception when others then null;
    end;
  end if;
  return case when d ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-' then left(d, 7) else '' end;
end;
$$;

-- One job's line, worked out from the job.
create or replace function public._tested_tally(doc jsonb, out n integer, out f integer, out m jsonb, out t jsonb, out ks bigint[], out cp jsonb)
language sql stable set search_path = '' as $$
  with i as (
    select hashtextextended(case when coalesce(it ->> 'copyOf', '') <> '' then it ->> 'copyOf' else it ->> 'id' end, 0) as k,
           coalesce(it ->> 'copyOf', '') <> '' as copy,
           coalesce(it ->> 'id', '') <> '' as named,
           coalesce(it ->> 'imp', '') = 'true'
             or (public._today_text(it ->> 'ts') = '' and coalesce(doc ->> 'name', '') like 'Imported: %') as imp,
           it ->> 'result' = 'fail' as bad,
           public._tested_month(it ->> 'ts', doc ->> 'date') as mo,
           left(btrim(coalesce(it ->> 'itemType', '')), 100) as ty
      from jsonb_array_elements(case when jsonb_typeof(doc -> 'items') = 'array' and coalesce(doc ->> 'isExample', '') <> 'true'
                                     then doc -> 'items' else '[]'::jsonb end) it
     where jsonb_typeof(it) = 'object'
  ), own as (select * from i where not copy and not imp)
  select (select count(*)::int from own),
         (select count(*)::int from own where bad),
         (select coalesce(jsonb_object_agg(q.mo, jsonb_build_array(q.a, q.b)), '{}'::jsonb)
            from (select mo, count(*) as a, count(*) filter (where bad) as b from own where mo <> '' group by mo) q),
         (select coalesce(jsonb_object_agg(q.ty, q.a), '{}'::jsonb)
            from (select ty, count(*) as a from own where ty <> '' group by ty) q),
         -- an imported item is listed too, so a copy of it isn't taken for a test
         (select coalesce(array_agg(k), '{}') from i where not copy and named),
         (select coalesce(jsonb_agg(jsonb_build_object('k', k::text, 'f', coalesce(bad, false), 'm', mo, 't', ty)), '[]'::jsonb) from i where copy and not imp)
$$;

create or replace function public._tested_put(u uuid, job text, doc jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.tested_jobs as x (user_id, id, n, f, m, t, ks, cp)
  select u, job, q.n, q.f, q.m, q.t, q.ks, q.cp from public._tested_tally(doc) q
  on conflict (user_id, id) do update
    set n = excluded.n, f = excluded.f, m = excluded.m, t = excluded.t, ks = excluded.ks, cp = excluded.cp
$$;

-- ⚠ Runs on every job a phone sends. A fault in it is a warning in the log, never a refused
-- job. A deleted job is left exactly as it was last counted.
create or replace function public.tested_note()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'sessions' then
    if (to_jsonb(new) -> 'deleted') = 'true'::jsonb then return null; end if;
    if tg_op = 'UPDATE' and old.doc is not distinct from new.doc then return null; end if;
  elsif new.doc is null or new.restored_at is not null then return null;   -- emptied, or no longer the job
  end if;
  begin
    perform public._tested_put(new.user_id, new.id, new.doc);
  exception when others then
    raise warning 'patgo tested_note: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists tested_note on public.sessions;
create trigger tested_note after insert or update of doc, deleted on public.sessions
  for each row execute function public.tested_note();
-- Work a phone hadn't sent when its job was deleted lands in Recently deleted (V172): it counts.
drop trigger if exists tested_note on public.job_bin;
create trigger tested_note after insert or update of doc on public.job_bin
  for each row execute function public.tested_note();

-- tested_mine() → {month, n, f, mn, mf, yn, yf, old, t: [[kind, how many] × 5]}
--   the caller's own, and only theirs. About 200 bytes.
create or replace function public.tested_mine()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); mon text; a record; c record; b record; ty jsonb;
begin
  if me is null then raise exception 'patgo_tested_signed_out'; end if;
  mon := to_char(now() at time zone 'Europe/London', 'YYYY-MM');
  select coalesce(sum(x.n), 0)::int as n, coalesce(sum(x.f), 0)::int as f,
         coalesce(sum((x.m -> mon ->> 0)::int), 0)::int as mn, coalesce(sum((x.m -> mon ->> 1)::int), 0)::int as mf,
         coalesce(bool_or(x.cp <> '[]'::jsonb), false) as cps into a
    from public.tested_jobs x where x.user_id = me;
  select coalesce(sum((e.value ->> 0)::int), 0)::int as yn, coalesce(sum((e.value ->> 1)::int), 0)::int as yf into b
    from public.tested_jobs x cross join lateral jsonb_each(x.m) e
   where x.user_id = me and left(e.key, 4) = left(mon, 4);
  -- the copies whose original was never here, once each (nothing is unpacked when there are none)
  with own as (select distinct unnest(x.ks) as k from public.tested_jobs x where a.cps and x.user_id = me),
       cps as (select distinct on (y.k) y.k, y.f, y.m, y.t
                 from public.tested_jobs x cross join lateral jsonb_to_recordset(x.cp) as y(k bigint, f boolean, m text, t text)
                where a.cps and x.user_id = me and not exists (select 1 from own where own.k = y.k)
                order by y.k, x.id)
  select count(*)::int as n, (count(*) filter (where q.f))::int as f,
         (count(*) filter (where q.m = mon))::int as mn, (count(*) filter (where q.m = mon and q.f))::int as mf,
         (count(*) filter (where left(q.m, 4) = left(mon, 4)))::int as yn, (count(*) filter (where left(q.m, 4) = left(mon, 4) and q.f))::int as yf,
         coalesce(jsonb_agg(q.t) filter (where q.t <> ''), '[]'::jsonb) as t into c
    from cps q;
  select coalesce(jsonb_agg(jsonb_build_array(q.k, q.v) order by q.v desc, q.k), '[]'::jsonb) into ty from (
    select z.k, sum(z.v)::int as v from (
      select e.key as k, (e.value)::int as v from public.tested_jobs x cross join lateral jsonb_each_text(x.t) e where x.user_id = me
      union all select e.key, (e.value)::int from public.tested_before x cross join lateral jsonb_each_text(x.t) e where x.user_id = me
      union all select e.value, 1 from jsonb_array_elements_text(c.t) e) z
    group by z.k order by v desc, z.k limit 5) q;
  return (select jsonb_build_object('month', mon, 'n', a.n + c.n + coalesce(o.n, 0), 'f', a.f + c.f + coalesce(o.f, 0),
            'mn', a.mn + c.mn, 'mf', a.mf + c.mf, 'yn', b.yn + c.yn, 'yf', b.yf + c.yf, 'old', coalesce(o.n, 0), 't', ty)
            from (select 1) one left join public.tested_before o on o.user_id = me);
end;
$$;

-- tested_seed(had, here) — one device's own count of jobs that have left it, sent once.
--   had   {items, fails, types}: every job that ever left the device, however it left.
--   here  the ids of the jobs on it now.
-- Most of `had` is jobs the cloud still knows, so they are taken off: every job of mine that
-- isn't on the device now, and any that was deleted and put back (that device counted it as
-- gone). What is left was deleted before V208. It can come out low (a job this device never
-- had is taken off too), never high; the largest of any device stands (1A).
create or replace function public.tested_seed(had jsonb, here jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); hn int; hf int; kn int; kf int; ty jsonb; rn int; rf int;
begin
  if me is null then raise exception 'patgo_tested_signed_out'; end if;
  if jsonb_typeof(had) is distinct from 'object' or jsonb_typeof(here) is distinct from 'array'
     or coalesce(had ->> 'items', '') !~ '^[0-9]{1,7}$' or coalesce(had ->> 'fails', '') !~ '^[0-9]{1,7}$'
     or jsonb_array_length(here) > 20000 or octet_length(had::text) > 20000 then
    raise exception 'patgo_tested_bad';
  end if;
  hn := (had ->> 'items')::int; hf := (had ->> 'fails')::int;
  with ids as (select e.value as id from jsonb_array_elements_text(here) e),
  back as (select distinct j.id from public.job_bin j where j.user_id = me and j.restored_at is not null),
  live as (
    select distinct on (coalesce(nullif(it ->> 'copyOf', ''), it ->> 'id')) it ->> 'result' = 'fail' as bad, left(btrim(coalesce(it ->> 'itemType', '')), 100) as ty
      from public.sessions s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.doc -> 'items') = 'array' then s.doc -> 'items' else '[]'::jsonb end) it
     where s.user_id = me and not s.deleted and jsonb_typeof(it) = 'object'
       and (s.id not in (select ids.id from ids) or s.id in (select back.id from back))
     order by coalesce(nullif(it ->> 'copyOf', ''), it ->> 'id')),
  gone as (
    select x.n, x.f, x.t from public.tested_jobs x
     where x.user_id = me and not exists (select 1 from public.sessions s where s.user_id = me and s.id = x.id and not s.deleted)),
  known as (
    select q.k, sum(q.v)::int as v from (
      select l.ty as k, 1 as v from live l
      union all select e.key, (e.value)::int from gone cross join lateral jsonb_each_text(gone.t) e) q
    group by q.k)
  select (select count(*) from live)::int + coalesce((select sum(gone.n) from gone), 0)::int,
         (select count(*) filter (where live.bad) from live)::int + coalesce((select sum(gone.f) from gone), 0)::int,
         coalesce((select jsonb_object_agg(e.key, (e.value)::int - coalesce(known.v, 0))
                     from jsonb_each_text(case when jsonb_typeof(had -> 'types') = 'object' then had -> 'types' else '{}'::jsonb end) e
                     left join known on known.k = e.key
                    where e.value ~ '^[0-9]{1,7}$' and length(e.key) between 1 and 100 and (e.value)::int > coalesce(known.v, 0)), '{}'::jsonb)
    into kn, kf, ty;
  rn := greatest(0, hn - kn); rf := least(rn, greatest(0, hf - kf));
  if rn > 0 then
    insert into public.tested_before as x (user_id, n, f, t) values (me, rn, rf, ty)
    on conflict (user_id) do update set n = excluded.n, f = excluded.f, t = excluded.t, at = now() where excluded.n > x.n;
  end if;
  return rn;
end;
$$;

revoke all on function public._tested_month(text, text), public._tested_tally(jsonb), public._tested_put(uuid, text, jsonb), public.tested_note() from public, anon, authenticated;
revoke all on function public.tested_mine(), public.tested_seed(jsonb, jsonb) from public, anon;
grant execute on function public.tested_mine(), public.tested_seed(jsonb, jsonb) to authenticated;

-- Every job already in the cloud, and every one still whole in Recently deleted, once.
do $fill$
declare r record;
begin
  for r in select s.user_id, s.id, s.doc from public.sessions s where not s.deleted
           union all
           select b.user_id, b.id, b.doc from public.job_bin b
            where b.doc is not null and b.restored_at is null and b.gone_at is null loop
    begin
      perform public._tested_put(r.user_id, r.id, r.doc);
    exception when others then raise warning 'patgo tested fill %: %', r.id, sqlerrm;
    end;
  end loop;
end $fill$;
-- ================================================================ end V208

-- ================================================================ V217
-- Five known faults, and Supabase's own warnings. KEEP IN STEP with supabase/v217-known-faults.sql
-- (the same, plus self-checks N1–N8). Kept in step by harness 168.
--
-- Round R115 (25 Dec, Peter: 1B, 3A, 4A). In the order below:
--   1  two certificates made at one moment for an earlier year's jobs never share a number
--   2  "Also here" and the combined certificate know a site by every name it has had
--   3  correcting a job's site links the job to that site on the business's list
--   4  a site moved to another client keeps the old client's name behind it, as a rename does
--   5  a Team leader's device can tell that a business makes no certificates
--   6  Supabase's warnings: 2 rules, 6 links with no index, 5 small functions, the trigger functions
-- ⚠ It makes these again: _cert_high, _cert_next, correct_job, _place_json, _place_fold, place_edit,
--   retest_due, _retest_links, today_counts, site_also, site_also_job, combine_list, combine_save.
--   An older file of theirs run again (v167, v183, v184, v187, v189, v190, v200, v206) puts the older
--   one back: run v217-known-faults.sql again after it.

-- ------------------------------------------------------------ 1. certificate numbers
-- A number given out for a job of ANOTHER year than the settings' own (the prefix has {year} in it)
-- leaves the counter alone, so until it is written on its job nothing said it was taken. Now it is
-- noted here in the same step. Closed to the app.
create table if not exists public.cert_given (
  org_id uuid not null references public.organisations(id) on delete cascade,
  no     text not null,
  at     timestamptz not null default now(),
  primary key (org_id, no)
);
alter table public.cert_given enable row level security;
revoke all on public.cert_given from public, anon, authenticated;

-- RE-MADE from V206: + those.
create or replace function public._cert_high(o uuid, pre text)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(max(substr(x.no, length(coalesce(pre, '')) + 1)::integer), 0) from (
    select s.doc ->> 'certNo' as no from public.sessions s where s.org_id = o
    union all select c.cert_no from public.combined_certs c where c.org_id = o
    union all select b.doc ->> 'certNo' from public.job_bin b where b.org_id = o
    union all select h.d ->> 'no' from public.history h where h.org_id = o and h.d ? 'no'
    union all select w.no from public.cert_given w where w.org_id = o) x
   where left(x.no, length(coalesce(pre, ''))) = coalesce(pre, '')
     and substr(x.no, length(coalesce(pre, '')) + 1) ~ '^[0-9]{1,9}$'
$$;

create or replace function public._cert_next(o uuid, pre text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare r public.cert_settings; hi integer; got integer;
begin
  perform public._cert_row(o);
  select * into r from public.cert_settings c where c.org_id = o for update;
  got := r.next_no;
  if pre is not null then
    hi := public._cert_high(o, pre);
    if got <= hi and exists (
        select 1 from (select s.doc ->> 'certNo' as no from public.sessions s where s.org_id = o
                       union all select c.cert_no from public.combined_certs c where c.org_id = o
                       union all select b.doc ->> 'certNo' from public.job_bin b where b.org_id = o
                       union all select h.d ->> 'no' from public.history h where h.org_id = o and h.d ? 'no'
                       union all select w.no from public.cert_given w where w.org_id = o) x
         where left(x.no, length(pre)) = pre and substr(x.no, length(pre) + 1) ~ '^[0-9]{1,9}$'
           and substr(x.no, length(pre) + 1)::integer = got) then
      got := hi + 1;
      if pre <> public._cert_pre(r.settings) then
        insert into public.cert_given (org_id, no) values (o, pre || got) on conflict do nothing;   -- V217
        return got;
      end if;
    end if;
  end if;
  update public.cert_settings set next_no = got + 1 where org_id = o;
  return got;
end;
$$;

-- ------------------------------------------------------------ 4. a site moved to another client
-- `under`: the names (as compared) of the clients it was under before; '' = it had none. A job is
-- never rewritten, so an older one still says "Old client — Site". ⚠ Only for finding a job's site:
-- a new job typed that way is somewhere new, as it always was.
alter table public.business_places add column if not exists under text[] not null default '{}';

-- RE-MADE from V200: + un, only when set.
create or replace function public._place_json(p public.business_places)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'o', p.org_id, 'id', p.id, 'k', left(p.kind, 1), 'c', p.client_id, 'n', p.name,
    't', nullif(p.notes, ''), 'b', nullif(p.notes_name, ''), 'a', p.notes_at,
    'cn', nullif(p.contact_name, ''), 'cp', nullif(p.contact_phone, ''), 'ce', nullif(p.contact_email, ''),
    'r', case when p.regular then true end, 'e', p.every, 'x', nullif(p.cert, ''),
    'db', nullif(p.details_name, ''), 'da', p.details_at,
    'ak', case when cardinality(p.aka) > 0 then to_jsonb(p.aka) end,
    'ap', case when cardinality(p.apart) > 0 then to_jsonb(p.apart) end,
    'un', case when cardinality(p.under) > 0 then to_jsonb(p.under) end))
$$;

-- RE-MADE from V200: a merge keeps both sites' old clients.
create or replace function public._place_fold(keep uuid, gone uuid, take text[], join_notes boolean, nm text, who text)
returns public.business_places language plpgsql volatile security definer set search_path = '' as $$
declare k public.business_places; g public.business_places; ky text;
        cn text; cp text; ce text; nt text; reg boolean; ev smallint; ak text[]; ap uuid[]; un text[];
begin
  select * into k from public.business_places p where p.id = keep for update;
  select * into g from public.business_places p where p.id = gone for update;
  cn := k.contact_name; cp := k.contact_phone; ce := k.contact_email;
  if 'contact' = any(take) and (g.contact_name <> '' or g.contact_phone <> '' or g.contact_email <> '') then
    cn := g.contact_name; cp := g.contact_phone; ce := g.contact_email;
  else
    if cn = '' then cn := g.contact_name; end if;
    if cp = '' then cp := g.contact_phone; end if;
    if ce = '' then ce := g.contact_email; end if;
  end if;
  nt := k.notes;
  if g.notes <> '' then
    if nt = '' or ('notes' = any(take)) then nt := g.notes;
    elsif join_notes and nt <> g.notes then nt := left(nt || E'\n\n' || g.notes, 2400);
    end if;
  end if;
  reg := k.regular; ev := k.every;
  if g.regular and (not k.regular or 'regular' = any(take)) then reg := true; ev := g.every; end if;
  ky := public._place_key(nm);
  ak := array(select distinct a from unnest(k.aka || g.aka || array[k.key, g.key]) a where a <> ky and a <> '' order by a);
  ak := ak[1:40];
  ap := array(select distinct a from unnest(k.apart || g.apart) a where a <> keep and a <> gone order by a);
  ap := ap[1:200];
  un := array(select distinct a from unnest(k.under || g.under) a order by a);   -- V217
  un := un[1:40];
  delete from public.business_places p where p.id = gone;
  update public.business_places p
     set name = nm, key = ky, aka = ak, apart = ap, under = un,
         contact_name = cn, contact_phone = cp, contact_email = ce,
         cert = case when k.cert = '' then g.cert else k.cert end, regular = reg, every = case when reg then ev end,
         details_at   = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then clock_timestamp() else p.details_at end,
         details_by   = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then auth.uid() else p.details_by end,
         details_name = case when (cn, cp, ce, reg, ev) is distinct from (k.contact_name, k.contact_phone, k.contact_email, k.regular, k.every)
                             then who else p.details_name end,
         notes = nt,
         notes_at   = case when nt is distinct from k.notes then clock_timestamp() else p.notes_at end,
         notes_by   = case when nt is distinct from k.notes then auth.uid() else p.notes_by end,
         notes_name = case when nt is distinct from k.notes then who else p.notes_name end
   where p.id = keep
   returning * into k;
  return k;
end;
$$;

-- RE-MADE from V206.
create or replace function public.place_edit(o uuid, place uuid, name text, parent uuid default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r public.business_places; nm text := public._place_clean(place_edit.name); un text[];
begin
  perform public._place_gate(o, true);
  if nm = '' then raise exception 'patgo_place_bad'; end if;
  select * into r from public.business_places p where p.id = place and p.org_id = o for update;
  if not found then raise exception 'patgo_place_gone'; end if;
  if r.kind = 'client' then parent := null;
  elsif parent is not null and not exists (select 1 from public.business_places p
      where p.id = parent and p.org_id = o and p.kind = 'client') then
    raise exception 'patgo_place_gone';
  end if;
  un := r.under;
  if r.kind = 'site' and r.client_id is distinct from parent then   -- V217: every name its old client went by; '' = it had none
    un := un || coalesce((select array_append(p.aka, p.key) from public.business_places p where p.id = r.client_id), array['']);
    un := (array(select distinct a from unnest(un) a
                  where not exists (select 1 from public.business_places p where p.id = parent and (a = p.key or a = any(p.aka)))
                    and not (parent is null and a = '') order by a))[1:40];
  end if;
  begin
    update public.business_places p set name = nm, key = public._place_key(nm), client_id = parent, under = un,
           aka = (array(select distinct a from unnest(array[r.key] || p.aka) a where a <> public._place_key(nm) and a <> '' order by a))[1:40]
     where p.id = place;
  exception when unique_violation then raise exception 'patgo_place_same';
  end;
  return true;
end;
$$;

-- RE-MADE from V189: a site is found by a client it was under too, after everything else.
create or replace function public.retest_due(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare own uuid; shared boolean; per integer := 12; psrc text := 'default'; cs jsonb; mon text; rows jsonb;
begin
  if auth.uid() is null then raise exception 'patgo_due_signed_out'; end if;
  if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then
    raise exception 'patgo_due_role';
  end if;
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  shared := exists (select 1 from public.business_places p where p.org_id = o);
  select c.settings into cs from public.cert_settings c where c.org_id = o;
  if cs is null then
    select x.doc -> 'settings' into cs from public.records x
     where x.user_id = own and x.kind = 'settings' and x.id = 'settings_report' and not x.deleted;
  end if;
  if jsonb_typeof(cs -> 'retestMonths') = 'number' and (cs ->> 'retestMonths') ~ '^[0-9]{1,3}$'
     and (cs ->> 'retestMonths')::int between 1 and 120 then
    per := (cs ->> 'retestMonths')::int; psrc := 'business';
  end if;
  mon := to_char((now() at time zone 'Europe/London')::date, 'YYYY-MM');

  with pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.name, p.key, p.aka, p.under,
           p.regular as r, p.every::int as e, p.contact_name as cn, p.contact_phone as cp, p.contact_email as ce
      from public.business_places p where shared and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''), btrim(coalesce(x.doc ->> 'name', '')),
           public._place_key(x.doc ->> 'name'),
           array(select public._place_key(a) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) a),
           array(select public._place_key(e) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'under') = 'array' then x.doc -> 'under' else '[]'::jsonb end) e),
           coalesce((x.doc -> 'regular') = 'true'::jsonb, false),
           case when (x.doc -> 'regular') = 'true'::jsonb and jsonb_typeof(x.doc -> 'every') = 'number'
                     and (x.doc ->> 'every') ~ '^[0-9]{1,3}$' and (x.doc ->> 'every')::int between 1 and 120
                then (x.doc ->> 'every')::int end,
           coalesce(x.doc ->> 'contactName', ''), coalesce(x.doc ->> 'contactPhone', ''), coalesce(x.doc ->> 'contactEmail', '')
      from public.records x
     where not shared and x.user_id = own and x.kind in ('client', 'site') and not x.deleted
  ),
  jb as (
    select s.user_id, s.id, s.n_items, s.n_fails, public._due_date(s.doc ->> 'date') as d,
           coalesce((s.doc -> 'locked') = 'true'::jsonb, false) as locked,
           btrim(coalesce(s.doc ->> 'engineer', '')) as eng,
           case when (s.doc -> 'retestTrack') = 'true'::jsonb and jsonb_typeof(s.doc -> 'retestMonths') = 'number'
                     and (s.doc ->> 'retestMonths') ~ '^[0-9]{1,3}$' and (s.doc ->> 'retestMonths')::int between 1 and 120
                then (s.doc ->> 'retestMonths')::int end as jm,
           btrim(coalesce(s.doc ->> 'siteId', '')) as sid, k.ck, k.sk
      from public.sessions s
      cross join lateral public._job_place_keys(s.doc ->> 'site') k
     where s.org_id = o and not s.deleted
  ),
  linked as (
    select jb.*, (
      select p.id from pl p
       where p.kind = 'site'
         and (p.id = jb.sid
              or (jb.sk <> '' and (p.key = jb.sk or jb.sk = any(p.aka))
                  and (case when jb.ck = '' then p.cid is null
                           else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid
                                          and (c.key = jb.ck or jb.ck = any(c.aka))) end
                       or jb.ck = any(p.under))))
       order by (p.id = jb.sid) desc, (jb.ck = any(p.under)), (p.key = jb.sk) desc, p.id
       limit 1) as site
      from jb where jb.d is not null
  ),
  latest as (
    select distinct on (l.site) l.* from linked l
     where l.locked and l.site is not null
     order by l.site, l.d desc, l.id desc
  ),
  plans as (
    select a.on_date, a.made_at, k.ck, k.sk,
           left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80) as who
      from public.assigned_jobs a
      cross join lateral public._job_place_keys(btrim(a.client) || ' — ' || btrim(a.site)) k
      left join public.memberships m on m.org_id = a.org_id and m.user_id = a.engineer
      left join auth.users u on u.id = a.engineer
     where a.org_id = o and a.started_at is null and a.ended_at is null
  )
  select coalesce(jsonb_agg(z.j order by z.due, z.c, z.n, z.id), '[]'::jsonb) into rows from (
    select s.id, s.name as n, coalesce(c.name, '') as c,
           to_char(date_trunc('month', l.d) + make_interval(months => q.m), 'YYYY-MM') as due,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'n', s.name, 'c', c.name, 'cid', s.cid,
             'r', case when s.r then true end, 'e', s.e,
             'cn', nullif(s.cn, ''), 'cp', nullif(s.cp, ''), 'ce', nullif(s.ce, ''),
             'ccn', nullif(c.cn, ''), 'ccp', nullif(c.cp, ''), 'cce', nullif(c.ce, ''),
             'job', l.id, 'u', l.user_id, 'on', to_char(l.d, 'YYYY-MM-DD'),
             'who', left(coalesce(nullif(l.eng, ''), nullif(btrim(mm.name), ''), 'Someone'), 80),
             'items', coalesce(l.n_items, 0), 'fails', coalesce(l.n_fails, 0),
             'm', q.m, 'src', q.src,
             'due', to_char(date_trunc('month', l.d) + make_interval(months => q.m), 'YYYY-MM'),
             'next', coalesce(
               (select jsonb_build_object('k', 'started', 'who', left(coalesce(nullif(n2.eng, ''), 'Someone'), 80), 'on', to_char(n2.d, 'YYYY-MM-DD'))
                  from linked n2 where n2.site = s.id and n2.id <> l.id and not n2.locked and n2.d >= l.d
                 order by n2.d desc limit 1),
               (select jsonb_strip_nulls(jsonb_build_object('k', 'planned', 'who', p2.who, 'on', p2.on_date))
                  from plans p2
                 where (p2.sk = s.key or p2.sk = any(s.aka))
                   and (case when p2.ck = '' then s.cid is null
                             else c.id is not null and (p2.ck = c.key or p2.ck = any(c.aka)) end or p2.ck = any(s.under))
                 order by p2.on_date nulls last, p2.made_at limit 1))
           )) as j
      from latest l
      join pl s on s.id = l.site and s.kind = 'site'
      left join pl c on c.kind = 'client' and c.id = s.cid
      left join public.memberships mm on mm.org_id = o and mm.user_id = l.user_id
      cross join lateral (select
           case when s.r and s.e is not null then s.e when l.jm is not null then l.jm else per end as m,
           case when s.r and s.e is not null then 'site' when l.jm is not null then 'job' else psrc end as src) q
  ) z;
  return jsonb_build_object('month', mon, 'list', case when shared then 'shared' else 'own' end, 'rows', rows);
end;
$$;

-- RE-MADE from V190: the same.
create or replace function public._retest_links(o uuid)
returns table (site text, job text, holder uuid, d date, locked boolean, eng text, items integer, fails integer)
language sql stable security definer set search_path = '' as $$
  with own as (
    select m.user_id from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1
  ),
  sh as (select exists (select 1 from public.business_places p where p.org_id = o) as on_),
  pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.key, p.aka, p.under
      from public.business_places p, sh where sh.on_ and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''),
           public._place_key(x.doc ->> 'name'),
           array(select public._place_key(e.v) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) as e(v)),
           array(select public._place_key(e) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'under') = 'array' then x.doc -> 'under' else '[]'::jsonb end) e)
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
                  and (case when jb.ck = '' then p.cid is null
                           else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid
                                          and (c.key = jb.ck or jb.ck = any(c.aka))) end
                       or jb.ck = any(p.under))))
       order by (p.id = jb.sid) desc, (jb.ck = any(p.under)), (p.key = jb.sk) desc, p.id
       limit 1),
    jb.id, jb.user_id, jb.d, jb.locked, jb.eng, coalesce(jb.n_items, 0), coalesce(jb.n_fails, 0)
  from jb where jb.d is not null
$$;

-- RE-MADE from V206: the same.
create or replace function public.today_counts(o uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date; mon text; out_ jsonb; own uuid; shared boolean; cs jsonb; off_ boolean;
begin
  perform public._today_gate(o);
  d := (now() at time zone 'Europe/London')::date;
  mon := public._today_from(date_trunc('month', d)::date);
  -- V200: whose list says which places need no certificate (as retest_due), and whether the
  -- business makes certificates at all (PDF reports switched on).
  select m.user_id into own from public.memberships m where m.org_id = o and m.role = 'owner' order by m.created_at, m.user_id limit 1;
  shared := exists (select 1 from public.business_places p where p.org_id = o);
  select c.settings into cs from public.cert_settings c where c.org_id = o;
  if cs is null then
    select x.doc -> 'settings' into cs from public.records x
     where x.user_id = own and x.kind = 'settings' and x.id = 'settings_report' and not x.deleted;
  end if;
  off_ := (cs -> 'enabled') is distinct from 'true'::jsonb;
  with pl as (
    select p.id::text as id, p.kind, p.client_id::text as cid, p.key, p.aka, p.cert, p.under
      from public.business_places p where shared and p.org_id = o
    union all
    select x.id, x.kind, nullif(btrim(coalesce(x.doc ->> 'clientId', '')), ''), public._place_key(x.doc ->> 'name'),
           array(select public._place_key(e) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'aka') = 'array' then x.doc -> 'aka' else '[]'::jsonb end) e),
           public._place_cert(x.kind, x.doc ->> 'certNeed'),
           array(select public._place_key(e) from jsonb_array_elements_text(
                   case when jsonb_typeof(x.doc -> 'under') = 'array' then x.doc -> 'under' else '[]'::jsonb end) e)
      from public.records x
     where not shared and x.user_id = own and x.kind in ('client', 'site') and not x.deleted
  ), f as (   -- every job there: a certificate is owed however old the job is
    select s.user_id, s.id, public._job_cert(s.doc) as need, btrim(coalesce(s.doc ->> 'siteId', '')) as sid, btrim(coalesce(s.doc ->> 'clientId', '')) as cid,
           s.doc ->> 'site' as line, coalesce(s.n_items, 0) as n, s.updated_at,
           coalesce(x.locked = 'true', false) as locked, public._today_text(x."lockedAt") as la, left(coalesce(x.date, ''), 10) as dt,
           coalesce(x."certNo", '') <> '' as cn, coalesce(x.combined ->> 'no', x.combined ->> 'at', '') <> '' as cb, x.combined ->> 'id' as ci,
           public._today_text(x."reportAt") as rp, public._today_text(x."correctedAt") as co, public._today_text(x.combined ->> 'at') as ca
      from public.sessions s
      cross join lateral jsonb_to_record(s.doc) as x(date text, locked text, "lockedAt" text, "certNo" text, "reportAt" text, "correctedAt" text, combined jsonb)
     where s.org_id = o and not s.deleted and coalesce(s.n_items, 0) > 0
  ), g as (
    select f.*, f.rp <> '' and f.rp >= f.la as made,   -- numbering switched off: made, with no number
           -- made, and corrected or locked again since; or on a combined one that any of its jobs has put out of date
           f.rp <> '' and (f.co > f.rp or f.la > f.rp) as redo,
           f.ca <> '' and (not f.locked or f.co > f.ca or f.la > f.ca) as stale
      from f
  ), k as (
    select g.*, g.redo or (g.ca <> '' and coalesce(bool_or(g.stale) over (partition by g.ci), false)) as again from g
  ), w as (   -- what is waiting, then what its site or client says
    select k.*, k.locked and not k.again and not k.cn and not k.cb and not k.made as waits from k
  ), i as (   -- items tested this month: only a job touched lately can hold one
    select count(*)::int as n, (count(*) filter (where it ->> 'result' = 'fail'))::int as f
      from public.sessions s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.doc -> 'items') = 'array' then s.doc -> 'items' else '[]'::jsonb end) it
     where s.org_id = o and not s.deleted and s.updated_at >= ((d - 90)::timestamp at time zone 'Europe/London')
       and jsonb_typeof(it) = 'object' and public._today_text(it ->> 'ts') >= mon
  )
  select jsonb_build_object(
      'cert', count(*) filter (where k.waits and coalesce(k.need, pc.cert, case when off_ then 'no' end, 'yes') <> 'no'),
      'redo', count(*) filter (where k.locked and k.again),
      'open', count(*) filter (where not k.locked and k.dt >= to_char(d - 30, 'YYYY-MM-DD') and k.dt < to_char(d, 'YYYY-MM-DD')
                                 and k.updated_at < (d::timestamp at time zone 'Europe/London')),
      'mi', (select i.n from i), 'mf', (select i.f from i)) into out_
    from w k
    left join lateral (
      select coalesce(nullif(st.cert, ''), nullif(cl.cert, '')) as cert
        from (select 1) one
        cross join lateral public._job_place_keys(k.line) q
        left join lateral (
          select p.cid, p.cert from pl p
           where p.kind = 'site'
             and (p.id = k.sid
                  or (q.sk <> '' and (p.key = q.sk or q.sk = any(p.aka))
                      and (case when q.ck = '' then p.cid is null
                               else exists (select 1 from pl c where c.kind = 'client' and c.id = p.cid and (c.key = q.ck or q.ck = any(c.aka))) end
                       or q.ck = any(p.under))))
           order by (p.id = k.sid) desc, (q.ck = any(p.under)), (p.key = q.sk) desc, p.id limit 1) st on true
        left join lateral (
          select c.cert from pl c
           where c.kind = 'client'
             and case when st.cert is not null then c.id = st.cid
                      else c.id = k.cid or (case when q.ck <> '' then q.ck else q.sk end) in (select c.key union all select unnest(c.aka)) end
           order by (c.id = k.cid) desc, (c.key = case when q.ck <> '' then q.ck else q.sk end) desc, c.id limit 1) cl on true
    ) pc on k.waits and k.need is null and exists (select 1 from pl where pl.cert <> '');
  return out_;
end;
$$;

-- ------------------------------------------------------------ 2. every name a place has had
-- Which site on the business's list a job's line means: its own name first, a merged or earlier
-- one next, a client it was under last. By the line and never the job's link: what a certificate
-- says is its line.
create or replace function public._place_at(o uuid, line text)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.id
    from public._job_place_keys(line) q
    join public.business_places p on p.org_id = o and p.kind = 'site' and q.sk <> '' and (p.key = q.sk or q.sk = any(p.aka))
    left join public.business_places c on c.id = p.client_id
   where case when q.ck = '' then c.id is null else c.id is not null and (c.key = q.ck or q.ck = any(c.aka)) end
      or q.ck = any(p.under)
   order by (coalesce(c.key, '') = q.ck) desc, (q.ck = any(p.under)), (p.key = q.sk) desc, p.id
   limit 1
$$;

-- Every line (as _site_key compares them) that means the same place, this one always among them.
-- A name another place has as its OWN stays that place's.
create or replace function public._place_lines(o uuid, line text)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare me text := public._site_key(line); p public.business_places; c public.business_places; q record; out_ text[];
begin
  select * into p from public.business_places x where x.id = public._place_at(o, line);
  if p.id is null then   -- a job for a client alone
    select * into q from public._job_place_keys(line);
    if q.ck = '' and q.sk <> '' then
      select * into c from public.business_places x where x.org_id = o and x.kind = 'client' and (x.key = q.sk or q.sk = any(x.aka)) order by (x.key = q.sk) desc, x.id limit 1;
      if c.id is not null then
        return array(select distinct a from unnest(array[me, c.key] || c.aka) a
                      where a in (me, c.key) or not exists (select 1 from public.business_places y where y.org_id = o and y.key = a and (y.kind = 'client' or y.client_id is null)));
      end if;
    end if;
    return array[me];
  end if;
  select * into c from public.business_places x where x.id = p.client_id;
  select array_agg(distinct n.l) into out_ from (
    select case when cs.a = '' then ss.a else cs.a || ' — ' || ss.a end as l
      from unnest(case when c.id is null then array[''] else c.key || c.aka end || p.under) cs(a)
      cross join unnest(p.key || p.aka) ss(a) limit 400) n
   where public._place_at(o, n.l) = p.id;
  return case when me = any(out_) then out_ else coalesce(out_, '{}') || me end;
end;
$$;

-- The place's name as the list has it now, written as a job writes it; null = not on the list.
create or replace function public._place_now(o uuid, line text)
returns text language sql stable security definer set search_path = '' as $$
  select case when c.id is null then p.name else c.name || ' — ' || p.name end
    from public.business_places p left join public.business_places c on c.id = p.client_id
   where p.id = public._place_at(o, line)
$$;

-- V187's _also_counts, for a place with several names.
create or replace function public._also_at(x public.sessions, o uuid, ks text[])
returns boolean language sql stable set search_path = '' as $$
  select x.org_id = o and not x.deleted and x.user_id is distinct from auth.uid()
     and coalesce(x.n_items, 0) > 0
     and public._site_key(x.doc ->> 'site') = any(ks)
     and coalesce(x.doc ->> 'date', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
     and left(x.doc ->> 'date', 10) >= to_char((now() at time zone 'Europe/London')::date - 30, 'YYYY-MM-DD')
$$;

-- RE-MADE from V187.
create or replace function public.site_also(o uuid, mine text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k text; ks text[]; rows jsonb; plans jsonb;
begin
  k := public._also_gate(o, mine);
  ks := public._place_lines(o, k);
  select coalesce(jsonb_agg(to_jsonb(q) order by q.date desc, q.who, q.id), '[]'::jsonb) into rows from (
    select x.user_id as u, x.id, left(x.doc ->> 'date', 10) as date,
           left(coalesce(nullif(btrim(x.doc ->> 'engineer'), ''), nullif(btrim(m.name), ''), 'Someone'), 80) as who,
           x.n_items as items, x.n_fails as fails, (x.doc -> 'locked') is not distinct from 'true'::jsonb as locked,
           (select coalesce(jsonb_agg(left(btrim(it ->> 'assetNo'), 40)), '[]'::jsonb)
              from jsonb_array_elements(case when jsonb_typeof(x.doc -> 'items') = 'array' then x.doc -> 'items' else '[]'::jsonb end) it
             where jsonb_typeof(it) = 'object' and coalesce(btrim(it ->> 'assetNo'), '') <> '') as assets
      from public.sessions x
      left join public.memberships m on m.org_id = x.org_id and m.user_id = x.user_id
     where public._also_at(x, o, ks)
     order by left(x.doc ->> 'date', 10) desc, x.user_id, x.id
     limit 30) q;
  select coalesce(jsonb_agg(jsonb_build_object('who', q.who, 'on', q.on_date) order by q.on_date nulls last, q.who), '[]'::jsonb) into plans from (
    select left(coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), 80) as who, a.on_date
      from public.assigned_jobs a
      join public.memberships m on m.org_id = a.org_id and m.user_id = a.engineer
      join auth.users u on u.id = a.engineer
     where a.org_id = o and a.started_at is null and a.ended_at is null and a.engineer is distinct from auth.uid()
       and public._site_key(btrim(a.client) || ' — ' || btrim(a.site)) = any(ks)   -- as the job will say once started
       and (a.on_date is null or a.on_date >= (now() at time zone 'Europe/London')::date - 30)
     limit 30) q;
  return jsonb_build_object('rows', rows, 'plans', plans);
end;
$$;

create or replace function public.site_also_job(o uuid, mine text, holder uuid, job text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k text; x public.sessions;
begin
  k := public._also_gate(o, mine);
  select * into x from public.sessions s where s.user_id = holder and s.id = job;
  if not found or not public._also_at(x, o, public._place_lines(o, k)) then raise exception 'patgo_also_gone'; end if;
  return jsonb_build_object('doc', x.doc - 'sig' - 'given', 'org', x.org_id);
end;
$$;

-- RE-MADE from V183: + other, what a job calls the place when that isn't what this one calls it.
create or replace function public.combine_list(holder uuid, job text, org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s record; k text; ks text[]; rows jsonb; c public.combined_certs; cid text;
begin
  perform public._combine_may(org);
  select x.org_id, x.deleted, x.doc into s from public.sessions x where x.user_id = holder and x.id = job;
  if not found or s.deleted then raise exception 'patgo_combine_gone'; end if;
  if s.org_id is distinct from org then raise exception 'patgo_combine_moved'; end if;
  k := public._site_key(s.doc ->> 'site');
  if k = '' then raise exception 'patgo_combine_nosite'; end if;
  ks := public._place_lines(org, k);
  select coalesce(jsonb_agg(to_jsonb(q) order by q.date desc nulls last, q."user", q.id), '[]'::jsonb) into rows from (
    select x.user_id as "user", x.id, x.doc ->> 'date' as date, x.doc ->> 'name' as name,
           left(coalesce(nullif(btrim(x.doc ->> 'engineer'), ''), nullif(btrim(m.name), ''), 'Someone'), 80) as who,
           x.n_items as items, x.n_fails as fails, (x.doc -> 'locked') is not distinct from 'true'::jsonb as locked,
           x.doc ->> 'certNo' as cert, x.doc -> 'combined' ->> 'no' as comb,
           case when public._site_key(x.doc ->> 'site') <> k then left(x.doc ->> 'site', 250) end as other
      from public.sessions x
      left join public.memberships m on m.org_id = x.org_id and m.user_id = x.user_id
     where x.org_id = org and not x.deleted and public._site_key(x.doc ->> 'site') = any(ks)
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

-- RE-MADE from V206: jobs that call one place by two names go together, under the list's name.
create or replace function public.combine_save(org uuid, jobs jsonb, prefix text, pad integer, numbered boolean,
                                               own boolean default false, looking boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n integer; i integer; got integer;
  e jsonb; s record; d jsonb; k text; k1 text; ks text[]; line text;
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
    if i = 1 then k1 := k; ks := public._place_lines(org, k); line := left(d ->> 'site', 400); end if;
    if k = '' or not (k = any(ks)) then raise exception 'patgo_combine_site:%', i; end if;
    if k <> k1 then line := coalesce(public._place_now(org, k1), line); end if;   -- V217: two names for one place: the list's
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
    got := public._cert_next(org, coalesce(prefix, ''));   -- V206
    no := coalesce(prefix, '') || case when length(got::text) >= pad then got::text else lpad(got::text, pad, '0') end;
    if no !~ '^[^[:cntrl:]]{1,60}$' then raise exception 'patgo_combine_bad'; end if;
  else
    no := c.cert_no;
  end if;
  update public.combined_certs y set cert_no = no, jobs = kept, site = line,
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
  return jsonb_build_object('id', c.id, 'no', c.cert_no, 'site', line, 'signed', c.created_at, 'read', stamp, 'name', left(coalesce(nm, 'Someone'), 80), 'jobs', docs);
end;
$$;

-- ------------------------------------------------------------ 3. a corrected site
-- The links for a job's line: the place on the business's shared list, put on it when it is new,
-- as starting a job there does (V176 1A). No shared list: none, and the job goes by its line.
create or replace function public._job_link(o uuid, line text, who text, out cid text, out sid text)
language plpgsql volatile security definer set search_path = '' as $$
declare t text := btrim(coalesce(line, '')); i integer := strpos(t, ' — '); c uuid; k uuid; ky text := public._place_key(t);
begin
  cid := ''; sid := '';
  if t = '' or not exists (select 1 from public.business_places p where p.org_id = o) then return; end if;
  begin
    if i > 0 then
      if public._place_key(left(t, i - 1)) <> '' then c := public._place_put(o, 'client', null, left(t, i - 1), null, who); end if;
      if public._place_key(substr(t, i + 3)) <> '' then k := public._place_put(o, 'site', c, substr(t, i + 3), null, who); end if;
    else   -- one name: a site with no client, or a client alone; never made up which
      select p.id into k from public.business_places p where p.org_id = o and p.kind = 'site' and p.client_id is null and (p.key = ky or ky = any(p.aka)) order by (p.key = ky) desc, p.id limit 1;
      if k is null then
        select p.id into c from public.business_places p where p.org_id = o and p.kind = 'client' and (p.key = ky or ky = any(p.aka)) order by (p.key = ky) desc, p.id limit 1;
      end if;
    end if;
    cid := coalesce(c::text, ''); sid := coalesce(k::text, '');
  exception when others then   -- a full list, say: the correction still goes through
    cid := ''; sid := '';
  end;
end;
$$;

-- RE-MADE from V167.
create or replace function public.correct_job(holder uuid, job text, org uuid, changes jsonb, reason text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s record;
  d jsonb;
  its jsonb;
  c jsonb;
  f text; iid text; k text; idx integer; lim integer;
  cur jsonb; cur_t text; to_v jsonb; to_t text; was jsonb;
  done jsonb := '[]'::jsonb;
  needs boolean := false;
  why text := nullif(btrim(coalesce(reason, '')), '');
  nm text; rl text; stamp text; lk record;
begin
  if me is null then raise exception 'patgo_correct_signed_out'; end if;
  if holder is null or job is null or jsonb_typeof(changes) is distinct from 'array'
     or jsonb_array_length(changes) < 1 or jsonb_array_length(changes) > 100 then
    raise exception 'patgo_correct_bad';
  end if;
  select x.* into s from public.sessions x where x.user_id = holder and x.id = job for update;
  if not found or s.deleted then raise exception 'patgo_correct_gone'; end if;
  if org is not null and s.org_id is distinct from org then raise exception 'patgo_correct_moved'; end if;
  if not public.can_read_org(s.org_id) then raise exception 'patgo_correct_not_allowed'; end if;
  d := s.doc;
  if jsonb_typeof(d) is distinct from 'object' or (d -> 'locked') is distinct from 'true'::jsonb then
    raise exception 'patgo_correct_unlocked';
  end if;
  its := case when jsonb_typeof(d -> 'items') = 'array' then d -> 'items' else '[]'::jsonb end;

  for c in select e from jsonb_array_elements(changes) e loop
    if jsonb_typeof(c) is distinct from 'object' or jsonb_typeof(c -> 'field') is distinct from 'string'
       or (c ? 'item' and jsonb_typeof(c -> 'item') not in ('string', 'null')) then
      raise exception 'patgo_correct_bad';
    end if;
    f := c ->> 'field';
    iid := c ->> 'item';
    to_v := c -> 'to';
    k := null; idx := null;
    -- 2C: which fields, and how long a value may be.
    if iid is null then
      if f not in ('name', 'site') then raise exception 'patgo_correct_field'; end if;
      cur := d -> f; lim := 200;
    else
      if f in ('assetNo', 'location', 'itemType', 'result') then lim := 200;
      elsif f = 'notes' then lim := 1000;
      elsif f in ('readings.class', 'readings.earth', 'readings.insulation', 'readings.leakage', 'readings.polarity') then
        k := substr(f, 10); lim := 40;
      else raise exception 'patgo_correct_field';
      end if;
      select (e.o - 1)::integer into idx
        from jsonb_array_elements(its) with ordinality e(v, o)
        where jsonb_typeof(e.v) = 'object' and e.v ->> 'id' = iid
        order by e.o limit 1;
      if idx is null then raise exception 'patgo_correct_changed'; end if;
      cur := case when k is null then its -> idx -> f else its -> idx -> 'readings' -> k end;
    end if;
    -- The value now must be the value the caller saw (`from`); then the new one.
    if k = 'polarity' then
      if jsonb_typeof(to_v) is distinct from 'boolean' then raise exception 'patgo_correct_bad'; end if;
      if coalesce(cur = 'true'::jsonb, false) is distinct from coalesce(c -> 'from' = 'true'::jsonb, false) then
        raise exception 'patgo_correct_changed';
      end if;
      if coalesce(cur = 'true'::jsonb, false) = (to_v = 'true'::jsonb) then continue; end if;
      was := to_jsonb(coalesce(cur = 'true'::jsonb, false));
    else
      if jsonb_typeof(to_v) is distinct from 'string' then raise exception 'patgo_correct_bad'; end if;
      cur_t := case when jsonb_typeof(cur) in ('string', 'number') then cur #>> '{}' else '' end;
      if cur_t is distinct from coalesce(case when jsonb_typeof(c -> 'from') in ('string', 'number') then c ->> 'from' end, '') then
        raise exception 'patgo_correct_changed';
      end if;
      to_t := to_v #>> '{}';
      if length(to_t) > lim then raise exception 'patgo_correct_bad'; end if;
      if f = 'result' and to_t not in ('pass', 'fail') then raise exception 'patgo_correct_bad'; end if;
      if k = 'class' and to_t not in ('', 'I', 'II', 'III') then raise exception 'patgo_correct_bad'; end if;
      if to_t = cur_t then continue; end if;
      was := to_jsonb(cur_t);
    end if;
    -- The trail names the item by its asset number as it was.
    done := done || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'item', iid, 'asset', case when idx is not null then its -> idx ->> 'assetNo' end,
      'field', f, 'from', was, 'to', to_v)));
    if iid is null then
      d := jsonb_set(d, array[f], to_v);
    elsif k is null then
      its := jsonb_set(its, array[idx::text, f], to_v);
      if f = 'result' then needs := true; end if;
    else
      needs := true;
      if jsonb_typeof(its -> idx -> 'readings') is distinct from 'object' then
        its := jsonb_set(its, array[idx::text, 'readings'], '{}'::jsonb);
      end if;
      -- An emptied reading, or polarity un-ticked, is left out — as the phone stores it.
      if to_v = 'false'::jsonb or to_v = '""'::jsonb then
        its := its #- array[idx::text, 'readings', k];
      else
        its := jsonb_set(its, array[idx::text, 'readings', k], to_v);
      end if;
    end if;
  end loop;

  if jsonb_array_length(done) = 0 then raise exception 'patgo_correct_nothing'; end if;
  if (needs and why is null) or length(coalesce(why, '')) > 300 then raise exception 'patgo_correct_reason'; end if;

  select coalesce(nullif(btrim(m.name), ''), split_part(u.email, '@', 1), 'Someone'), m.role
    into nm, rl
    from public.memberships m join auth.users u on u.id = m.user_id
    where m.org_id = s.org_id and m.user_id = me;
  -- V217: a new site is a new place on the business's list, so the job goes with it (Retests, site
  -- notes, whether a certificate is needed). Where it was linked is kept with the change (`l`), so
  -- a device with work of its own can still tell this correction from anything else.
  select (e.o - 1)::integer into idx from jsonb_array_elements(done) with ordinality e(v, o)
    where not (e.v ? 'item') and e.v ->> 'field' = 'site' order by e.o limit 1;
  if idx is not null then
    select * into lk from public._job_link(s.org_id, d ->> 'site', coalesce(nm, 'Someone'));
    if (coalesce(d ->> 'clientId', ''), coalesce(d ->> 'siteId', '')) is distinct from (lk.cid, lk.sid) then
      done := jsonb_set(done, array[idx::text, 'l'], jsonb_build_object('c', d -> 'clientId', 's', d -> 'siteId'));
      d := d || jsonb_build_object('clientId', lk.cid, 'siteId', lk.sid);
    end if;
  end if;
  stamp := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  if jsonb_typeof(d -> 'items') = 'array' then d := jsonb_set(d, '{items}', its); end if;
  d := d || jsonb_build_object('correctedAt', stamp,
    'corrections', (case when jsonb_typeof(d -> 'corrections') = 'array' then d -> 'corrections' else '[]'::jsonb end)
      || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
           'at', stamp, 'by', me, 'name', left(nm, 80), 'role', rl, 'reason', why, 'changes', done))));
  -- A CSV made before the correction no longer matches (V14's "modified since export").
  if coalesce(d ->> 'exportedAt', '') <> '' then d := d || '{"exportDirty": true}'::jsonb; end if;
  update public.sessions x set doc = d, last_modified = now() where x.user_id = holder and x.id = job;
  return jsonb_build_object('at', stamp, 'doc', d);
end;
$$;

-- ------------------------------------------------------------ 5. certificates switched off
-- The businesses the caller runs that make no certificates (PDF reports off): ids only. By
-- today_counts' own rule: change both.
create or replace function public.business_certs_off()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.org_id order by m.org_id), '{}'::uuid[])
    from public.memberships m
    left join public.cert_settings c on c.org_id = m.org_id
    left join lateral (
      select x.doc -> 'settings' as s from public.records x
       where x.kind = 'settings' and x.id = 'settings_report' and not x.deleted
         and x.user_id = (select w.user_id from public.memberships w where w.org_id = m.org_id and w.role = 'owner' order by w.created_at, w.user_id limit 1)) r on true
   where m.user_id = (select auth.uid()) and m.role in ('owner', 'team_leader', 'office')
     and (coalesce(c.settings, r.s) -> 'enabled') is distinct from 'true'::jsonb
$$;

-- ------------------------------------------------------------ 6. Supabase's warnings
-- Who is asking, worked out once a read and not once a row. The rules say what they said.
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "read job moves" on public.job_moves;
create policy "read job moves" on public.job_moves for select to authenticated
  using (user_id = (select auth.uid()) or public.can_read_org(from_org) or public.can_read_org(to_org));

create index if not exists departures_user on public.departures (user_id);
create index if not exists history_open_org on public.history_open (org_id);
create index if not exists invites_invited_by on public.invites (invited_by);
create index if not exists job_moves_decided_by on public.job_moves (decided_by);
create index if not exists job_moves_requested_by on public.job_moves (requested_by);
create index if not exists job_moves_to_org on public.job_moves (to_org);

alter function public.patgo_safe_id(text) set search_path = '';
alter function public.patgo_safe_item_id(jsonb) set search_path = '';
alter function public.patgo_safe_picture(jsonb) set search_path = '';
alter function public.patgo_job_ok(text, jsonb) set search_path = '';
alter function public.patgo_record_ok(text, jsonb) set search_path = '';

-- A trigger's function is run by its table, never by a person: nobody needs the right to call it.
do $trg$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $trg$;

revoke all on function public._cert_high(uuid, text), public._cert_next(uuid, text), public._place_json(public.business_places), public._place_fold(uuid, uuid, text[], boolean, text, text),
  public._retest_links(uuid), public._place_at(uuid, text), public._place_lines(uuid, text), public._place_now(uuid, text), public._also_at(public.sessions, uuid, text[]),
  public._job_link(uuid, text, text) from public, anon, authenticated;
revoke all on function public.place_edit(uuid, uuid, text, uuid), public.retest_due(uuid), public.today_counts(uuid), public.site_also(uuid, text), public.site_also_job(uuid, text, uuid, text),
  public.combine_list(uuid, text, uuid), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean), public.correct_job(uuid, text, uuid, jsonb, text), public.business_certs_off() from public, anon;
grant execute on function public.place_edit(uuid, uuid, text, uuid), public.retest_due(uuid), public.today_counts(uuid), public.site_also(uuid, text), public.site_also_job(uuid, text, uuid, text),
  public.combine_list(uuid, text, uuid), public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean), public.correct_job(uuid, text, uuid, jsonb, text), public.business_certs_off() to authenticated;
-- ================================================================ end V217

-- ================================================================ V219
-- A new team's client list starts by itself. KEEP IN STEP with supabase/v219-client-list.sql
-- (the same, plus self-checks O1–O4). Kept in step by harness 170.
--
-- Round R122 (26 Dec, Peter: 1A). V189 filled a team's shared list only when somebody JOINED, from
-- the jobs there already; and an Engineer can't start an empty one (V176). So a business that
-- invited its people before it had any jobs never got a list, and Retests showed nothing due.
-- Now a team's job puts its own client and site on the list as it reaches the cloud, whichever
-- way it comes and however many come at once. An empty list is filled from every job (V189's
-- _places_seed, the Owner's notes and contacts with it), unless somebody emptied it themselves:
-- then only this job's place goes on.
create or replace function public._places_from_job()
returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare t text := btrim(coalesce(new.doc ->> 'site', '')); i integer; c uuid; ids text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  -- ⚠ Runs on every job a device sends: nearly all of them stop here.
  if new.deleted or t = '' or new.org_id is null then return null; end if;
  if tg_op = 'UPDATE' and new.org_id is not distinct from old.org_id and not old.deleted
     and t = btrim(coalesce(old.doc ->> 'site', '')) then return null; end if;
  begin
    if public.org_size(new.org_id) < 2 then return null; end if;
    if not exists (select 1 from public.business_places p where p.org_id = new.org_id)
       and not exists (select 1 from public.history y where y.org_id = new.org_id and y.k = 'place_gone') then
      perform public._places_seed(new.org_id);
      return null;
    end if;
    if public._place_at(new.org_id, t) is not null then return null; end if;   -- there already, by any name it has had
    i := strpos(t, ' — ');
    if i > 0 then
      if public._place_key(left(t, i - 1)) <> '' then
        c := public._place_put(new.org_id, 'client', null, left(t, i - 1), case when new.doc ->> 'clientId' ~ ids then (new.doc ->> 'clientId')::uuid end, 'PATGo');
      end if;
      if public._place_key(substr(t, i + 3)) <> '' then
        perform public._place_put(new.org_id, 'site', c, substr(t, i + 3), case when new.doc ->> 'siteId' ~ ids then (new.doc ->> 'siteId')::uuid end, 'PATGo');
      end if;
    elsif exists (select 1 from public.business_places p where p.org_id = new.org_id and p.kind = 'client'
                    and (p.key = public._place_key(t) or public._place_key(t) = any(p.aka))) then
      return null;   -- a client on its own, already there
    elsif coalesce(new.doc ->> 'clientId', '') <> '' and coalesce(new.doc ->> 'siteId', '') = '' then
      perform public._place_put(new.org_id, 'client', null, t, case when new.doc ->> 'clientId' ~ ids then (new.doc ->> 'clientId')::uuid end, 'PATGo');
    else
      perform public._place_put(new.org_id, 'site', null, t, case when new.doc ->> 'siteId' ~ ids then (new.doc ->> 'siteId')::uuid end, 'PATGo');
    end if;
  exception when others then
    null;   -- a full list, say: the job still arrives
  end;
  return null;
end;
$$;
drop trigger if exists places_from_job on public.sessions;
create trigger places_from_job after insert or update of doc, org_id, deleted on public.sessions
  for each row execute function public._places_from_job();
revoke all on function public._places_from_job() from public, anon, authenticated;

-- …and every team whose list never started.
do $seed$
declare o uuid;
begin
  for o in select m.org_id from public.memberships m
            where not exists (select 1 from public.business_places p where p.org_id = m.org_id)
              and not exists (select 1 from public.history y where y.org_id = m.org_id and y.k = 'place_gone')
            group by m.org_id having count(*) > 1 loop
    perform public._places_seed(o);
  end loop;
end
$seed$;
-- ================================================================ end V219

-- ================================================================ V227
-- When PATGo goes wrong, PATGo is told. KEEP IN STEP with supabase/v227-fault-report.sql
-- (the same, plus self-checks P1–P7). Kept in step by harness 179.
--
-- Agreed 26 Dec (Peter): anonymous. A device that is signed in sends what broke, the version, the
-- page, the DAY and what kind of device it is (faults.js). ⚠ Signing in is asked for only so that
-- nobody outside can fill this up: who it was is never written down, here or in a message. Never add
-- a column, a line in a log or a notice that says.
--   faults       one row for each different fault, with how many times it has been reported
--   fault_seen   each report, 90 days
--   fault_mail   where the email goes, and when the last one went
-- To read them (Claude, or the SQL Editor):  select * from public.faults order by last_on desc, n desc;
--   and one's devices:  select on_day, v, page, took, d from public.fault_seen where sig = '…';
create table if not exists public.faults (
  sig text primary key,
  kind text not null, words text not null, place text not null default '',
  first_on date not null, last_on date not null,
  first_v text not null default '', last_v text not null default '',
  n integer not null default 1,
  told boolean not null default false
);
create table if not exists public.fault_seen (
  id uuid primary key default gen_random_uuid(),   -- not a running number: that would say what came after what
  sig text not null references public.faults (sig) on delete cascade,
  on_day date not null, v text not null default '', page text not null default '', took numeric, d jsonb not null default '{}'::jsonb
);
create index if not exists fault_seen_sig on public.fault_seen (sig);
create index if not exists fault_seen_day on public.fault_seen (on_day);
create table if not exists public.fault_mail (
  id integer primary key default 1 check (id = 1),
  mail_to text not null default 'hello@patgo.co.uk', mailed_at timestamptz, result text
);
insert into public.fault_mail (id) values (1) on conflict (id) do nothing;
alter table public.faults enable row level security;
alter table public.fault_seen enable row level security;
alter table public.fault_mail enable row level security;
revoke all on public.faults, public.fault_seen, public.fault_mail from public, anon, authenticated;

-- One report. Anything it doesn't know is dropped, and everything is cut to size: it is written by a
-- device, so it is never trusted. 500 a day are kept; past that they are only counted.
create or replace function public.fault_report(r jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare k text; m text; w text; ver text; day date; s text; dev jsonb;
begin
  if auth.uid() is null then raise exception 'patgo_fault_signed_out'; end if;
  k := coalesce(r ->> 'k', '');
  m := btrim(left(regexp_replace(coalesce(r ->> 'm', ''), '[^[:space:]@]+@[^[:space:]@]+', '…', 'g'), 200));
  if k not in ('tap', 'start', 'error', 'promise', 'save', 'read', 'report', 'export') or m = '' then return false; end if;
  w := case when r ->> 'w' ~ '^[A-Za-z0-9._-]{1,40}(:[0-9]{1,6})?$' then r ->> 'w' else '' end;
  ver := case when r ->> 'v' ~ '^V[0-9]{1,4}(\.[0-9]{1,2})?$' then r ->> 'v' else '' end;
  begin day := (r ->> 'day')::date; exception when others then day := null; end;
  if day is null or day > current_date + 1 or day < current_date - 31 then day := current_date; end if;
  select coalesce(jsonb_object_agg(e.key, left(e.value, 60)), '{}'::jsonb) into dev
    from jsonb_each_text(case when jsonb_typeof(r -> 'd') = 'object' then r -> 'd' else '{}'::jsonb end) e
   where e.key in ('dev', 'model', 'os', 'scr', 'mode', 'text', 'sig', 'mb') and coalesce(e.value, '') <> '';
  s := md5(k || '|' || m || '|' || split_part(w, ':', 1));
  if not exists (select 1 from public.faults f where f.sig = s)
     and (select count(*) from public.faults f where f.first_on >= current_date - 1) >= 100 then return false; end if;
  insert into public.faults as f (sig, kind, words, place, first_on, last_on, first_v, last_v)
       values (s, k, m, w, day, day, ver, ver)
  on conflict (sig) do update set n = f.n + 1, last_on = greatest(f.last_on, excluded.last_on), first_on = least(f.first_on, excluded.first_on),
       last_v = excluded.last_v, place = excluded.place;
  if (select count(*) from public.fault_seen x where x.on_day >= current_date - 1) < 500 then
    insert into public.fault_seen (sig, on_day, v, page, took, d)
         values (s, day, ver, case when r ->> 'p' ~ '^[A-Za-z]{1,40}$' then r ->> 'p' else '' end,
                 case when r ->> 'tk' ~ '^[0-9]{1,5}(\.[0-9]{1,3})?$' then (r ->> 'tk')::numeric end, dev);
  end if;
  return true;
end;
$$;
revoke all on function public.fault_report(jsonb) from public, anon;
grant execute on function public.fault_report(jsonb) to authenticated;

-- Hourly: lets go of what is 90 days old, and asks for the email if there is a fault nobody has been
-- told about. The function sits beside bin-files, whose address is the one already set (V172).
create or replace function public.faults_tick()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare url text;
begin
  delete from public.fault_seen x where x.on_day < current_date - 90;
  delete from public.faults f where f.last_on < current_date - 90;
  if not exists (select 1 from public.faults f where not f.told) then return 'nothing new'; end if;
  select regexp_replace(s.files_url, 'bin-files$', 'fault-mail') into url from public.bin_settings s where s.id = 1;
  if coalesce(url, '') !~ '^https://[^/]+/functions/v1/fault-mail$' then return 'no address'; end if;
  perform net.http_post(url := url, body := '{"from":"database"}'::jsonb,
                        headers := '{"content-type":"application/json"}'::jsonb);
  return 'asked';
end;
$$;
select cron.schedule('patgo-faults', '37 * * * *', 'select public.faults_tick()');

-- The Edge Function's two calls. The first takes the hour as it answers, so however often it is asked,
-- and by whoever, one email an hour goes at most.
create or replace function public.fault_mail_due()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare t text; out_ jsonb;
begin
  if not exists (select 1 from public.faults f where not f.told) then return null; end if;
  update public.fault_mail x set mailed_at = now() where x.id = 1 and (x.mailed_at is null or x.mailed_at < now() - interval '50 minutes') returning x.mail_to into t;
  if t is null then return null; end if;
  select jsonb_agg(jsonb_build_object('sig', q.sig, 'kind', q.kind, 'words', q.words, 'place', q.place, 'v', q.last_v, 'n', q.n, 'day', q.last_on, 'devices', q.dv, 'pages', q.pg) order by q.n desc, q.sig) into out_
    from (select f.*,
            (select coalesce(jsonb_agg(distinct coalesce(x.d ->> 'model', x.d ->> 'dev')) filter (where coalesce(x.d ->> 'model', x.d ->> 'dev') is not null), '[]'::jsonb) from public.fault_seen x where x.sig = f.sig) as dv,
            (select coalesce(jsonb_agg(distinct x.page) filter (where x.page <> ''), '[]'::jsonb) from public.fault_seen x where x.sig = f.sig) as pg
            from public.faults f where not f.told order by f.n desc, f.sig limit 20) q;
  return jsonb_build_object('to', t, 'faults', out_);
end;
$$;
create or replace function public.fault_mail_done(sigs text[], ok boolean, why text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if ok then update public.faults f set told = true where f.sig = any(sigs); end if;
  update public.fault_mail x set result = left(coalesce(why, ''), 200) where x.id = 1;
end;
$$;
revoke all on function public.faults_tick(), public.fault_mail_due(), public.fault_mail_done(text[], boolean, text) from public, anon, authenticated;
grant execute on function public.fault_mail_due(), public.fault_mail_done(text[], boolean, text) to service_role;
-- ================================================================ end V227

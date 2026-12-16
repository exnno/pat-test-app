-- PATGo cloud — V176: one shared client and site list per business
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V173's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V176 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public._bin_who(uuid)') is null then
    raise exception 'Run supabase/v172-recently-deleted.sql and v173-delete-requests.sql first — V176 builds on them.';
  end if;
end
$need$;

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

-- ================================================================ self-checks
drop table if exists pg_temp._v176_result;
create temp table _v176_result (n int, check_name text, result text);
insert into _v176_result
select 1, 'the list can''t be read or changed directly by anyone signed in',
  case when (select relrowsecurity from pg_class where oid = 'public.business_places'::regclass)
        and not has_table_privilege('authenticated', 'public.business_places', 'select')
        and not has_table_privilege('authenticated', 'public.business_places', 'insert')
        and not has_table_privilege('authenticated', 'public.business_places', 'update')
        and not has_table_privilege('authenticated', 'public.business_places', 'delete')
        and not has_table_privilege('anon', 'public.business_places', 'select')
       then 'PASS' else 'FAIL' end
union all
select 2, 'the list''s functions are there for a signed-in person, closed to everyone else',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
       then 'PASS' else 'FAIL' end
  from unnest(array['public.place_add(uuid, text, text, uuid, uuid)', 'public.place_notes(uuid, uuid, text, text)',
    'public.place_edit(uuid, uuid, text, uuid)', 'public.place_remove(uuid, uuid)',
    'public.places_share(uuid, jsonb)', 'public.business_places()']) f
union all
select 3, 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._place_gate(uuid, boolean)', 'public._place_put(uuid, text, uuid, text, uuid, text)']) f
union all
select 4, 'renaming, removing and sharing are for the Owner, a Team leader or the Office',
  case when (select prosrc from pg_proc where oid = 'public.place_edit(uuid, uuid, text, uuid)'::regprocedure) like '%_place_gate(o, true)%'
        and (select prosrc from pg_proc where oid = 'public.place_remove(uuid, uuid)'::regprocedure) like '%_place_gate(o, true)%'
        and (select prosrc from pg_proc where oid = 'public.places_share(uuid, jsonb)'::regprocedure) like '%<> ''owner''%'
       then 'PASS' else 'FAIL' end
union all
select 5, 'the same name in other capitals or spacing is one place',
  case when public._place_key('  Market   HALL ') = public._place_key('Market Hall')
        and to_regclass('public.business_places_one') is not null then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes nothing', 'PASS';   -- proved below
do $n6$
begin
  begin
    perform public.place_add(gen_random_uuid(), 'x', 'y');
    update _v176_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_place_signed_out' then update _v176_result set result = 'FAIL' where n = 6; end if;
  end;
  if public.business_places() <> '[]'::jsonb then update _v176_result set result = 'FAIL' where n = 6; end if;
end
$n6$;
select 'N' || n as check, check_name, result from _v176_result order by n;

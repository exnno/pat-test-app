-- PATGo cloud — V188: contacts, Regular customer and the retest period on a business's clients and sites
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V187's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V188 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.places_share(uuid, jsonb)') is null or to_regprocedure('public.site_also(uuid, text)') is null then
    raise exception 'Run supabase/v176-shared-lists.sql and v187-teammates-site.sql first — V188 builds on them.';
  end if;
end
$need$;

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

-- ================================================================ self-checks
drop table if exists pg_temp._v188_result;
create temp table _v188_result (n int, check_name text, result text);
insert into _v188_result
select 1, 'the list is still closed to direct reads and changes',
  case when (select relrowsecurity from pg_class where oid = 'public.business_places'::regclass)
        and not has_table_privilege('authenticated', 'public.business_places', 'select')
        and not has_table_privilege('authenticated', 'public.business_places', 'update')
       then 'PASS' else 'FAIL' end
union all
select 2, 'the details function is there for a signed-in person, closed to everyone else; its helpers closed to all',
  case when has_function_privilege('authenticated', 'public.place_details(uuid, uuid, jsonb, jsonb)', 'execute')
        and not has_function_privilege('anon', 'public.place_details(uuid, uuid, jsonb, jsonb)', 'execute')
        and not has_function_privilege('authenticated', 'public._place_contact(text, text)', 'execute')
        and not has_function_privilege('authenticated', 'public._place_json(public.business_places)', 'execute')
       then 'PASS' else 'FAIL' end
union all
select 3, 'contacts are cleaned and checked: a phone number, an email address',
  case when public._place_contact('p', ' 0115  496 0123 ') = '0115 496 0123'
        and public._place_contact('p', '0115 x') is null
        and public._place_contact('m', 'jo@oakfield.example') = 'jo@oakfield.example'
        and public._place_contact('m', 'not an email') is null
        and public._place_contact('m', '') = ''
        and public._place_contact('n', repeat('a', 81)) is null
       then 'PASS' else 'FAIL' end
union all
select 4, 'only a site is Regular, and the period belongs to a Regular site (1 to 120 months)',
  case when exists (select 1 from pg_constraint where conname = 'business_places_regular')
        and exists (select 1 from pg_constraint where conname = 'business_places_contact_len')
       then 'PASS' else 'FAIL' end
union all
select 5, 'an Engineer sets a site''s contact only (26A); the read and the share carry the new fields',
  case when (select prosrc from pg_proc where oid = 'public.place_details(uuid, uuid, jsonb, jsonb)'::regprocedure)
              like '%role = ''engineer'' and (r.kind <> ''site'' or d ? ''r'' or d ? ''e'')%'
        and (select prosrc from pg_proc where oid = 'public.business_places()'::regprocedure) like '%_place_json(p)%'
        and (select prosrc from pg_proc where oid = 'public.places_share(uuid, jsonb)'::regprocedure) like '%contact_name%'
       then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes nothing', 'PASS';   -- proved below

do $d6$
begin
  begin
    perform public.place_details(gen_random_uuid(), gen_random_uuid(), '{"cn":"x"}'::jsonb);
    update _v188_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_place_signed_out' then update _v188_result set result = 'FAIL' where n = 6; end if;
  end;
end
$d6$;

select 'D' || n as check, check_name, result from _v188_result order by n;

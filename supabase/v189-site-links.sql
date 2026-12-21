-- PATGo cloud — V189: every job linked to its site, "Tidy your sites", and the cloud's due list
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V188's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V189 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.place_details(uuid, uuid, jsonb, jsonb)') is null then
    raise exception 'Run supabase/v188-place-details.sql first — V189 builds on it.';
  end if;
end
$need$;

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

-- ================================================================ self-checks
drop table if exists pg_temp._v189_result;
create temp table _v189_result (n int, check_name text, result text);
insert into _v189_result
select 1, 'business_places has aka and apart, and the read carries them',
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'business_places' and column_name = 'aka')
        and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'business_places' and column_name = 'apart')
        and exists (select 1 from pg_constraint where conname = 'business_places_links_len')
        and (select prosrc from pg_proc where oid = 'public._place_json(public.business_places)'::regprocedure) like '%''ak''%'
       then 'PASS' else 'FAIL' end
union all
select 2, 'merge, keep apart and the due list: signed-in people only; the helpers closed',
  case when has_function_privilege('authenticated', 'public.places_merge(uuid, uuid, uuid, text, jsonb)', 'execute')
        and has_function_privilege('authenticated', 'public.places_apart(uuid, uuid, uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.retest_due(uuid)', 'execute')
        and not has_function_privilege('anon', 'public.retest_due(uuid)', 'execute')
        and not has_function_privilege('anon', 'public.places_merge(uuid, uuid, uuid, text, jsonb)', 'execute')
        and not has_function_privilege('authenticated', 'public._places_seed(uuid)', 'execute')
        and not has_function_privilege('authenticated', 'public._place_fold(uuid, uuid, text[], boolean, text, text)', 'execute')
       then 'PASS' else 'FAIL' end
union all
select 3, 'every team has a shared list (filled from its jobs) unless it has no jobs with a place',
  case when not exists (
         select 1 from public.memberships m group by m.org_id
         having count(*) > 1
            and not exists (select 1 from public.business_places p where p.org_id = m.org_id)
            and exists (select 1 from public.sessions x where x.org_id = m.org_id and not x.deleted and btrim(coalesce(x.doc ->> 'site', '')) <> ''))
       then 'PASS' else 'FAIL' end
union all
select 4, 'a second person joining fills the list',
  case when exists (select 1 from pg_trigger where tgname = 'places_seed_on_join' and tgrelid = 'public.memberships'::regclass)
       then 'PASS' else 'FAIL' end
union all
select 5, 'a name merged away still finds its place (2A)',
  case when (select prosrc from pg_proc where oid = 'public._place_put(uuid, text, uuid, text, uuid, text)'::regprocedure) like '%ky = any(p.aka)%'
        and (public._job_place_keys('Acme  Ltd — Unit 1')).ck = 'acme ltd' and (public._job_place_keys('Yard')).ck = ''
        and public._due_date('2025-13-45') is null and public._due_date('2025-06-10') = date '2025-06-10'
       then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes and shows nothing', 'PASS';   -- proved below

do $e6$
begin
  begin
    perform public.retest_due(gen_random_uuid());
    update _v189_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_due_signed_out' then update _v189_result set result = 'FAIL' where n = 6; end if;
  end;
  begin
    perform public.places_merge(gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'x');
    update _v189_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_place_signed_out' then update _v189_result set result = 'FAIL' where n = 6; end if;
  end;
end
$e6$;

select 'E' || n as check, check_name, result from _v189_result order by n;

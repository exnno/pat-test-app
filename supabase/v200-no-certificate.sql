-- PATGo cloud — V200: jobs that don't need a certificate
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before the V200 app files go up: Dashboard → SQL Editor →
-- New query → paste this whole file → Run. If the editor asks about RLS, choose "Run without
-- RLS" (no table is made). Safe to run again. A new project gets the same from schema.sql.
--
-- No job, photo or setting is changed. The result is a short table of checks. Every row must
-- say PASS.

do $need$
begin
  if to_regprocedure('public.people_jobs(uuid, uuid)') is null then
    raise exception 'Run supabase/v198-people.sql first';
  end if;
end $need$;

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

-- ================================================================ self-checks
create or replace function pg_temp._v200_refused(q text, want text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = want;
end;
$$;

select 'N1' as check, 'signed-in people can use the functions; signed-out people can''t' as check_name,
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end as result
  from unnest(array['public.cert_need(uuid, text, uuid, text)', 'public.place_details(uuid, uuid, jsonb, jsonb)', 'public.places_share(uuid, jsonb)',
                    'public.people_jobs(uuid, uuid)', 'public.today_counts(uuid)']) f
union all
select 'N2', 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._place_cert(text, text)', 'public._job_cert(jsonb)', 'public._place_json(public.business_places)', 'public._places_seed(uuid)',
                    'public._place_fold(uuid, uuid, text[], boolean, text, text)']) f
union all
select 'N3', 'only the three answers are taken, and "needed" only from a site or a job',
  case when public._place_cert('client', 'no') = 'no' and public._place_cert('client', 'yes') = '' and public._place_cert('site', 'yes') = 'yes'
        and public._place_cert('site', 'maybe') = '' and public._job_cert('{"certNeed": "no"}') = 'no' and public._job_cert('{"certNeed": true}') is null
        and exists (select 1 from pg_constraint where conname = 'business_places_cert') then 'PASS' else 'FAIL' end
union all
select 'N4', 'the shared lists are still closed to direct reads and changes',
  case when (select relrowsecurity from pg_class where oid = 'public.business_places'::regclass)
        and not has_table_privilege('authenticated', 'public.business_places', 'select')
        and not has_table_privilege('authenticated', 'public.business_places', 'update') then 'PASS' else 'FAIL' end
union all
select 'N5', 'with nobody signed in nothing is changed or shown',
  case when pg_temp._v200_refused('select public.cert_need(gen_random_uuid(), ''x'', null, ''no'')', 'patgo_certneed_signed_out')
        and pg_temp._v200_refused('select public.today_counts(gen_random_uuid())', 'patgo_today_signed_out') then 'PASS' else 'FAIL' end
union all
select 'N6', 'only a locked job, and only for the Owner, a Team leader or the Office',
  case when prosrc like '%not in (''owner'',''team_leader'',''office'')%' and prosrc like '%patgo_certneed_unlocked%' then 'PASS' else 'FAIL' end
  from pg_proc where oid = 'public.cert_need(uuid, text, uuid, text)'::regprocedure
order by 1;

-- PATGo cloud — V217: five known faults, and Supabase's warnings
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before the V217 app files go up: Dashboard → SQL Editor →
-- New query → paste this whole file → Run. If the editor asks about RLS, choose "Run without
-- RLS" (the file switches it on for its own table). Safe to run again. A new project gets the
-- same from schema.sql (its last section).
--
-- No job, client, site or photo is changed. The result is a short table of checks. Every row
-- must say PASS.

do $need$
begin
  if to_regprocedure('public.tested_mine()') is null then
    raise exception 'Run supabase/v208-lifetime.sql first';
  end if;
end $need$;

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

-- ================================================================ self-checks
create or replace function pg_temp._v217_refused(q text)
returns text language plpgsql as $$
begin
  execute q;
  return '';
exception when others then return sqlerrm;
end;
$$;

select 'N1' as check, 'certificate numbers given out are noted, closed to the app' as check_name,
  case when (select c.relrowsecurity from pg_class c where c.oid = 'public.cert_given'::regclass)
        and not has_table_privilege('authenticated', 'public.cert_given', 'select, insert, update, delete')
        and not has_table_privilege('anon', 'public.cert_given', 'select, insert, update, delete')
        and pg_get_functiondef('public._cert_next(uuid, text)'::regprocedure) like '%insert into public.cert_given%' then 'PASS' else 'FAIL' end as result
union all
select 'N2', 'every site can keep the clients it was under',
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'business_places' and column_name = 'under')
        and pg_get_functiondef('public.place_edit(uuid, uuid, text, uuid)'::regprocedure) like '%under = un%' then 'PASS' else 'FAIL' end
union all
select 'N3', 'a place is known by every name it has had',
  case when not exists (select 1 from public.business_places p left join public.business_places c on c.id = p.client_id
                         where p.kind = 'site' and not (public._site_key(case when c.id is null then p.name else c.name || ' — ' || p.name end)
                                                        = any(public._place_lines(p.org_id, case when c.id is null then p.name else c.name || ' — ' || p.name end))))
       then 'PASS' else 'FAIL' end
union all
select 'N4', 'the parts behind it are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._place_at(uuid, text)', 'public._place_lines(uuid, text)', 'public._place_now(uuid, text)', 'public._job_link(uuid, text, text)', 'public._cert_next(uuid, text)', 'public._retest_links(uuid)']) f
union all
select 'N5', 'signed-in people can use the rest; signed-out people can''t',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end
  from unnest(array['public.place_edit(uuid, uuid, text, uuid)', 'public.retest_due(uuid)', 'public.today_counts(uuid)', 'public.site_also(uuid, text)', 'public.site_also_job(uuid, text, uuid, text)',
    'public.combine_list(uuid, text, uuid)', 'public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean)', 'public.correct_job(uuid, text, uuid, jsonb, text)', 'public.business_certs_off()']) f
union all
select 'N6', 'with nobody signed in a job can''t be corrected',
  case when pg_temp._v217_refused('select public.correct_job(gen_random_uuid(), ''x'', null, ''[{}]'')') = 'patgo_correct_signed_out' then 'PASS' else 'FAIL' end
union all
select 'N7', 'the six links have an index; the five small functions a fixed path',
  case when (select count(*) from pg_indexes where schemaname = 'public' and indexname in ('departures_user', 'history_open_org', 'invites_invited_by', 'job_moves_decided_by', 'job_moves_requested_by', 'job_moves_to_org')) = 6
        and (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('patgo_safe_id', 'patgo_safe_item_id', 'patgo_safe_picture', 'patgo_job_ok', 'patgo_record_ok')
               and exists (select 1 from unnest(p.proconfig) x where x like 'search_path=%')) = 5 then 'PASS' else 'FAIL' end
union all
select 'N8', 'nobody can call a trigger''s function; every job still passes its check',
  case when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
                      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute')))
          or exists (select 1 from public.sessions s where not public.patgo_job_ok(s.id, s.doc)) then 'FAIL' else 'PASS' end
order by 1;

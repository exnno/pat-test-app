-- PATGo cloud — V206: what the full test found
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V203's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run (without RLS, if it asks). Safe to run again,
-- and safe to run before or after the V206 app files go up. A new project gets the
-- same from schema.sql (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.testers_setup(uuid)') is null or to_regprocedure('public._job_cert(jsonb)') is null then
    raise exception 'Run supabase/v203-testers.sql first: V206 builds on it.';
  end if;
end
$need$;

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

-- ================================================================ self-checks
-- (No table is made for the answers: that is what sets off the editor's RLS question.)
create or replace function pg_temp._v206_src(f text)
returns text language sql as $$ select p.prosrc from pg_proc p where p.oid = to_regprocedure(f) $$;
create or replace function pg_temp._v206_refused(q text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = 'patgo_cert_not_allowed';
end;
$$;

select 'K1' as check, 'there is one way to take a certificate number, for a signed-in person only' as check_name,
  case when (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'cert_take') = 1
        and has_function_privilege('authenticated', 'public.cert_take(uuid, text)', 'execute') and not has_function_privilege('anon', 'public.cert_take(uuid, text)', 'execute')
        and not has_function_privilege('authenticated', 'public._cert_next(uuid, text)', 'execute') and not has_function_privilege('authenticated', 'public._cert_high(uuid, text)', 'execute') then 'PASS' else 'FAIL' end as result
union all
select 'K2', 'every certificate, combined ones too, steps over a number already used',
  case when pg_temp._v206_src('public.cert_take(uuid, text)') like '%_cert_next%' and pg_temp._v206_src('public.combine_save(uuid, jsonb, text, integer, boolean, boolean, boolean)') like '%_cert_next(org%'
        and pg_temp._v206_src('public.cert_settings_save(uuid, jsonb, integer)') like '%_cert_high%' then 'PASS' else 'FAIL' end
union all
select 'K3', 'a client or site renamed keeps its old name behind it',
  case when pg_temp._v206_src('public.place_edit(uuid, uuid, text, uuid)') like '%array[r.key] || p.aka%' then 'PASS' else 'FAIL' end
union all
select 'K4', 'the Office sees Recently deleted, and only the Owner puts back or deletes for good',
  case when pg_temp._v206_src('public.bin_list()') like '%''office''%' and pg_temp._v206_src('public._bin_mine(uuid)') not like '%office%'
        and pg_temp._v206_src('public.bin_restore(bigint)') like '%_bin_mine%' and pg_temp._v206_src('public.bin_forget(bigint)') like '%_bin_mine%' then 'PASS' else 'FAIL' end
union all
select 'K5', 'Today counts a certificate however old its job is',
  case when pg_temp._v206_src('public.today_counts(uuid)') not like '%>= since%' and pg_temp._v206_src('public.today_counts(uuid)') like '%partition by g.ci%' then 'PASS' else 'FAIL' end
union all
select 'K6', 'History writes its lines, and a fault in it still stops nothing',
  case when (select count(*) from pg_trigger t where t.tgenabled = 'O' and t.tgname in ('history_session', 'history_combined', 'history_plan', 'history_place', 'history_certset')) = 5
        and (select bool_and(p.prosrc like '%exception when others then%') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('history_session', 'history_combined', 'history_plan', 'history_place', 'history_certset', 'cert_settings_save')) then 'PASS' else 'FAIL' end
union all
select 'K7', 'the functions behind them are closed to the app',
  case when bool_and(not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) and count(*) = 8 then 'PASS' else 'FAIL' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_cert_high', '_cert_pre', '_cert_next', 'history_session', 'history_combined', 'history_plan', 'history_place', 'history_certset')
union all
select 'K8', 'with nobody signed in it gives and shows nothing',
  case when pg_temp._v206_refused('select public.cert_take(gen_random_uuid(), ''A'')') and pg_temp._v206_refused('select public.cert_lowest(gen_random_uuid(), ''A'')')
        and not exists (select 1 from public.bin_list()) then 'PASS' else 'FAIL' end
order by 1;

-- PATGo cloud — V203: a business's testers and their calibration
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V202's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run (without RLS, if it asks). Safe to run again,
-- and safe to run before or after the V203 app files go up. A new project gets the
-- same from schema.sql (its last section).
--
-- The result is a short table of checks. Every row must say PASS.
--
-- ⚠ It makes cert_tester (V171.1) again. If supabase/v171-1-tester.sql is ever run
-- again, run this file again after it.

do $need$
begin
  if to_regprocedure('public.history_list(uuid, uuid, text, bigint)') is null then
    raise exception 'Run supabase/v202-history.sql first — V203 builds on it.';
  end if;
end
$need$;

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

-- ================================================================ self-checks
-- (No table is made for the answers: that is what sets off the editor's RLS question.)
create or replace function pg_temp._v203_refused(q text)
returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return sqlerrm = 'patgo_tester_signed_out';
end;
$$;

select 'J1' as check, 'the testers can''t be read or changed directly by anyone' as check_name,
  case when c.relrowsecurity and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete, truncate') and not has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate')
        and not exists (select 1 from pg_policy p where p.polrelid = c.oid) then 'PASS' else 'FAIL' end as result
  from pg_class c where c.oid = 'public.business_testers'::regclass
union all
select 'J2', 'their functions are there for a signed-in person, closed to everyone else',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) then 'PASS' else 'FAIL' end
  from unnest(array['public.tester_save(uuid, uuid, jsonb, integer)', 'public.tester_hold(uuid, uuid, uuid, integer)', 'public.tester_remove(uuid, uuid)',
    'public.testers_setup(uuid)', 'public.testers_share(uuid, jsonb)', 'public.business_testers(text)', 'public.cert_tester(uuid, text, uuid)']) f
union all
select 'J3', 'the functions behind them are closed to the app',
  case when count(*) = 8 and bool_and(not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) then 'PASS' else 'FAIL' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_tester_gate', '_tester_name', '_tester_date', '_tester_row', '_tester_can_hold', '_testers_found', 'tester_let_go', 'tester_history')
union all
select 'J4', 'adding, changing, removing and sharing are for the people who run the business',
  case when bool_and(p.prosrc like '%public._tester_gate(o, true)%') and count(*) = 4 then 'PASS' else 'FAIL' end
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('tester_save', 'tester_remove', 'testers_setup', 'testers_share')
union all
select 'J5', 'someone leaving lets go of theirs, and changes go in the History without stopping them',
  case when (select count(*) from pg_trigger t where t.tgenabled = 'O' and t.tgname in ('tester_let_go', 'tester_history')) = 2
        and strpos((select p.prosrc from pg_proc p where p.oid = 'public.tester_history()'::regprocedure), 'exception when others then') > 0 then 'PASS' else 'FAIL' end
union all
select 'J6', 'a certificate made in the cloud knows the business''s testers and serial numbers',
  case when p.prosrc like '%public.business_testers%' and p.prosrc like '%''serial''%' then 'PASS' else 'FAIL' end from pg_proc p where p.oid = 'public.cert_tester(uuid, text, uuid)'::regprocedure
union all
select 'J7', 'with nobody signed in it shows and changes nothing',
  case when pg_temp._v203_refused('select public.tester_save(gen_random_uuid(), gen_random_uuid(), ''{"mk":"x"}'')') and pg_temp._v203_refused('select public.tester_hold(gen_random_uuid(), gen_random_uuid(), null)')
        and public.business_testers() -> 'rows' = '[]'::jsonb then 'PASS' else 'FAIL' end
order by 1;

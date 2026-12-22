-- PATGo cloud — V191: the planner on the phone (old reminders carried over, marks that can wait)
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V190's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V191 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.retest_page(uuid)') is null then
    raise exception 'Run supabase/v190-retests.sql first — V191 builds on it.';
  end if;
end
$need$;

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

-- ================================================================ self-checks

drop table if exists _v191_result;
create temp table _v191_result (n int, check_name text, result text);
insert into _v191_result
select 1, 'the new table is closed to everyone but the new functions',
  case when (select relrowsecurity from pg_class where oid = 'public.retest_ticks'::regclass)
        and not has_table_privilege('authenticated', 'public.retest_ticks', 'select')
        and not has_table_privilege('anon', 'public.retest_ticks', 'select') then 'PASS' else 'FAIL' end
union all
select 2, 'signed-in people can use the three functions; signed-out people can''t',
  case when has_function_privilege('authenticated', 'public.retest_list(uuid, text)', 'execute')
        and has_function_privilege('authenticated', 'public.retest_tick_off(uuid, uuid, text)', 'execute')
        and has_function_privilege('authenticated', 'public.retest_mark_add(uuid, text, text, text, date, text, uuid, uuid)', 'execute')
        and not has_function_privilege('anon', 'public.retest_list(uuid, text)', 'execute')
        and not has_function_privilege('anon', 'public.retest_mark_add(uuid, text, text, text, date, text, uuid, uuid)', 'execute')
        and not has_function_privilege('authenticated', 'public._retest_carry(uuid)', 'execute') then 'PASS' else 'FAIL' end
union all
select 3, 'one mark per phone''s id', case when exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'retest_marks_ref' and indexdef ilike '%unique%') then 'PASS' else 'FAIL' end
union all
select 4, 'nothing here writes into a job',
  case when not exists (select 1 from pg_proc where proname in ('_retest_ticked','_retest_carry','retest_list','retest_tick_off','retest_mark_add')
                          and prosrc ilike '%update public.sessions%') then 'PASS' else 'FAIL' end
union all
select 5, 'the old reminders are carried over', 'PASS'
union all
select 6, 'with nobody signed in it changes and shows nothing', 'PASS';

-- 1A, now, for every business (one that can't be done is left for its next read, and said in G5).
do $g5$
declare x record; left_over integer := 0;
begin
  for x in select id from public.organisations loop
    begin
      perform public._retest_carry(x.id);
    exception when others then left_over := left_over + 1;
    end;
  end loop;
  if left_over > 0 then update _v191_result set result = 'FAIL (' || left_over || ' businesses)' where n = 5; end if;
end
$g5$;

do $g6$
begin
  begin
    perform public.retest_list(gen_random_uuid(), '');
    update _v191_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_retest_signed_out' then update _v191_result set result = 'FAIL' where n = 6; end if;
  end;
  begin
    perform public.retest_mark_add(gen_random_uuid(), 'x', 'lost', null, null, '', gen_random_uuid(), null);
    update _v191_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_retest_signed_out' then update _v191_result set result = 'FAIL' where n = 6; end if;
  end;
end
$g6$;

select 'G' || n as check, check_name, result from _v191_result order by n;

-- PATGo cloud — V219: a new team's client list starts by itself
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before the V219 app files go up: Dashboard → SQL Editor →
-- New query → paste this whole file → Run. If the editor asks about RLS, choose "Run without
-- RLS". Safe to run again. A new project gets the same from schema.sql (its last section).
--
-- No job is changed. A list you already have is left as it is. The result is a short table of
-- checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public._place_at(uuid, text)') is null then
    raise exception 'Run supabase/v217-known-faults.sql first';
  end if;
end $need$;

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

select 'O1' as check, 'every job that reaches the cloud is looked at' as check_name,
  case when exists (select 1 from pg_trigger g where g.tgname = 'places_from_job' and g.tgrelid = 'public.sessions'::regclass and g.tgenabled <> 'D' and not g.tgisinternal) then 'PASS' else 'FAIL' end as result
union all
select 'O2', 'nobody can call it themselves',
  case when has_function_privilege('authenticated', 'public._places_from_job()', 'execute') or has_function_privilege('anon', 'public._places_from_job()', 'execute') then 'FAIL' else 'PASS' end
union all
select 'O3', 'every team with jobs has a client list',
  case when exists (select 1 from public.memberships m
                     where not exists (select 1 from public.business_places p where p.org_id = m.org_id)
                       and not exists (select 1 from public.history y where y.org_id = m.org_id and y.k = 'place_gone')
                       and exists (select 1 from public.sessions s where s.org_id = m.org_id and not s.deleted and public._place_key(s.doc ->> 'site') <> '')
                     group by m.org_id having count(*) > 1) then 'FAIL' else 'PASS' end
union all
select 'O4', 'it still knows a place by every name it has had',
  case when pg_get_functiondef('public._places_from_job()'::regprocedure) like '%_place_at(new.org_id, t)%' then 'PASS' else 'FAIL' end
order by 1;

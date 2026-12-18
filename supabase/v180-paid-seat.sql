-- PATGo cloud — V180: the paid seat rule
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- ⚠ V180.1 (18 Dec): run it AGAIN if you ran it on 18 December or before — someone whose
--   own plan had ended couldn't leave a business (T7 below says if it's in).
--
-- Run ONCE on the test project, after V179's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V180 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- ⚠ It remakes set_main_business (V159), plan_guard (V143) and billing_context (V169).
--   If v143-enforcement.sql, v142-billing.sql, v155-invites.sql, v159-office.sql or
--   v169-seats.sql is ever run again, run this one again after it.
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.paid_role(text)') is null then
    raise exception 'Run supabase/v169-seats.sql first — V180 builds on it.';
  end if;
end
$need$;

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

-- ================================================================ self-checks
drop table if exists pg_temp._v180_result;
create temp table _v180_result (n int, check_name text, result text);
insert into _v180_result
select 1, 'nobody with a paid seat has an unpaid business of their own as their main one',
  case when exists (select 1 from public.memberships m where m.is_default and public._own_aside(m.org_id, m.user_id)) then 'FAIL' else 'PASS' end
union all
select 2, 'everyone has one main business, as before',
  case when exists (select 1 from public.memberships m group by m.user_id having count(*) filter (where m.is_default) <> 1) then 'FAIL' else 'PASS' end
union all
select 3, 'every paid seat knows when it began',
  case when exists (select 1 from public.memberships m where public.paid_role(m.role) <> (m.seat_since is not null)) then 'FAIL' else 'PASS' end
union all
select 4, 'the rule is watching: joining, leaving, roles, plans and new jobs',
  case when (select count(*) from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D'
               and t.tgname in ('seat_since_set', 'main_only_one', 'main_follows_seat', 'main_follows_plan', 'plan_guard_seat')) = 5 then 'PASS' else 'FAIL' end
union all
select 5, 'the helpers are closed to the app; its own two functions are open to a signed-in person only',
  case when (select bool_or(has_function_privilege('authenticated', f, 'execute')) from unnest(array['public._seat_org(uuid)',
               'public._own_aside(uuid, uuid)', 'public._main_to_seat(uuid)', 'public._billing_org(uuid)', 'public.billing_context(uuid)', 'public.plan_guard()']) f)
            or not (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
               from unnest(array['public.set_main_business(uuid)', 'public.my_own_billing()']) f)
            or not has_function_privilege('service_role', 'public.billing_context(uuid)', 'execute')
       then 'FAIL' else 'PASS' end
union all
select 6, 'with nobody signed in there is no plan to read',
  case when public.my_own_billing() is null then 'PASS' else 'FAIL' end
union all
select 7, 'someone whose own plan has ended can still leave a business, or be removed (V180.1)',
  case when pg_get_functiondef('public.plan_guard()'::regprocedure) like '%patgo.lists_follow%' then 'PASS' else 'FAIL' end;
select 'T' || n as check, check_name, result from _v180_result order by n;

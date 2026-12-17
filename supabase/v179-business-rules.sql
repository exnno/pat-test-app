-- PATGo cloud — V179: a business's rules
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V176's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V179 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public._place_gate(uuid, boolean)') is null then
    raise exception 'Run supabase/v176-shared-lists.sql first — V179 builds on it.';
  end if;
end
$need$;

-- ================================================================ V179
-- A business's rules: what its jobs ask for. KEEP IN STEP with
-- supabase/v179-business-rules.sql (the same, plus self-checks R1–R6). Kept in step
-- by harness 123.
--
-- Round R89 (16 Dec, Peter — 1A 2A 3A 4A 5A 6A 7A 8A): the Owner, a Team leader and
-- the Office set them (8A); readings have one switch to turn off (2A).
-- HOW. One row per business, closed to the app: read and written only through the two
-- functions below, the write checking the caller's role in THAT business (V176's
-- _place_gate). The database only keeps the rules: the phone asks, and can always carry
-- on (1A), so no job or item is ever refused for one. `rev` counts the changes: a save
-- names the one it was looking at, and one made over somebody else's newer change
-- writes nothing and gets theirs back.

create table if not exists public.business_rules (
  org_id       uuid primary key references public.organisations(id) on delete cascade,
  doc          jsonb not null,
  rev          integer not null default 1,
  changed_at   timestamptz not null default now(),
  changed_by   uuid,
  changed_name text not null default ''
);
alter table public.business_rules enable row level security;
revoke all on public.business_rules from public, anon, authenticated;

-- What a row may hold, and nothing else: every key, each in its own shape. Null: not
-- an object. `need` keeps its ticks while readings are off, for the next time.
create or replace function public._rules_doc(d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare need jsonb; e text := d ->> 'earth';
begin
  if d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  select coalesce(jsonb_agg(k order by i), '[]'::jsonb) into need
    from unnest(array['earth','insulation','leakage','polarity']) with ordinality t(k, i)
   where jsonb_typeof(d -> 'need') = 'array' and (d -> 'need') ? k;
  if e is null or e !~ '^0\.[0-9]{1,2}$' or e::numeric not between 0.10 and 0.50 then e := '0.15'; end if;
  return jsonb_build_object(
    'readings', coalesce(d -> 'readings' = 'true'::jsonb, false),
    'need',     need,
    'blank',    coalesce(d -> 'blank' = 'true'::jsonb, false),
    'earth',    to_char(e::numeric, 'FM0.00'),
    'photo',    coalesce(d -> 'photo' = 'true'::jsonb, false),
    'reason',   coalesce(d -> 'reason' = 'true'::jsonb, false),
    'place',    coalesce(d -> 'place' = 'true'::jsonb, false));
end;
$$;

-- The row as the phone reads it: o business, d the rules, r its count of changes,
-- b / a who last changed it and when.
create or replace function public._rules_row(r public.business_rules)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('o', r.org_id, 'd', r.doc, 'r', r.rev,
    'b', nullif(r.changed_name, ''), 'a', r.changed_at))
$$;

-- Set them. `was`: the rev the writer was looking at (null: none yet). Answer:
-- {"changed": false, "row"}, or {"changed": true, "row": theirs} with nothing written.
create or replace function public.rules_save(o uuid, doc jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_rules; body jsonb;
begin
  who := public._place_gate(o, true);
  perform pg_advisory_xact_lock(hashtextextended('patgo_rules:' || o::text, 0));   -- one change at a time
  body := public._rules_doc(rules_save.doc);
  if body is null then raise exception 'patgo_rules_bad'; end if;
  select * into r from public.business_rules x where x.org_id = o;
  if r.rev is distinct from was then
    return jsonb_build_object('changed', true, 'row', case when r.org_id is null then null else public._rules_row(r) end);
  end if;
  insert into public.business_rules as x (org_id, doc, changed_at, changed_by, changed_name)
    values (o, body, clock_timestamp(), auth.uid(), who)
    on conflict (org_id) do update set doc = excluded.doc, rev = x.rev + 1,
      changed_at = excluded.changed_at, changed_by = excluded.changed_by, changed_name = excluded.changed_name
    returning * into r;
  return jsonb_build_object('changed', false, 'row', public._rules_row(r));
end;
$$;

-- The phone's read: the rules of every business I'm in, as ONE value. `have` is the
-- stamp of what the phone holds: the same → {"same": true} and nothing is sent again.
create or replace function public.business_rules(have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; s text;
begin
  select coalesce(jsonb_agg(public._rules_row(x) order by x.org_id), '[]'::jsonb) into rows
    from public.business_rules x join public.memberships m on m.org_id = x.org_id and m.user_id = auth.uid();
  s := md5(rows::text);
  if s = have then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', s, 'rows', rows);
end;
$$;

revoke all on function public._rules_doc(jsonb), public._rules_row(public.business_rules) from public, anon, authenticated;
revoke all on function public.rules_save(uuid, jsonb, integer), public.business_rules(text) from public, anon;
grant execute on function public.rules_save(uuid, jsonb, integer), public.business_rules(text) to authenticated;
-- ================================================================ end V179

-- ================================================================ self-checks
drop table if exists pg_temp._v179_result;
create temp table _v179_result (n int, check_name text, result text);
insert into _v179_result
select 1, 'the rules can''t be read or changed directly by anyone signed in',
  case when (select relrowsecurity from pg_class where oid = 'public.business_rules'::regclass)
        and not has_table_privilege('authenticated', 'public.business_rules', 'select')
        and not has_table_privilege('authenticated', 'public.business_rules', 'insert')
        and not has_table_privilege('authenticated', 'public.business_rules', 'update')
        and not has_table_privilege('authenticated', 'public.business_rules', 'delete')
        and not has_table_privilege('anon', 'public.business_rules', 'select')
       then 'PASS' else 'FAIL' end
union all
select 2, 'its functions are there for a signed-in person, closed to everyone else',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
       then 'PASS' else 'FAIL' end
  from unnest(array['public.rules_save(uuid, jsonb, integer)', 'public.business_rules(text)']) f
union all
select 3, 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._rules_doc(jsonb)', 'public._rules_row(public.business_rules)']) f
union all
select 4, 'every change is for the Owner, a Team leader or the Office',
  case when (select prosrc from pg_proc where oid = 'public.rules_save(uuid, jsonb, integer)'::regprocedure) like '%public._place_gate(o, true)%'
       then 'PASS' else 'FAIL' end
union all
select 5, 'a rule is only ever on or off; the ticks are kept; an odd earth limit is 0.15',
  case when public._rules_doc('{"readings":"yes","need":["polarity","x","earth"],"photo":true,"earth":"0.9","junk":1}')
          = '{"readings":false,"need":["earth","polarity"],"blank":false,"earth":"0.15","photo":true,"reason":false,"place":false}'::jsonb
        and public._rules_doc('{"earth":"0.2"}') ->> 'earth' = '0.20' then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes nothing', 'PASS';   -- proved below
do $r6$
begin
  begin
    perform public.rules_save(gen_random_uuid(), '{"photo":true}');
    update _v179_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_place_signed_out' then update _v179_result set result = 'FAIL' where n = 6; end if;
  end;
  if public.business_rules() -> 'rows' <> '[]'::jsonb then update _v179_result set result = 'FAIL' where n = 6; end if;
end
$r6$;
select 'R' || n as check, check_name, result from _v179_result order by n;

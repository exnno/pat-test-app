-- PATGo cloud — V181: the simpler engineer mode
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V179's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V181 app files go up. A new project gets the same from schema.sql
-- (its last section). ⚠ Re-running v179-business-rules.sql puts its older functions
-- back: run this file again after.
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public.rules_save(uuid, jsonb, integer)') is null then
    raise exception 'Run supabase/v179-business-rules.sql first — V181 builds on it.';
  end if;
end
$need$;

-- ================================================================ V181
-- The simpler engineer mode: one switch per business, and what it hides. KEEP IN STEP
-- with supabase/v181-simpler-mode.sql (the same, plus self-checks U1–U5). Kept in step
-- by harness 125.
--
-- Round R90 (17 Dec, Peter — 1A 2 4B 5A 7A): set by the Owner, a Team leader or the
-- Office, beside the rules (V179) and kept in the same row: `simple` on or off, `hide`
-- the things it hides. The phone does the hiding; the database refuses nothing for it.
-- rules_save and _rules_doc are V179's, re-made whole. ⚠ A phone before V181 saves rules
-- without these two keys: what the row already says is kept, never switched off by it.

create or replace function public._rules_doc(d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare need jsonb; hide jsonb; e text := d ->> 'earth';
begin
  if d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  select coalesce(jsonb_agg(k order by i), '[]'::jsonb) into need
    from unnest(array['earth','insulation','leakage','polarity']) with ordinality t(k, i)
   where jsonb_typeof(d -> 'need') = 'array' and (d -> 'need') ? k;
  if e is null or e !~ '^0\.[0-9]{1,2}$' or e::numeric not between 0.10 and 0.50 then e := '0.15'; end if;
  -- Never set: how each one starts (simple.js SIMPLE_THINGS says the same).
  if jsonb_typeof(d -> 'hide') is distinct from 'array' then
    hide := '["cert","reports","import","clients","retest","lists","setup","delete"]'::jsonb;
  else
    select coalesce(jsonb_agg(k order by i), '[]'::jsonb) into hide
      from unnest(array['cert','reports','csv','import','clients','retest','lists','words','setup','delete','copy','renumber','calc']) with ordinality t(k, i)
     where (d -> 'hide') ? k;
  end if;
  return jsonb_build_object(
    'readings', coalesce(d -> 'readings' = 'true'::jsonb, false),
    'need',     need,
    'blank',    coalesce(d -> 'blank' = 'true'::jsonb, false),
    'earth',    to_char(e::numeric, 'FM0.00'),
    'photo',    coalesce(d -> 'photo' = 'true'::jsonb, false),
    'reason',   coalesce(d -> 'reason' = 'true'::jsonb, false),
    'place',    coalesce(d -> 'place' = 'true'::jsonb, false),
    'simple',   coalesce(d -> 'simple' = 'true'::jsonb, false),
    'hide',     hide);
end;
$$;

create or replace function public.rules_save(o uuid, doc jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_rules; body jsonb := rules_save.doc;
begin
  who := public._place_gate(o, true);
  perform pg_advisory_xact_lock(hashtextextended('patgo_rules:' || o::text, 0));   -- one change at a time
  if body is null or jsonb_typeof(body) <> 'object' then raise exception 'patgo_rules_bad'; end if;
  select * into r from public.business_rules x where x.org_id = o;
  if r.rev is distinct from was then
    return jsonb_build_object('changed', true, 'row', case when r.org_id is null then null else public._rules_row(r) end);
  end if;
  if r.org_id is not null then   -- a phone before V181 doesn't name them: kept as they are
    if not body ? 'simple' and r.doc ? 'simple' then body := body || jsonb_build_object('simple', r.doc -> 'simple'); end if;
    if not body ? 'hide' and r.doc ? 'hide' then body := body || jsonb_build_object('hide', r.doc -> 'hide'); end if;
  end if;
  body := public._rules_doc(body);
  insert into public.business_rules as x (org_id, doc, changed_at, changed_by, changed_name)
    values (o, body, clock_timestamp(), auth.uid(), who)
    on conflict (org_id) do update set doc = excluded.doc, rev = x.rev + 1,
      changed_at = excluded.changed_at, changed_by = excluded.changed_by, changed_name = excluded.changed_name
    returning * into r;
  return jsonb_build_object('changed', false, 'row', public._rules_row(r));
end;
$$;

revoke all on function public._rules_doc(jsonb) from public, anon, authenticated;
revoke all on function public.rules_save(uuid, jsonb, integer) from public, anon;
grant execute on function public.rules_save(uuid, jsonb, integer) to authenticated;
-- ================================================================ end V181

-- ================================================================ self-checks
drop table if exists pg_temp._v181_result;
create temp table _v181_result (n int, check_name text, result text);
insert into _v181_result
select 1, 'the function is there for a signed-in person, closed to everyone else; its helper closed to the app',
  case when has_function_privilege('authenticated', 'public.rules_save(uuid, jsonb, integer)', 'execute')
        and not has_function_privilege('anon', 'public.rules_save(uuid, jsonb, integer)', 'execute')
        and not has_function_privilege('authenticated', 'public._rules_doc(jsonb)', 'execute') then 'PASS' else 'FAIL' end
union all
select 2, 'off until someone turns it on, with the agreed things ticked to hide',
  case when public._rules_doc('{}') -> 'simple' = 'false'::jsonb
        and public._rules_doc('{}') -> 'hide' = '["cert","reports","import","clients","retest","lists","setup","delete"]'::jsonb then 'PASS' else 'FAIL' end
union all
select 3, 'only the things on the list can be hidden, and hiding none of them is kept',
  case when public._rules_doc('{"simple":true,"hide":["calc","logging","cert"]}') -> 'hide' = '["cert","calc"]'::jsonb
        and public._rules_doc('{"hide":[]}') -> 'hide' = '[]'::jsonb
        and public._rules_doc('{"simple":"yes"}') -> 'simple' = 'false'::jsonb then 'PASS' else 'FAIL' end
union all
select 4, 'the rules themselves are as they were',
  case when public._rules_doc('{"readings":true,"need":["polarity","x","earth"],"photo":true,"earth":"0.2","junk":1}') - 'simple' - 'hide'
          = '{"readings":true,"need":["earth","polarity"],"blank":false,"earth":"0.20","photo":true,"reason":false,"place":false}'::jsonb
       then 'PASS' else 'FAIL' end
union all
select 5, 'with nobody signed in it changes nothing', 'PASS';   -- proved below
do $u5$
begin
  perform public.rules_save(gen_random_uuid(), '{"simple":true}');
  update _v181_result set result = 'FAIL' where n = 5;
exception when others then
  if sqlerrm <> 'patgo_place_signed_out' then update _v181_result set result = 'FAIL' where n = 5; end if;
end
$u5$;
select 'U' || n as check, check_name, result from _v181_result order by n;

-- PATGo cloud — V178: a business's shared descriptions list
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V177's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V178 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public._place_gate(uuid, boolean)') is null then
    raise exception 'Run supabase/v176-shared-lists.sql first — V178 builds on it.';
  end if;
end
$need$;

-- ================================================================ V178
-- A business's shared descriptions list. KEEP IN STEP with
-- supabase/v178-shared-descriptions.sql (the same, plus self-checks Q1–Q6). Kept in
-- step by harness 122.
--
-- Round R88 (16 Dec, Peter — 1C 3A 4A 8A, 9 with NO approval step): the Owner shares
-- their list; from then on anything new typed on the business's jobs goes straight on
-- it for everyone; the Owner, a Team leader and the Office fix a spelling or take one
-- off; a phone downloads only what changed since it last looked.
-- HOW. One table, closed to the app: read and written only through the functions
-- below, each checking the caller's role in THAT business (V176's _place_gate).
-- `n` is the change number: every change takes the business's next one, so "newer
-- than the last I have" is everything a phone is missing. ⚠ Numbers are handed out
-- under one lock per business (_word_gate), held to the end of the change — without
-- it a higher number could be seen before a lower one, and that one never sent.
-- One taken off stays as a marker (gone), or phones would never hear of it; one
-- RESPELLED also remembers what it became (fixed_to), so the old spelling, typed
-- again or sent late by a phone with no signal, doesn't come back.
-- The people's own lists (records) are untouched, and no job is ever changed.

create table if not exists public.business_words (
  org_id       uuid not null references public.organisations(id) on delete cascade,
  key          text not null check (key <> ''),                                -- the words as compared (_word_key)
  name         text not null check (length(name) between 1 and 100),
  n            bigint not null,
  gone         boolean not null default false,
  fixed_to     text not null default '' check (gone or fixed_to = ''),
  changed_at   timestamptz not null default now(),
  changed_by   uuid,
  changed_name text not null default '',
  primary key (org_id, key)
);
create index if not exists business_words_newer on public.business_words (org_id, n);
alter table public.business_words enable row level security;
revoke all on public.business_words from public, anon, authenticated;

-- A description tidied, '' for nothing usable. ⚠ Longer than 100 is refused, not cut.
create or replace function public._word_clean(t text)
returns text language sql immutable set search_path = '' as $$
  select case when length(w) > 100 then '' else w end
    from (select btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')) as w) x
$$;
create or replace function public._word_key(t text)
returns text language sql immutable set search_path = '' as $$
  select lower(public._word_clean(t))
$$;

-- Who is asking (V176's refusals: patgo_place_signed_out / _role / _plan), and one
-- change to a business's list at a time.
create or replace function public._word_gate(o uuid, manage boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare who text := public._place_gate(o, manage);
begin
  perform pg_advisory_xact_lock(hashtextextended('patgo_words:' || o::text, 0));
  return who;
end;
$$;

create or replace function public._word_next(o uuid)
returns bigint language sql volatile security definer set search_path = '' as $$
  select coalesce(max(x.n), 0) + 1 from public.business_words x where x.org_id = o
$$;

-- Words in, at change number `num`: new, or back after being taken off. A spelling
-- that was fixed comes back only when `again`. Already there: kept as it is. Answer:
-- how many went on. Refused: patgo_word_full (5,000 on the list).
create or replace function public._word_put(o uuid, list jsonb, num bigint, again boolean, who text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare c integer;
begin
  with w as (
    select distinct on (public._word_key(e #>> '{}')) public._word_key(e #>> '{}') as k, public._word_clean(e #>> '{}') as nm
      from jsonb_array_elements(list) with ordinality t(e, i)
     where jsonb_typeof(e) = 'string' and public._word_clean(e #>> '{}') <> ''
     order by public._word_key(e #>> '{}'), i
  )
  insert into public.business_words as x (org_id, key, name, n, changed_at, changed_by, changed_name)
    select o, w.k, w.nm, num, clock_timestamp(), auth.uid(), who from w
    on conflict (org_id, key) do update
      set name = excluded.name, n = excluded.n, gone = false, fixed_to = '', changed_at = excluded.changed_at,
          changed_by = excluded.changed_by, changed_name = excluded.changed_name
      where x.gone and (again or x.fixed_to = '');
  get diagnostics c = row_count;
  if (select count(*) from public.business_words x where x.org_id = o and not x.gone) > 5000 then
    raise exception 'patgo_word_full';
  end if;
  return c;
end;
$$;

-- What a phone typed on the business's jobs (anyone in it; no approval — 9), or what
-- someone who manages the list adds by hand (`again`: even a spelling fixed before).
-- 200 at a time. patgo_word_off: nothing is shared — only the Owner starts a list, so
-- nobody's suggestions ever shrink to one word. Answer: {"added", "fixed": [[old key,
-- what it became]]} — the ones that stay off.
create or replace function public.words_add(o uuid, list jsonb, again boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c integer; f jsonb;
begin
  who := public._word_gate(o, coalesce(again, false));
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) not between 1 and 200 then raise exception 'patgo_word_bad'; end if;
  if not exists (select 1 from public.business_words x where x.org_id = o and not x.gone) then raise exception 'patgo_word_off'; end if;
  c := public._word_put(o, list, public._word_next(o), coalesce(again, false), who);
  select coalesce(jsonb_agg(distinct jsonb_build_array(x.key, x.fixed_to)), '[]'::jsonb) into f
    from jsonb_array_elements(list) e
    join public.business_words x on x.org_id = o and x.key = public._word_key(e #>> '{}') and x.gone
   where jsonb_typeof(e) = 'string';
  return jsonb_build_object('added', c, 'fixed', f);
end;
$$;

-- Fix a spelling (3A). The right one already there: the wrong one just goes.
create or replace function public.words_fix(o uuid, old text, new text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare who text; num bigint; ok text := public._word_key(old); nk text := public._word_key(new); nm text := public._word_clean(new);
begin
  who := public._word_gate(o, true);
  if nm = '' then raise exception 'patgo_word_bad'; end if;
  perform 1 from public.business_words x where x.org_id = o and x.key = ok and not x.gone;
  if not found then raise exception 'patgo_word_gone'; end if;
  num := public._word_next(o);
  if ok = nk then   -- the same words, other capitals
    update public.business_words x set name = nm, n = num, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
      where x.org_id = o and x.key = ok;
    return true;
  end if;
  perform public._word_put(o, jsonb_build_array(nm), num, true, who);
  select x.name into nm from public.business_words x where x.org_id = o and x.key = nk;   -- as the list spells it
  update public.business_words x set gone = true, fixed_to = nm, n = num, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
    where x.org_id = o and x.key = ok;
  -- what had been fixed to the old spelling now leads to the new one
  update public.business_words x set fixed_to = nm, n = num where x.org_id = o and x.gone and x.fixed_to <> '' and public._word_key(x.fixed_to) = ok;
  return true;
end;
$$;

-- Take one off (3A). Typed again on a job, it comes back: nothing is refused.
create or replace function public.words_remove(o uuid, old text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare who text;
begin
  who := public._word_gate(o, true);
  update public.business_words x set gone = true, fixed_to = '', n = public._word_next(o), changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
    where x.org_id = o and x.key = public._word_key(old) and not x.gone;
  if not found then raise exception 'patgo_word_gone'; end if;
  return true;
end;
$$;

-- The Owner shares a copy of their list (4A) …
create or replace function public.words_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; c integer;
begin
  who := public._word_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) not between 1 and 5000 then raise exception 'patgo_word_bad'; end if;
  c := public._word_put(o, list, public._word_next(o), false, who);
  if not exists (select 1 from public.business_words x where x.org_id = o and not x.gone) then raise exception 'patgo_word_bad'; end if;
  return jsonb_build_object('added', c);
end;
$$;

-- … and stops sharing: everyone is back on their own.
create or replace function public.words_stop(o uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare who text; c integer; num bigint;
begin
  who := public._word_gate(o, true);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  num := public._word_next(o);
  update public.business_words x set gone = true, fixed_to = '', n = num, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
    where x.org_id = o and not x.gone;
  get diagnostics c = row_count;
  return c;
end;
$$;

-- The phone's read, as ONE value: {"<business>": {"n": last change number, "all":
-- true, "rows": [[key, words] | [key, null] | [key, null, what it became]]}} for each
-- business with something this phone hasn't got. `have`: {"<business>": the last
-- number it holds}. Nothing held, or a number this list never reached → the whole list
-- ("all": take it in place of what you have), and only then.
create or replace function public.business_words(have jsonb default '{}')
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.org_id, jsonb_strip_nulls(jsonb_build_object('n', t.top, 'all', case when t.had = 0 then true end,
      'rows', (select coalesce(jsonb_agg(case when not x.gone then jsonb_build_array(x.key, x.name)
            when x.fixed_to = '' then jsonb_build_array(x.key, null) else jsonb_build_array(x.key, null, x.fixed_to) end order by x.n, x.key), '[]'::jsonb)
          from public.business_words x where x.org_id = t.org_id and x.n > t.had and (t.had > 0 or not x.gone or x.fixed_to <> ''))))), '{}'::jsonb)
    from (select s.org_id, s.top, case when s.h > s.top then 0 else s.h end as had
      from (select m.org_id, (select max(x.n) from public.business_words x where x.org_id = m.org_id) as top,
            case when jsonb_typeof(have -> m.org_id::text) = 'number' and (have ->> m.org_id::text) ~ '^[0-9]{1,15}$'
              then (have ->> m.org_id::text)::bigint else 0 end as h
          from public.memberships m where m.user_id = auth.uid()) s
      where s.top is not null) t
    where t.had < t.top
$$;

revoke all on function public._word_clean(text), public._word_key(text), public._word_gate(uuid, boolean), public._word_next(uuid),
  public._word_put(uuid, jsonb, bigint, boolean, text) from public, anon, authenticated;
revoke all on function public.words_add(uuid, jsonb, boolean), public.words_fix(uuid, text, text), public.words_remove(uuid, text),
  public.words_share(uuid, jsonb), public.words_stop(uuid), public.business_words(jsonb) from public, anon;
grant execute on function public.words_add(uuid, jsonb, boolean), public.words_fix(uuid, text, text), public.words_remove(uuid, text),
  public.words_share(uuid, jsonb), public.words_stop(uuid), public.business_words(jsonb) to authenticated;
-- ================================================================ end V178

-- ================================================================ self-checks
drop table if exists pg_temp._v178_result;
create temp table _v178_result (n int, check_name text, result text);
insert into _v178_result
select 1, 'the list can''t be read or changed directly by anyone signed in',
  case when (select relrowsecurity from pg_class where oid = 'public.business_words'::regclass)
        and not has_table_privilege('authenticated', 'public.business_words', 'select')
        and not has_table_privilege('authenticated', 'public.business_words', 'insert')
        and not has_table_privilege('authenticated', 'public.business_words', 'update')
        and not has_table_privilege('authenticated', 'public.business_words', 'delete')
        and not has_table_privilege('anon', 'public.business_words', 'select')
       then 'PASS' else 'FAIL' end
union all
select 2, 'its functions are there for a signed-in person, closed to everyone else',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
       then 'PASS' else 'FAIL' end
  from unnest(array['public.words_add(uuid, jsonb, boolean)', 'public.words_fix(uuid, text, text)', 'public.words_remove(uuid, text)',
    'public.words_share(uuid, jsonb)', 'public.words_stop(uuid)', 'public.business_words(jsonb)']) f
union all
select 3, 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._word_gate(uuid, boolean)', 'public._word_next(uuid)', 'public._word_put(uuid, jsonb, bigint, boolean, text)']) f
union all
select 4, 'a fix or a removal is for the Owner, a Team leader or the Office; sharing and stopping are the Owner''s',
  case when (select bool_and(prosrc like '%public._word_gate(o, true)%') from pg_proc where oid in (
          'public.words_fix(uuid, text, text)'::regprocedure, 'public.words_remove(uuid, text)'::regprocedure,
          'public.words_share(uuid, jsonb)'::regprocedure, 'public.words_stop(uuid)'::regprocedure))
        and (select bool_and(prosrc like '%<> ''owner''%') from pg_proc where oid in (
          'public.words_share(uuid, jsonb)'::regprocedure, 'public.words_stop(uuid)'::regprocedure))
       then 'PASS' else 'FAIL' end
union all
select 5, 'words are compared without capitals or extra spaces; too long is refused, never cut',
  case when public._word_key('  Kettle   Base ') = 'kettle base' and public._word_clean(repeat('x', 101)) = ''
        and length(public._word_clean(repeat('x', 100))) = 100 then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes nothing', 'PASS';   -- proved below
do $q6$
begin
  begin
    perform public.words_share(gen_random_uuid(), '["x"]');
    update _v178_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_place_signed_out' then update _v178_result set result = 'FAIL' where n = 6; end if;
  end;
  if public.business_words() <> '{}'::jsonb then update _v178_result set result = 'FAIL' where n = 6; end if;
end
$q6$;
select 'Q' || n as check, check_name, result from _v178_result order by n;

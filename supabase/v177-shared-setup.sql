-- PATGo cloud — V177: a business's shared presets, fail reasons and multi-picks
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, after V176's SQL: Dashboard → SQL Editor → New
-- query → paste this whole file → Run. Safe to run again, and safe to run before
-- or after the V177 app files go up. A new project gets the same from schema.sql
-- (its last section).
--
-- The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regprocedure('public._place_gate(uuid, boolean)') is null then
    raise exception 'Run supabase/v176-shared-lists.sql first — V177 builds on it.';
  end if;
end
$need$;

-- ================================================================ V177
-- A business's shared setup: Quick Pick presets, fail reasons, multi-picks. KEEP IN
-- STEP with supabase/v177-shared-setup.sql (the same, plus self-checks P1–P6). Kept
-- in step by harness 121.
--
-- Round R88 (16 Dec, Peter — 0A 1C 2A 3A 4A 5A 6B 7B 8A): the Owner, a Team leader
-- and the Office change them (3A); the Owner shares copies of their own (4A); one
-- preset is the business's usual (5A).
-- HOW. One table, closed to the app: read and written only through the functions
-- below, each checking the caller's role in THAT business (V176's _place_gate). The
-- people's own (records) are untouched. Each kind is "on" once it has a row. `rev`
-- counts the changes to a row: a save names the one it was looking at, and one made
-- over somebody else's newer change writes nothing and gets theirs back.

create table if not exists public.business_kit (
  id          uuid primary key default gen_random_uuid(),
  seq         bigint generated always as identity,                            -- the order they were added
  org_id      uuid not null references public.organisations(id) on delete cascade,
  kind        text not null check (kind in ('preset','fails','multi')),
  name        text not null default '' check (length(name) <= 60),
  key         text not null default '',                                       -- the name as compared (_place_key)
  doc         jsonb not null,
  usual       boolean not null default false check (kind = 'preset' or not usual),
  rev         integer not null default 1,
  changed_at  timestamptz not null default now(),
  changed_by  uuid,
  changed_name text not null default ''
);
create index if not exists business_kit_org on public.business_kit (org_id);
-- One preset of a name, one list of fail reasons, one usual preset — per business.
create unique index if not exists business_kit_preset on public.business_kit (org_id, key) where kind = 'preset';
create unique index if not exists business_kit_fails on public.business_kit (org_id) where kind = 'fails';
create unique index if not exists business_kit_usual on public.business_kit (org_id) where usual;
alter table public.business_kit enable row level security;
revoke all on public.business_kit from public, anon, authenticated;

-- A list of words, tidied: trimmed, blanks out, `most` at the top end; `once`: the
-- same word in other capitals only once (a multi-pick may repeat — Lead, PC, Lead).
create or replace function public._kit_words(v jsonb, most integer, once boolean)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare e jsonb; w text; seen text[] := '{}'; out jsonb := '[]'::jsonb;
begin
  if v is null or jsonb_typeof(v) <> 'array' then return out; end if;
  for e in select * from jsonb_array_elements(v) loop
    exit when jsonb_array_length(out) >= most;
    continue when jsonb_typeof(e) <> 'string';
    w := btrim(left(public._place_clean(e #>> '{}'), 100));
    continue when w = '' or (once and lower(w) = any(seen));
    seen := seen || lower(w);
    out := out || to_jsonb(w);
  end loop;
  return out;
end;
$$;

-- What a row may hold, and nothing else. Null: nothing usable in it.
create or replace function public._kit_doc(k text, d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare l jsonb; t jsonb := '{}'::jsonb; r text; q text;
begin
  if k is null or k not in ('preset','fails','multi') or d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  if k = 'fails' then
    l := public._kit_words(d -> 'reasons', 6, true);
    if jsonb_array_length(l) = 0 then return null; end if;
    for r in select * from jsonb_array_elements_text(l) loop
      q := d -> 'tags' ->> r;
      if q in ('earth','insulation','leakage') then t := t || jsonb_build_object(r, q); end if;   -- absent = visual
    end loop;
    return jsonb_build_object('reasons', l, 'tags', t);
  end if;
  l := public._kit_words(d -> 'items', case when k = 'preset' then 9 else 40 end, k = 'preset');
  if jsonb_array_length(l) = 0 then return null; end if;
  if k = 'multi' and (d ->> 'qp') in ('1','2','3') then
    return jsonb_build_object('items', l, 'qp', (d ->> 'qp')::integer);
  end if;
  return jsonb_build_object('items', l);
end;
$$;

-- One row as the phone reads it: o business, id, k p|f|m, n name, d what it holds,
-- u usual, r its count of changes, b / a who last changed it and when.
create or replace function public._kit_row(r public.business_kit)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('o', r.org_id, 'id', r.id, 'k', left(r.kind, 1), 'n', nullif(r.name, ''),
    'd', r.doc, 'u', case when r.usual then true end, 'r', r.rev, 'b', nullif(r.changed_name, ''), 'a', r.changed_at))
$$;

-- A new row. Refused: patgo_kit_bad (nothing in it), _same (that preset name is
-- taken), _full (30 presets, 6 multi-picks).
create or replace function public._kit_put(o uuid, k text, n text, d jsonb, who text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare nm text := btrim(left(public._place_clean(n), 60)); body jsonb := public._kit_doc(k, d); c integer; rid uuid;
begin
  if k not in ('preset','fails','multi') or body is null or (k = 'preset' and nm = '') then raise exception 'patgo_kit_bad'; end if;
  if k = 'fails' then nm := ''; end if;
  select count(*) into c from public.business_kit x where x.org_id = o and x.kind = k;
  if c >= (case k when 'preset' then 30 when 'multi' then 6 else 1 end) then raise exception 'patgo_kit_full'; end if;
  begin
    insert into public.business_kit (org_id, kind, name, key, doc, usual, changed_by, changed_name)
      values (o, k, nm, public._place_key(nm), body,
        k = 'preset' and not exists (select 1 from public.business_kit x where x.org_id = o and x.usual), auth.uid(), who)
      returning id into rid;
  exception when unique_violation then raise exception 'patgo_kit_same';
  end;
  return rid;
end;
$$;

-- One change to a business's setup at a time.
create or replace function public._kit_gate(o uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare who text := public._place_gate(o, true);
begin
  perform pg_advisory_xact_lock(hashtextextended('patgo_kit:' || o::text, 0));
  return who;
end;
$$;

-- A Quick Pick tile holds one multi-pick: the latest to ask for it has it.
create or replace function public._kit_tile(o uuid, entry uuid, who text)
returns void language sql volatile security definer set search_path = '' as $$
  update public.business_kit x
     set doc = x.doc - 'qp', rev = x.rev + 1, changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
   where x.org_id = o and x.kind = 'multi' and x.id <> entry
     and x.doc -> 'qp' = (select y.doc -> 'qp' from public.business_kit y where y.id = entry)
$$;

-- Add (entry null) or change one. `was`: the rev the writer was looking at. Answer:
-- {"id", "changed": false}, or {"changed": true, "row": theirs} with nothing written.
create or replace function public.kit_save(o uuid, entry uuid, kind text, name text, doc jsonb, was integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; r public.business_kit; nm text; body jsonb; rid uuid;
begin
  who := public._kit_gate(o);
  if entry is null then
    if kit_save.kind = 'fails' then
      select * into r from public.business_kit x where x.org_id = o and x.kind = 'fails';
      if found then return jsonb_build_object('changed', true, 'row', public._kit_row(r)); end if;
    end if;
    rid := public._kit_put(o, kit_save.kind, kit_save.name, kit_save.doc, who);
    if kit_save.kind = 'multi' then perform public._kit_tile(o, rid, who); end if;
    return jsonb_build_object('changed', false, 'id', rid);
  end if;
  select * into r from public.business_kit x where x.id = entry and x.org_id = o for update;
  if not found then raise exception 'patgo_kit_gone'; end if;
  if r.rev is distinct from was then return jsonb_build_object('changed', true, 'row', public._kit_row(r)); end if;
  nm := case when r.kind = 'fails' then '' else btrim(left(public._place_clean(kit_save.name), 60)) end;
  body := public._kit_doc(r.kind, kit_save.doc);
  if body is null or (r.kind = 'preset' and nm = '') then raise exception 'patgo_kit_bad'; end if;
  begin
    update public.business_kit x set name = nm, key = public._place_key(nm), doc = body, rev = x.rev + 1,
        changed_at = clock_timestamp(), changed_by = auth.uid(), changed_name = who
      where x.id = entry;
  exception when unique_violation then raise exception 'patgo_kit_same';
  end;
  if r.kind = 'multi' then perform public._kit_tile(o, entry, who); end if;
  return jsonb_build_object('changed', false, 'id', entry);
end;
$$;

-- 5A: the preset a job opens on.
create or replace function public.kit_usual(o uuid, entry uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._kit_gate(o);
  if not exists (select 1 from public.business_kit x where x.id = entry and x.org_id = o and x.kind = 'preset') then
    raise exception 'patgo_kit_gone';
  end if;
  update public.business_kit x set usual = false where x.org_id = o and x.usual and x.id <> entry;
  update public.business_kit x set usual = true where x.id = entry and not x.usual;
  return true;
end;
$$;

-- Take one off. The usual preset gone: the oldest left is the usual.
create or replace function public.kit_remove(o uuid, entry uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare r public.business_kit;
begin
  perform public._kit_gate(o);
  delete from public.business_kit x where x.id = entry and x.org_id = o returning * into r;
  if not found then raise exception 'patgo_kit_gone'; end if;
  if r.usual then
    update public.business_kit x set usual = true
     where x.id = (select y.id from public.business_kit y where y.org_id = o and y.kind = 'preset' order by y.seq limit 1);
  end if;
  return true;
end;
$$;

-- 4A: the Owner shares copies of their own — [{"kind", "name", "doc"}]. One already
-- there (a preset of that name, the fail reasons, the same multi-pick) is kept as it is.
create or replace function public.kit_share(o uuid, list jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare who text; e jsonb; k text; d jsonb; n integer := 0;
begin
  who := public._kit_gate(o);
  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;
  if list is null or jsonb_typeof(list) <> 'array' or jsonb_array_length(list) = 0 then raise exception 'patgo_kit_bad'; end if;
  for e in select * from jsonb_array_elements(list) loop
    k := e ->> 'kind';
    d := public._kit_doc(k, e -> 'doc');
    continue when d is null or (k = 'preset' and public._place_clean(e ->> 'name') = '');
    continue when exists (select 1 from public.business_kit x where x.org_id = o and x.kind = k and (k = 'fails'
      or (k = 'preset' and x.key = public._place_key(left(public._place_clean(e ->> 'name'), 60)))
      or (k = 'multi' and x.doc -> 'items' = d -> 'items')));
    if k = 'multi' and exists (select 1 from public.business_kit x where x.org_id = o and x.kind = 'multi' and x.doc -> 'qp' = d -> 'qp') then
      d := d - 'qp';   -- that tile is taken: shared, not on Quick Pick
    end if;
    perform public._kit_put(o, k, e ->> 'name', d, who);
    n := n + 1;
  end loop;
  return jsonb_build_object('added', n);
end;
$$;

-- The phone's read: the setup of every business I'm in, as ONE value. `have` is the
-- stamp of what the phone holds: the same → {"same": true} and nothing is sent again.
create or replace function public.business_kit(have text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rows jsonb; s text;
begin
  select coalesce(jsonb_agg(public._kit_row(x) order by x.org_id, x.seq), '[]'::jsonb) into rows
    from public.business_kit x join public.memberships m on m.org_id = x.org_id and m.user_id = auth.uid();
  s := md5(rows::text);
  if s = have then return jsonb_build_object('same', true); end if;
  return jsonb_build_object('stamp', s, 'rows', rows);
end;
$$;

revoke all on function public._kit_words(jsonb, integer, boolean), public._kit_doc(text, jsonb), public._kit_row(public.business_kit),
  public._kit_put(uuid, text, text, jsonb, text), public._kit_gate(uuid), public._kit_tile(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.kit_save(uuid, uuid, text, text, jsonb, integer), public.kit_usual(uuid, uuid),
  public.kit_remove(uuid, uuid), public.kit_share(uuid, jsonb), public.business_kit(text) from public, anon;
grant execute on function public.kit_save(uuid, uuid, text, text, jsonb, integer), public.kit_usual(uuid, uuid),
  public.kit_remove(uuid, uuid), public.kit_share(uuid, jsonb), public.business_kit(text) to authenticated;
-- ================================================================ end V177

-- ================================================================ self-checks
drop table if exists pg_temp._v177_result;
create temp table _v177_result (n int, check_name text, result text);
insert into _v177_result
select 1, 'the setup can''t be read or changed directly by anyone signed in',
  case when (select relrowsecurity from pg_class where oid = 'public.business_kit'::regclass)
        and not has_table_privilege('authenticated', 'public.business_kit', 'select')
        and not has_table_privilege('authenticated', 'public.business_kit', 'insert')
        and not has_table_privilege('authenticated', 'public.business_kit', 'update')
        and not has_table_privilege('authenticated', 'public.business_kit', 'delete')
        and not has_table_privilege('anon', 'public.business_kit', 'select')
       then 'PASS' else 'FAIL' end
union all
select 2, 'its functions are there for a signed-in person, closed to everyone else',
  case when bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
       then 'PASS' else 'FAIL' end
  from unnest(array['public.kit_save(uuid, uuid, text, text, jsonb, integer)', 'public.kit_usual(uuid, uuid)',
    'public.kit_remove(uuid, uuid)', 'public.kit_share(uuid, jsonb)', 'public.business_kit(text)']) f
union all
select 3, 'the helpers behind them are closed to the app',
  case when bool_or(has_function_privilege('authenticated', f, 'execute')) then 'FAIL' else 'PASS' end
  from unnest(array['public._kit_gate(uuid)', 'public._kit_put(uuid, text, text, jsonb, text)', 'public._kit_tile(uuid, uuid, text)']) f
union all
select 4, 'every change is for the Owner, a Team leader or the Office; sharing is the Owner''s',
  case when (select prosrc from pg_proc where oid = 'public._kit_gate(uuid)'::regprocedure) like '%_place_gate(o, true)%'
        and (select bool_and(prosrc like '%public._kit_gate(o)%') from pg_proc where oid in (
          'public.kit_save(uuid, uuid, text, text, jsonb, integer)'::regprocedure, 'public.kit_usual(uuid, uuid)'::regprocedure,
          'public.kit_remove(uuid, uuid)'::regprocedure, 'public.kit_share(uuid, jsonb)'::regprocedure))
        and (select prosrc from pg_proc where oid = 'public.kit_share(uuid, jsonb)'::regprocedure) like '%<> ''owner''%'
       then 'PASS' else 'FAIL' end
union all
select 5, 'a preset keeps nine items, each once; a multi-pick may repeat one',
  case when public._kit_doc('preset', '{"items":["Kettle"," kettle ","","A","B","C","D","E","F","G","H","I"]}') = '{"items":["Kettle","A","B","C","D","E","F","G","H"]}'::jsonb
        and public._kit_doc('multi', '{"items":["Lead","PC","Lead"],"qp":2}') = '{"items":["Lead","PC","Lead"],"qp":2}'::jsonb then 'PASS' else 'FAIL' end
union all
select 6, 'with nobody signed in it changes nothing', 'PASS';   -- proved below
do $p6$
begin
  begin
    perform public.kit_save(gen_random_uuid(), null, 'preset', 'x', '{"items":["y"]}');
    update _v177_result set result = 'FAIL' where n = 6;
  exception when others then
    if sqlerrm <> 'patgo_place_signed_out' then update _v177_result set result = 'FAIL' where n = 6; end if;
  end;
  if public.business_kit() -> 'rows' <> '[]'::jsonb then update _v177_result set result = 'FAIL' where n = 6; end if;
end
$p6$;
select 'P' || n as check, check_name, result from _v177_result order by n;

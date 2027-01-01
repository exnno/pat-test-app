-- PATGo cloud — V227: when PATGo goes wrong, PATGo is told
-- (c) 2026 Peter Birchley. All rights reserved.
--
-- Run ONCE on the test project, before the V227 app files go up: Dashboard → SQL Editor →
-- New query → paste this whole file → Run. If the editor asks about RLS, choose "Run without
-- RLS". Safe to run again. A new project gets the same from schema.sql (its last section).
--
-- No job is touched. The result is a short table of checks. Every row must say PASS.

do $need$
begin
  if to_regclass('public.bin_settings') is null then
    raise exception 'Run supabase/v172-recently-deleted.sql first';
  end if;
end $need$;

-- ================================================================ V227
-- When PATGo goes wrong, PATGo is told. KEEP IN STEP with supabase/v227-fault-report.sql
-- (the same, plus self-checks P1–P7). Kept in step by harness 179.
--
-- Agreed 26 Dec (Peter): anonymous. A device that is signed in sends what broke, the version, the
-- page, the DAY and what kind of device it is (faults.js). ⚠ Signing in is asked for only so that
-- nobody outside can fill this up: who it was is never written down, here or in a message. Never add
-- a column, a line in a log or a notice that says.
--   faults       one row for each different fault, with how many times it has been reported
--   fault_seen   each report, 90 days
--   fault_mail   where the email goes, and when the last one went
-- To read them (Claude, or the SQL Editor):  select * from public.faults order by last_on desc, n desc;
--   and one's devices:  select on_day, v, page, took, d from public.fault_seen where sig = '…';
create table if not exists public.faults (
  sig text primary key,
  kind text not null, words text not null, place text not null default '',
  first_on date not null, last_on date not null,
  first_v text not null default '', last_v text not null default '',
  n integer not null default 1,
  told boolean not null default false
);
create table if not exists public.fault_seen (
  id uuid primary key default gen_random_uuid(),   -- not a running number: that would say what came after what
  sig text not null references public.faults (sig) on delete cascade,
  on_day date not null, v text not null default '', page text not null default '', took numeric, d jsonb not null default '{}'::jsonb
);
create index if not exists fault_seen_sig on public.fault_seen (sig);
create index if not exists fault_seen_day on public.fault_seen (on_day);
create table if not exists public.fault_mail (
  id integer primary key default 1 check (id = 1),
  mail_to text not null default 'hello@patgo.co.uk', mailed_at timestamptz, result text
);
insert into public.fault_mail (id) values (1) on conflict (id) do nothing;
alter table public.faults enable row level security;
alter table public.fault_seen enable row level security;
alter table public.fault_mail enable row level security;
revoke all on public.faults, public.fault_seen, public.fault_mail from public, anon, authenticated;

-- One report. Anything it doesn't know is dropped, and everything is cut to size: it is written by a
-- device, so it is never trusted. 500 a day are kept; past that they are only counted.
create or replace function public.fault_report(r jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare k text; m text; w text; ver text; day date; s text; dev jsonb;
begin
  if auth.uid() is null then raise exception 'patgo_fault_signed_out'; end if;
  k := coalesce(r ->> 'k', '');
  m := btrim(left(regexp_replace(coalesce(r ->> 'm', ''), '[^[:space:]@]+@[^[:space:]@]+', '…', 'g'), 200));
  if k not in ('tap', 'start', 'error', 'promise', 'save', 'read', 'report', 'export') or m = '' then return false; end if;
  w := case when r ->> 'w' ~ '^[A-Za-z0-9._-]{1,40}(:[0-9]{1,6})?$' then r ->> 'w' else '' end;
  ver := case when r ->> 'v' ~ '^V[0-9]{1,4}(\.[0-9]{1,2})?$' then r ->> 'v' else '' end;
  begin day := (r ->> 'day')::date; exception when others then day := null; end;
  if day is null or day > current_date + 1 or day < current_date - 31 then day := current_date; end if;
  select coalesce(jsonb_object_agg(e.key, left(e.value, 60)), '{}'::jsonb) into dev
    from jsonb_each_text(case when jsonb_typeof(r -> 'd') = 'object' then r -> 'd' else '{}'::jsonb end) e
   where e.key in ('dev', 'model', 'os', 'scr', 'mode', 'text', 'sig', 'mb') and coalesce(e.value, '') <> '';
  s := md5(k || '|' || m || '|' || split_part(w, ':', 1));
  if not exists (select 1 from public.faults f where f.sig = s)
     and (select count(*) from public.faults f where f.first_on >= current_date - 1) >= 100 then return false; end if;
  insert into public.faults as f (sig, kind, words, place, first_on, last_on, first_v, last_v)
       values (s, k, m, w, day, day, ver, ver)
  on conflict (sig) do update set n = f.n + 1, last_on = greatest(f.last_on, excluded.last_on), first_on = least(f.first_on, excluded.first_on),
       last_v = excluded.last_v, place = excluded.place;
  if (select count(*) from public.fault_seen x where x.on_day >= current_date - 1) < 500 then
    insert into public.fault_seen (sig, on_day, v, page, took, d)
         values (s, day, ver, case when r ->> 'p' ~ '^[A-Za-z]{1,40}$' then r ->> 'p' else '' end,
                 case when r ->> 'tk' ~ '^[0-9]{1,5}(\.[0-9]{1,3})?$' then (r ->> 'tk')::numeric end, dev);
  end if;
  return true;
end;
$$;
revoke all on function public.fault_report(jsonb) from public, anon;
grant execute on function public.fault_report(jsonb) to authenticated;

-- Hourly: lets go of what is 90 days old, and asks for the email if there is a fault nobody has been
-- told about. The function sits beside bin-files, whose address is the one already set (V172).
create or replace function public.faults_tick()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare url text;
begin
  delete from public.fault_seen x where x.on_day < current_date - 90;
  delete from public.faults f where f.last_on < current_date - 90;
  if not exists (select 1 from public.faults f where not f.told) then return 'nothing new'; end if;
  select regexp_replace(s.files_url, 'bin-files$', 'fault-mail') into url from public.bin_settings s where s.id = 1;
  if coalesce(url, '') !~ '^https://[^/]+/functions/v1/fault-mail$' then return 'no address'; end if;
  perform net.http_post(url := url, body := '{"from":"database"}'::jsonb,
                        headers := '{"content-type":"application/json"}'::jsonb);
  return 'asked';
end;
$$;
select cron.schedule('patgo-faults', '37 * * * *', 'select public.faults_tick()');

-- The Edge Function's two calls. The first takes the hour as it answers, so however often it is asked,
-- and by whoever, one email an hour goes at most.
create or replace function public.fault_mail_due()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare t text; out_ jsonb;
begin
  if not exists (select 1 from public.faults f where not f.told) then return null; end if;
  update public.fault_mail x set mailed_at = now() where x.id = 1 and (x.mailed_at is null or x.mailed_at < now() - interval '50 minutes') returning x.mail_to into t;
  if t is null then return null; end if;
  select jsonb_agg(jsonb_build_object('sig', q.sig, 'kind', q.kind, 'words', q.words, 'place', q.place, 'v', q.last_v, 'n', q.n, 'day', q.last_on, 'devices', q.dv, 'pages', q.pg) order by q.n desc, q.sig) into out_
    from (select f.*,
            (select coalesce(jsonb_agg(distinct coalesce(x.d ->> 'model', x.d ->> 'dev')) filter (where coalesce(x.d ->> 'model', x.d ->> 'dev') is not null), '[]'::jsonb) from public.fault_seen x where x.sig = f.sig) as dv,
            (select coalesce(jsonb_agg(distinct x.page) filter (where x.page <> ''), '[]'::jsonb) from public.fault_seen x where x.sig = f.sig) as pg
            from public.faults f where not f.told order by f.n desc, f.sig limit 20) q;
  return jsonb_build_object('to', t, 'faults', out_);
end;
$$;
create or replace function public.fault_mail_done(sigs text[], ok boolean, why text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if ok then update public.faults f set told = true where f.sig = any(sigs); end if;
  update public.fault_mail x set result = left(coalesce(why, ''), 200) where x.id = 1;
end;
$$;
revoke all on function public.faults_tick(), public.fault_mail_due(), public.fault_mail_done(text[], boolean, text) from public, anon, authenticated;
grant execute on function public.fault_mail_due(), public.fault_mail_done(text[], boolean, text) to service_role;
-- ================================================================ end V227

select 'P1' as check, 'a signed-in device can report' as check_name,
  case when has_function_privilege('authenticated', 'public.fault_report(jsonb)', 'execute') then 'PASS' else 'FAIL' end as result
union all
select 'P2', 'nobody signed out can',
  case when has_function_privilege('anon', 'public.fault_report(jsonb)', 'execute') then 'FAIL' else 'PASS' end
union all
select 'P3', 'nobody using PATGo can read or change them',
  case when exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['faults', 'fault_seen', 'fault_mail']) t, unnest(array['select', 'insert', 'update', 'delete']) p
                     where has_table_privilege(r, 'public.' || t, p)) then 'FAIL' else 'PASS' end
union all
select 'P4', 'nothing in them says who, or what time',
  case when exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name in ('faults', 'fault_seen')
                      and c.column_name not in ('sig', 'kind', 'words', 'place', 'first_on', 'last_on', 'first_v', 'last_v', 'n', 'told', 'id', 'on_day', 'v', 'page', 'took', 'd')) then 'FAIL' else 'PASS' end
union all
select 'P5', 'the email''s calls are its own',
  case when has_function_privilege('authenticated', 'public.fault_mail_due()', 'execute') or has_function_privilege('authenticated', 'public.fault_mail_done(text[], boolean, text)', 'execute')
         or has_function_privilege('authenticated', 'public.faults_tick()', 'execute') or not has_function_privilege('service_role', 'public.fault_mail_due()', 'execute') then 'FAIL' else 'PASS' end
union all
select 'P6', 'it is looked at every hour',
  case when exists (select 1 from cron.job j where j.jobname = 'patgo-faults') then 'PASS' else 'FAIL' end
union all
select 'P7', 'the email function''s address is known',
  case when (select regexp_replace(s.files_url, 'bin-files$', 'fault-mail') from public.bin_settings s where s.id = 1) ~ '^https://[^/]+/functions/v1/fault-mail$' then 'PASS' else 'FAIL' end
order by 1;

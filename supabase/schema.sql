-- Zero-day-AI database.
-- Only the app's server uses it, with the secret key. Browsers have no access:
-- row level security is on, and there are no policies on purpose.

create table public.zd_sessions (
  id uuid primary key,
  version integer not null,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index zd_sessions_updated_at_idx on public.zd_sessions (updated_at);

-- Rows can be added but never changed or deleted, not even by the app.
create table public.zd_audit_log (
  session_id uuid not null,
  seq integer not null,
  at timestamptz not null,
  stage text not null,
  summary text not null,
  outcome text,
  detail text,
  target_id text,
  saved_at timestamptz not null default now(),
  primary key (session_id, seq)
);

create table public.zd_ai_usage (
  bucket text primary key,
  calls integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.zd_ai_example (
  id boolean primary key default true check (id),
  example jsonb not null
);

alter table public.zd_sessions enable row level security;
alter table public.zd_audit_log enable row level security;
alter table public.zd_ai_usage enable row level security;
alter table public.zd_ai_example enable row level security;
revoke all on public.zd_sessions, public.zd_audit_log, public.zd_ai_usage, public.zd_ai_example
  from anon, authenticated;

create function public.zd_refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'The audit log can only be added to';
end $$;

create trigger zd_audit_log_append_only
  before update or delete on public.zd_audit_log
  for each row execute function public.zd_refuse_change();
create trigger zd_audit_log_no_truncate
  before truncate on public.zd_audit_log
  for each statement execute function public.zd_refuse_change();

create function public.zd_load_session(p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('state', s.state, 'version', s.version)
  from public.zd_sessions s where s.id = p_id
$$;

-- Saves the session and its new audit rows together, or neither.
create function public.zd_save_session(
  p_id uuid, p_expected_version integer, p_state jsonb, p_audit jsonb
) returns boolean
language plpgsql set search_path = '' as $$
declare
  n integer;
begin
  if p_expected_version = 0 then
    insert into public.zd_sessions (id, version, state) values (p_id, 1, p_state)
    on conflict (id) do nothing;
    get diagnostics n = row_count;
    -- A new visitor is a good moment to clear out sessions nobody has used for a week.
    delete from public.zd_sessions where updated_at < now() - interval '7 days';
  else
    update public.zd_sessions
    set state = p_state, version = version + 1, updated_at = now()
    where id = p_id and version = p_expected_version;
    get diagnostics n = row_count;
  end if;
  if n = 0 then return false; end if;

  insert into public.zd_audit_log (session_id, seq, at, stage, summary, outcome, detail, target_id)
  select p_id, (a->>'seq')::integer, (a->>'timestamp')::timestamptz, a->>'stage',
         a->>'summary', a->>'outcome', a->>'detail', a->>'targetId'
  from jsonb_array_elements(p_audit) a
  on conflict (session_id, seq) do nothing;
  return true;
end $$;

-- Counts one AI call, unless a limit is already reached. The lock keeps the count exact.
create function public.zd_take_ai_call(
  p_visitor text, p_address text,
  p_visitor_limit integer, p_address_limit integer, p_day_limit integer
) returns text
language plpgsql set search_path = '' as $$
declare
  hour text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24');
  v text := 'v:' || p_visitor || ':' || hour;
  a text := 'a:' || p_address || ':' || hour;
  d text := 'd:' || left(hour, 10);
begin
  perform pg_advisory_xact_lock(hashtext('zd_take_ai_call'));
  if coalesce((select calls from public.zd_ai_usage where bucket = v), 0) >= p_visitor_limit then
    return 'visitor_limit';
  end if;
  if coalesce((select calls from public.zd_ai_usage where bucket = a), 0) >= p_address_limit then
    return 'address_limit';
  end if;
  if coalesce((select calls from public.zd_ai_usage where bucket = d), 0) >= p_day_limit then
    return 'day_limit';
  end if;
  insert into public.zd_ai_usage as u (bucket, calls) values (v, 1), (a, 1), (d, 1)
  on conflict (bucket) do update set calls = u.calls + 1;
  delete from public.zd_ai_usage where created_at < now() - interval '3 days';
  return 'ok';
end $$;

create function public.zd_save_ai_example(p_example jsonb) returns boolean
language sql set search_path = '' as $$
  insert into public.zd_ai_example (id, example) values (true, p_example)
  on conflict (id) do update set example = excluded.example
  returning true
$$;

create function public.zd_load_ai_example() returns jsonb
language sql stable set search_path = '' as $$
  select example from public.zd_ai_example
$$;

revoke execute on function
  public.zd_refuse_change(),
  public.zd_load_session(uuid),
  public.zd_save_session(uuid, integer, jsonb, jsonb),
  public.zd_take_ai_call(text, text, integer, integer, integer),
  public.zd_save_ai_example(jsonb),
  public.zd_load_ai_example()
from public, anon, authenticated;
grant execute on function
  public.zd_load_session(uuid),
  public.zd_save_session(uuid, integer, jsonb, jsonb),
  public.zd_take_ai_call(text, text, integer, integer, integer),
  public.zd_save_ai_example(jsonb),
  public.zd_load_ai_example()
to service_role;
grant select, insert, update, delete on public.zd_sessions, public.zd_ai_usage, public.zd_ai_example to service_role;
revoke all on public.zd_audit_log from service_role;
grant select, insert on public.zd_audit_log to service_role;

-- Zero-day-AI Supabase PostgreSQL Schema
-- Optional: the app runs zero-config with an in-memory store when Supabase env vars are absent.

create table if not exists tenants (
  id text primary key,
  name text not null,
  kill_switch boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists shop_events (
  id text primary key,
  tenant_id text not null references tenants(id),
  timestamp timestamptz not null default now(),
  source text not null,
  event_type text not null,
  user_id text,
  device_id text,
  is_known_device boolean,
  ip text,
  country text,
  user_agent text,
  record_count integer,
  export_kind text,
  amount_aed numeric,
  api_key text,
  calls_per_minute integer,
  is_vpn boolean,
  raw_text text
);

create table if not exists evidence (
  id text primary key,
  tenant_id text not null references tenants(id),
  source text not null,
  target_id text not null,
  summary text not null,
  timestamp timestamptz not null,
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  is_strong_source boolean not null default false,
  is_decoy_hit boolean not null default false
);

create table if not exists alerts (
  id text primary key,
  tenant_id text not null references tenants(id),
  title text not null,
  description text not null,
  severity text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  target_id text not null,
  evidence_ids text[] not null default '{}',
  source text not null,
  rule_id text,
  created_at timestamptz not null default now()
);

create table if not exists policy_decisions (
  id text primary key,
  tenant_id text not null references tenants(id),
  action_id text not null,
  action_type text not null,
  target_id text not null,
  outcome text not null check (outcome in ('allow_auto', 'require_approval', 'refuse')),
  reason_code text not null,
  reason text not null,
  timeout_minutes integer,
  on_timeout_state text,
  evaluated_at timestamptz not null default now()
);

create table if not exists active_holds (
  id text primary key,
  tenant_id text not null references tenants(id),
  target_id text not null,
  target_type text not null,
  kind text not null,
  reason text not null,
  action_id text not null,
  on_timeout_state text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists approvals (
  id text primary key,
  action_id text not null,
  approver_id text not null,
  approver_role text not null,
  target_id text not null,
  decision text not null default 'pending',
  used boolean not null default false,
  created_at timestamptz not null default now()
);

-- Immutable append-only audit log
create table if not exists audit_log (
  id text primary key,
  tenant_id text not null references tenants(id),
  timestamp timestamptz not null default now(),
  stage text not null,
  summary text not null,
  outcome text,
  detail text,
  target_id text
);

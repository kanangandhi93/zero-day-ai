import type { SavedAiExample } from "../types";
import type { AuditRow, WorldState } from "../world";

/**
 * Storage. Uses Supabase when both variables are set, otherwise this server's memory.
 * Talks to Supabase over its REST API, so no extra package is needed.
 */
export interface Loaded {
  state: WorldState;
  version: number;
}

const url = () => process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = () => process.env.SUPABASE_SECRET_KEY;
export const databaseConfigured = () => Boolean(url() && key());

async function rpc<T>(name: string, args: object): Promise<T> {
  const k = key()!;
  const res = await fetch(`${url()}/rest/v1/rpc/${name}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      apikey: k,
      // Older service_role keys are JWTs and must also be sent as a bearer token.
      ...(k.startsWith("eyJ") ? { Authorization: `Bearer ${k}` } : {}),
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Database call ${name} failed (HTTP ${res.status})`);
  return (await res.json()) as T;
}

// ---- memory, for local use without a database ----
interface Memory {
  sessions: Map<string, { json: string; version: number }>;
  usage: Map<string, number>;
  example: SavedAiExample | null;
}
const holder = globalThis as unknown as { __zeroDayMemory?: Memory };
const memory = (): Memory =>
  (holder.__zeroDayMemory ??= { sessions: new Map(), usage: new Map(), example: null });

export async function loadSession(id: string): Promise<Loaded | null> {
  if (databaseConfigured()) {
    return rpc<Loaded | null>("zd_load_session", { p_id: id });
  }
  const row = memory().sessions.get(id);
  return row ? { state: JSON.parse(row.json), version: row.version } : null;
}

/** Saves only if nobody else changed this session since it was loaded. */
export async function saveSession(
  id: string,
  expectedVersion: number,
  state: WorldState,
  newAudit: AuditRow[]
): Promise<boolean> {
  if (databaseConfigured()) {
    return rpc<boolean>("zd_save_session", {
      p_id: id,
      p_expected_version: expectedVersion,
      p_state: state,
      p_audit: newAudit,
    });
  }
  const { sessions } = memory();
  if ((sessions.get(id)?.version ?? 0) !== expectedVersion) return false;
  sessions.delete(id);
  sessions.set(id, { json: JSON.stringify(state), version: expectedVersion + 1 });
  if (sessions.size > 300) sessions.delete(sessions.keys().next().value!);
  return true;
}

export type QuotaAnswer = "ok" | "visitor_limit" | "address_limit" | "day_limit";

/** Counts one AI call, unless a limit is already reached. */
export async function takeAiCall(
  visitor: string,
  address: string,
  limits: { perVisitorPerHour: number; perAddressPerHour: number; perDay: number }
): Promise<QuotaAnswer> {
  if (databaseConfigured()) {
    return rpc<QuotaAnswer>("zd_take_ai_call", {
      p_visitor: visitor,
      p_address: address,
      p_visitor_limit: limits.perVisitorPerHour,
      p_address_limit: limits.perAddressPerHour,
      p_day_limit: limits.perDay,
    });
  }
  const { usage } = memory();
  const iso = new Date().toISOString();
  const hour = iso.slice(0, 13);
  const checks: [string, number, QuotaAnswer][] = [
    [`v:${visitor}:${hour}`, limits.perVisitorPerHour, "visitor_limit"],
    [`a:${address}:${hour}`, limits.perAddressPerHour, "address_limit"],
    [`d:${iso.slice(0, 10)}`, limits.perDay, "day_limit"],
  ];
  for (const [k, max, answer] of checks) if ((usage.get(k) ?? 0) >= max) return answer;
  for (const [k] of checks) usage.set(k, (usage.get(k) ?? 0) + 1);
  return "ok";
}

export async function saveAiExample(example: SavedAiExample): Promise<void> {
  if (databaseConfigured()) await rpc("zd_save_ai_example", { p_example: example });
  else memory().example = example;
}

export async function loadAiExample(): Promise<SavedAiExample | null> {
  if (databaseConfigured()) return rpc<SavedAiExample | null>("zd_load_ai_example", {});
  return memory().example;
}

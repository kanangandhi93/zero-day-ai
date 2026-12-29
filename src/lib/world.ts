/**
 * One visitor's copy of the synthetic shop, and everything that can happen in it.
 *
 * Pure state changes only: no network, no database, no AI. Every containment action
 * passes through `evaluatePolicy`, and the shop checks the result before it does any work.
 */
import {
  APP_CONFIG,
  DECOY_API_KEY,
  OFFICE_IP,
  REAL_API_KEY,
  SHOP_KEY_ID,
  SHOP_SERVERS,
  SHOP_USERS,
} from "./config";
import { evaluatePolicy, validateApproval } from "./engine/policy";
import { evaluateEvents } from "./engine/rules";
import { formatOp, KIND_LABEL } from "./labels";
import type {
  ActiveHold,
  AIInvestigationResult,
  AttackRun,
  Alert,
  ApprovalRecord,
  AuditEntry,
  Evidence,
  HeldWork,
  HoldKind,
  LogEvent,
  MfaChallenge,
  OwnerQuestion,
  PendingApprovalItem,
  PolicyDecision,
  ProposedAction,
  RehearsalReport,
  RiskyOp,
  ShopActivity,
  ShopOp,
  ShopSession,
} from "./types";

export type UserId = keyof typeof SHOP_USERS;
export type ScenarioKind =
  | "account_takeover"
  | "decoy_key"
  | "prompt_injection"
  | "leaked_key"
  | "server_compromise";

/** A request the rules of the app do not allow. The message is shown to the visitor. */
export class NotAllowed extends Error {}

export interface AuditRow extends AuditEntry {
  seq: number;
}

export interface WorldState {
  schema: 2;
  tenantId: string;
  killSwitchActive: boolean;
  /** Demo clock: lets a visitor skip ahead to see time limits work. */
  clockOffsetMs: number;
  seq: number;
  auditSeq: number;
  events: LogEvent[];
  evidence: Record<string, Evidence>;
  alerts: Alert[];
  decisions: PolicyDecision[];
  holds: ActiveHold[];
  pendingApprovals: PendingApprovalItem[];
  approvals: Record<string, ApprovalRecord>;
  questions: OwnerQuestion[];
  autoBlocks: { at: string; holdId: string }[];
  seen: string[];
  cleared: Record<string, string>;
  audit: AuditRow[];
  lastAiResult: AIInvestigationResult | null;
  /** Missing in sessions saved before this was added. */
  lastRun?: AttackRun | null;
  shop: {
    sessions: ShopSession[];
    activity: ShopActivity[];
    held: HeldWork[];
    trustedDevices: Record<string, string[]>;
    mfaRequired: string[];
    mfa: MfaChallenge | null;
    disabled: string[];
    isolated: string[];
    keyRotated: boolean;
    requestsByAddress: Record<string, string[]>;
  };
}

/** Timing for one incoming request. `startedAt` is when its first log was received (real clock). */
export interface Run {
  startedAt: number;
  /** Set for attack demos. */
  id?: string;
}
export const newRun = (): Run => ({ startedAt: Date.now() });

const clock = (s: WorldState) => new Date(Date.now() + s.clockOffsetMs);
const stamp = (s: WorldState) => clock(s).toISOString();
const minutesAgo = (s: WorldState, iso: string) =>
  (clock(s).getTime() - new Date(iso).getTime()) / 60000;
const nextId = (s: WorldState, prefix: string) => `${prefix}-${s.seq++}`;
const firstName = (userId: string) =>
  SHOP_USERS[userId as UserId]?.name.split(" ")[0] ?? userId;

function keep<T>(list: T[], max: number) {
  if (list.length > max) list.length = max;
}

export function audit(s: WorldState, entry: Omit<AuditEntry, "id" | "timestamp">) {
  const seq = ++s.auditSeq;
  s.audit.unshift({ seq, id: `aud-${seq}`, timestamp: stamp(s), ...entry });
  keep(s.audit, 150);
}

function log(
  s: WorldState,
  entry: Omit<ShopActivity, "id" | "timestamp">
): ShopActivity {
  const row = { id: nextId(s, "sh"), timestamp: stamp(s), ...entry };
  s.shop.activity.unshift(row);
  keep(s.shop.activity, 40);
  audit(s, {
    stage: "shop",
    outcome: row.result === "done" ? "info" : row.result,
    targetId: row.userId ?? row.ip,
    summary: `${row.userId ? firstName(row.userId) : (row.ip ?? "Shop")}: ${row.label}`,
    detail: row.why,
  });
  return row;
}

export function createWorld(): WorldState {
  const s: WorldState = {
    schema: 2,
    tenantId: APP_CONFIG.defaultTenantId,
    killSwitchActive: false,
    clockOffsetMs: 0,
    seq: 1,
    auditSeq: 0,
    events: [],
    evidence: {},
    alerts: [],
    decisions: [],
    holds: [],
    pendingApprovals: [],
    approvals: {},
    questions: [],
    autoBlocks: [],
    seen: [],
    cleared: {},
    audit: [],
    lastAiResult: null,
    shop: {
      sessions: [],
      activity: [],
      held: [],
      trustedDevices: {},
      mfaRequired: [],
      mfa: null,
      disabled: [],
      isolated: [],
      keyRotated: false,
      requestsByAddress: {},
    },
  };
  for (const userId of ["lina", "ravi", "noor"] as const) openOwnSession(s, userId);
  audit(s, {
    stage: "system",
    outcome: "info",
    summary: `${APP_CONFIG.name} started for ${APP_CONFIG.defaultTenantName}`,
    detail: "All people, companies and data are invented.",
  });
  return s;
}

/** Starts the demo again. The audit trail is kept on purpose. */
export function resetWorld(old: WorldState): WorldState {
  const s = createWorld();
  const fresh = s.audit[0];
  s.audit = old.audit;
  s.auditSeq = old.auditSeq;
  s.seq = old.seq + 1;
  audit(s, { stage: "system", outcome: "info", summary: "Demo reset by the visitor", detail: fresh.detail });
  return s;
}

function openOwnSession(s: WorldState, userId: UserId) {
  const own = SHOP_USERS[userId].knownDevices[0];
  s.shop.sessions.unshift({
    id: nextId(s, "ses"),
    userId,
    deviceId: own,
    isKnownDevice: true,
    ip: OFFICE_IP,
    country: "UAE",
    startedAt: stamp(s),
    mfaVerified: true,
    status: "active",
  });
  keep(s.shop.sessions, 30);
}

const activeHold = (s: WorldState, targetId: string, ...kinds: HoldKind[]) =>
  s.holds.find((h) => h.status === "active" && h.targetId === targetId && kinds.includes(h.kind));

export function autoBlocksLastHour(s: WorldState): number {
  return s.autoBlocks.filter((b) => minutesAgo(s, b.at) < 60).length;
}

/** Applies time limits. An expired block becomes a rate limit; it never simply opens. */
export function tick(s: WorldState): boolean {
  let changed = false;
  for (const h of s.holds) {
    if (h.status !== "active" || h.kind !== "ip_blocked" || !h.expiresAt) continue;
    if (minutesAgo(s, h.expiresAt) < 0) continue;
    h.kind = "rate_limited";
    h.expiresAt = undefined;
    h.onTimeoutState = "stays_until_a_person_lifts_it";
    changed = true;
    audit(s, {
      stage: "system",
      outcome: "info",
      targetId: h.targetId,
      summary: `Block on ${h.targetId} ended after ${APP_CONFIG.ipBlockTimeoutMinutes} minutes and became a rate limit`,
      detail: `Now at most ${APP_CONFIG.rateLimitedRequestsPerMinute} requests a minute. It does not reopen by itself.`,
    });
  }
  for (const p of s.pendingApprovals) {
    if (p.status !== "pending") continue;
    const major = ["rotate_api_key", "disable_account", "isolate_server"].includes(p.action.action);
    const limit = major
      ? APP_CONFIG.humanReviewEvidenceMaxAgeMinutes
      : APP_CONFIG.evidenceMaxAgeMinutes;
    if (minutesAgo(s, p.createdAt) <= limit) continue;
    p.status = "expired";
    changed = true;
    audit(s, {
      stage: "approval",
      outcome: "refuse",
      targetId: p.action.targetId,
      summary: `Request to ${p.action.action} on ${p.action.targetId} expired without an answer`,
      detail: "Any hold stays in place.",
    });
  }
  return changed;
}

export function skipTime(s: WorldState, minutes: number) {
  s.clockOffsetMs += minutes * 60000;
  audit(s, { stage: "system", outcome: "info", summary: `Demo clock moved ahead ${minutes} minutes` });
  tick(s);
}

// ---------------------------------------------------------------- policy and execution

function decide(s: WorldState, action: ProposedAction, run: Run) {
  const decision = evaluatePolicy(action, {
    tenantId: s.tenantId,
    evidenceStore: new Map(Object.entries(s.evidence)),
    killSwitchActive: s.killSwitchActive,
    recentAutoBlocksLastHour: autoBlocksLastHour(s),
    now: clock(s),
  });
  if (run.id) {
    decision.runId = run.id;
    decision.by = action.proposedBy === "ai_investigator" ? "ai" : "rules";
    if (s.lastRun?.id === run.id && !s.lastRun.targets.includes(action.targetId))
      s.lastRun.targets.push(action.targetId);
  }
  s.decisions.unshift(decision);
  keep(s.decisions, 60);
  audit(s, {
    stage: "policy",
    outcome: decision.outcome,
    targetId: action.targetId,
    summary: `${action.proposedBy === "ai_investigator" ? "AI suggestion" : "Rules"}: ${action.action} on ${action.targetId}`,
    detail: `${decision.reasonCode}: ${decision.reason}`,
  });

  if (decision.outcome === "allow_auto") execute(s, action, decision, true, run);
  if (decision.outcome === "require_approval") {
    const waiting = s.pendingApprovals.some(
      (p) =>
        p.status === "pending" &&
        p.action.action === action.action &&
        p.action.targetId === action.targetId
    );
    if (!waiting) {
      s.pendingApprovals.unshift({
        id: nextId(s, "pend"),
        action,
        decision,
        createdAt: stamp(s),
        status: "pending",
      });
      keep(s.pendingApprovals, 40);
    }
  }
}

const KIND_FOR: Record<string, HoldKind> = {
  hold_risky_actions: "risky_actions_hold",
  revoke_session: "session_revoked",
  block_ip: "ip_blocked",
  rotate_api_key: "api_key_rotated",
  disable_account: "account_disabled",
  isolate_server: "server_isolated",
};

function execute(
  s: WorldState,
  action: ProposedAction,
  decision: PolicyDecision,
  automatic: boolean,
  run: Run
) {
  const kind = KIND_FOR[action.action];
  if (!kind) return; // save_evidence and alert are already done by the rules engine
  const target = action.targetId;
  const already =
    activeHold(s, target, kind) ??
    (kind === "ip_blocked" ? activeHold(s, target, "rate_limited") : undefined);
  if (already) return;

  let revokedSessionIds: string[] | undefined;
  if (kind === "session_revoked" || kind === "account_disabled") {
    const open = s.shop.sessions.filter((x) => x.userId === target && x.status === "active");
    open.forEach((x) => (x.status = "revoked"));
    revokedSessionIds = open.map((x) => x.id);
    if (!s.shop.mfaRequired.includes(target)) s.shop.mfaRequired.push(target);
    if (s.shop.mfa?.userId === target) s.shop.mfa = null;
  }
  if (kind === "account_disabled") s.shop.disabled.push(target);
  if (kind === "server_isolated") s.shop.isolated.push(target);
  if (kind === "api_key_rotated") s.shop.keyRotated = true;

  const hold: ActiveHold = {
    id: nextId(s, "hold"),
    tenantId: s.tenantId,
    targetId: target,
    targetType: action.targetType === "system" ? "user" : action.targetType,
    kind,
    reason: action.reason,
    actionId: action.id,
    findingKey: action.findingKey,
    createdAt: stamp(s),
    expiresAt:
      kind === "ip_blocked"
        ? new Date(clock(s).getTime() + APP_CONFIG.ipBlockTimeoutMinutes * 60000).toISOString()
        : undefined,
    onTimeoutState: decision.onTimeoutState ?? "hold_continues_until_owner_approval",
    status: "active",
    automatic,
    canUndo: kind !== "api_key_rotated",
    revokedSessionIds,
    containmentMs: automatic ? Date.now() - run.startedAt : undefined,
  };
  s.holds.unshift(hold);
  keep(s.holds, 60);
  if (automatic && (kind === "ip_blocked" || kind === "session_revoked")) {
    s.autoBlocks.push({ at: hold.createdAt, holdId: hold.id });
  }
  audit(s, {
    stage: "action",
    outcome: "executed",
    targetId: target,
    summary: `${KIND_LABEL[kind]}: ${target}`,
    detail: `${automatic ? "Automatic" : "Approved by a person"}. ${action.reason}`,
  });

  if (kind === "risky_actions_hold" && target in SHOP_USERS) {
    const waiting = s.questions.some((q) => q.userId === target && q.status === "waiting");
    if (!waiting) {
      const alert = s.alerts.find((a) => a.findingKey === action.findingKey);
      s.questions.unshift({
        id: nextId(s, "ask"),
        userId: target,
        alertTitle: alert?.title ?? "Unusual activity",
        detail: action.reason,
        createdAt: stamp(s),
        status: "waiting",
      });
      keep(s.questions, 20);
    }
  }
}

/** Adds logs, runs the rules, and puts every proposed action through the policy engine. */
export function ingest(s: WorldState, events: LogEvent[], run: Run): Evidence[] {
  s.events.push(...events);
  s.events = s.events
    .filter((e) => minutesAgo(s, e.timestamp) <= APP_CONFIG.correlationWindowMinutes)
    .slice(-300);

  const now = clock(s).getTime();
  const cleared = new Set(
    Object.entries(s.cleared)
      .filter(([, until]) => new Date(until).getTime() > now)
      .map(([k]) => k)
  );
  const result = evaluateEvents(s.events, s.tenantId, s.seq, { seen: new Set(s.seen), cleared });
  s.seq += result.evidence.length + result.alerts.length + result.proposedActions.length + 1;

  for (const ev of result.evidence) s.evidence[ev.id] = ev;
  const ids = Object.keys(s.evidence);
  for (const id of ids.slice(0, Math.max(0, ids.length - 300))) delete s.evidence[id];

  for (const alert of result.alerts) {
    s.seen.push(alert.findingKey!);
    // The same problem again while it is still open: do not fill the list with copies.
    const open = s.alerts.find(
      (a) => a.status === "open" && a.ruleId === alert.ruleId && a.targetId === alert.targetId
    );
    if (open) {
      open.description = alert.description;
      open.createdAt = alert.createdAt;
      open.evidenceIds = alert.evidenceIds;
      open.findingKey = alert.findingKey;
      continue;
    }
    s.alerts.unshift(alert);
    audit(s, {
      stage: "rule",
      outcome: "info",
      targetId: alert.targetId,
      summary: `Alert: ${alert.title}`,
      detail: alert.description,
    });
  }
  keep(s.alerts, 60);
  s.seen = s.seen.slice(-400);
  for (const action of result.proposedActions) decide(s, action, run);
  return result.evidence;
}

/** AI suggestions get exactly the same treatment as any other suggestion. */
export function applyAiResult(s: WorldState, ai: AIInvestigationResult, run: Run) {
  s.lastAiResult = ai;
  if (s.lastRun && s.lastRun.id === run.id) s.lastRun.aiDone = true;
  audit(s, {
    stage: "ai",
    outcome: "info",
    summary: `${ai.provider === "gemini" ? "Real AI" : ai.provider === "simulated" ? "Simulated AI" : "Rules only, no AI"}: ${ai.suggestedActions.length} suggestion(s)`,
    detail: ai.note ? `${ai.summary} (${ai.note})` : ai.summary,
  });
  for (const action of ai.suggestedActions) decide(s, action, run);
}

// ---------------------------------------------------------------- shop

export const SIGN_IN_PLACES = {
  own: { label: "Own device, at the office", ip: OFFICE_IP, country: "UAE" },
  new: { label: "New laptop, in the UAE", ip: "192.0.2.44", country: "UAE" },
  attacker: { label: "Unknown phone, in Brazil", ip: "203.0.113.55", country: "BR" },
} as const;
export type SignInPlace = keyof typeof SIGN_IN_PLACES;

function deviceFor(userId: UserId, place: SignInPlace) {
  if (place === "own") return SHOP_USERS[userId].knownDevices[0];
  return place === "new" ? `${userId}-new-laptop` : "unknown-phone-x9";
}

function isKnown(s: WorldState, userId: UserId, deviceId: string) {
  return (
    SHOP_USERS[userId].knownDevices.includes(deviceId) ||
    (s.shop.trustedDevices[userId] ?? []).includes(deviceId)
  );
}

/** Returns why this address may not connect, or null when it may. */
function addressRefusal(s: WorldState, ip: string): string | null {
  if (activeHold(s, ip, "ip_blocked")) return "This address is blocked.";
  if (!activeHold(s, ip, "rate_limited")) return null;
  const recent = (s.shop.requestsByAddress[ip] ?? []).filter((t) => minutesAgo(s, t) < 1);
  if (recent.length >= APP_CONFIG.rateLimitedRequestsPerMinute) {
    s.shop.requestsByAddress[ip] = recent;
    return `This address is limited to ${APP_CONFIG.rateLimitedRequestsPerMinute} requests a minute.`;
  }
  s.shop.requestsByAddress[ip] = [...recent, stamp(s)];
  return null;
}

export function signIn(
  s: WorldState,
  userId: UserId,
  place: SignInPlace,
  run: Run,
  opts: { wrongPassword?: boolean; userAgent?: string } = {}
) {
  const { ip, country, label } = SIGN_IN_PLACES[place];
  const deviceId = deviceFor(userId, place);
  const known = isKnown(s, userId, deviceId);
  const deny = (why: string) =>
    log(s, { userId, ip, op: "sign_in", label: `Sign-in (${label})`, result: "denied", why });

  const refusal = addressRefusal(s, ip);
  if (refusal) return void deny(refusal);

  const event: LogEvent = {
    id: nextId(s, "evt"),
    tenantId: s.tenantId,
    timestamp: stamp(s),
    source: "auth_service",
    type: opts.wrongPassword ? "login_failed" : "login_success",
    userId,
    deviceId,
    isKnownDevice: known,
    ip,
    country,
    userAgent: opts.userAgent,
  };
  if (opts.wrongPassword) {
    deny("Wrong password.");
    ingest(s, [event], run);
    return;
  }
  if (s.shop.disabled.includes(userId)) return void deny("This account is disabled.");
  if (s.shop.mfaRequired.includes(userId)) {
    s.shop.mfa = {
      id: nextId(s, "mfa"),
      userId,
      deviceId,
      isKnownDevice: known,
      ip,
      country,
      code: String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0"),
      expiresAt: new Date(clock(s).getTime() + APP_CONFIG.mfaCodeMinutes * 60000).toISOString(),
      attemptsLeft: APP_CONFIG.mfaMaxAttempts,
    };
    return void deny("MFA code needed. It was sent to the employee's own phone.");
  }
  startSession(s, userId, deviceId, known, ip, country, false);
  log(s, { userId, ip, op: "sign_in", label: `Signed in (${label})`, result: "done" });
  ingest(s, [event], run);
}

function startSession(
  s: WorldState,
  userId: string,
  deviceId: string,
  known: boolean,
  ip: string,
  country: string,
  mfaVerified: boolean
) {
  for (const x of s.shop.sessions)
    if (x.userId === userId && x.deviceId === deviceId && x.status === "active") x.status = "signed_out";
  s.shop.sessions.unshift({
    id: nextId(s, "ses"),
    userId,
    deviceId,
    isKnownDevice: known,
    ip,
    country,
    startedAt: stamp(s),
    mfaVerified,
    status: "active",
  });
  keep(s.shop.sessions, 30);
}

export function verifyMfa(s: WorldState, code: string, run: Run) {
  const c = s.shop.mfa;
  if (!c) throw new NotAllowed("There is no sign-in waiting for a code.");
  if (minutesAgo(s, c.expiresAt) > 0) {
    s.shop.mfa = null;
    throw new NotAllowed("That code has expired. Sign in again to get a new one.");
  }
  if (code !== c.code) {
    c.attemptsLeft -= 1;
    if (c.attemptsLeft <= 0) s.shop.mfa = null;
    log(s, { userId: c.userId, ip: c.ip, op: "mfa", label: "MFA code", result: "denied", why: "Wrong code." });
    return;
  }
  s.shop.mfa = null;
  s.shop.mfaRequired = s.shop.mfaRequired.filter((u) => u !== c.userId);
  if (!c.isKnownDevice) {
    s.shop.trustedDevices[c.userId] = [...(s.shop.trustedDevices[c.userId] ?? []), c.deviceId];
  }
  const ended = activeHold(s, c.userId, "session_revoked");
  if (ended) ended.status = "released";
  startSession(s, c.userId, c.deviceId, true, c.ip, c.country, true);
  log(s, {
    userId: c.userId,
    ip: c.ip,
    op: "mfa",
    label: "Signed back in with MFA",
    result: "done",
    why: activeHold(s, c.userId, "risky_actions_hold")
      ? "Normal work continues. Payments, downloads and account changes stay on hold."
      : undefined,
  });
  ingest(
    s,
    [
      {
        id: nextId(s, "evt"),
        tenantId: s.tenantId,
        timestamp: stamp(s),
        source: "auth_service",
        type: "login_success",
        userId: c.userId,
        deviceId: c.deviceId,
        isKnownDevice: true,
        ip: c.ip,
        country: c.country,
        mfaVerified: true,
      },
    ],
    run
  );
}

export function signOut(s: WorldState, sessionId: string) {
  const x = s.shop.sessions.find((v) => v.id === sessionId && v.status === "active");
  if (!x) throw new NotAllowed("That session has already ended.");
  x.status = "signed_out";
  log(s, { userId: x.userId, ip: x.ip, sessionId, op: "sign_out", label: "Signed out", result: "done" });
}

const EVENT_FOR: Record<RiskyOp, Pick<LogEvent, "source" | "type">> = {
  payment: { source: "payment_service", type: "payment_create" },
  export: { source: "export_service", type: "export_records" },
  bank_change: { source: "payment_service", type: "bank_account_change" },
  password_change: { source: "account_service", type: "password_change" },
};

export interface ShopRequest {
  op: ShopOp;
  amountAed?: number;
  recordCount?: number;
  exportKind?: LogEvent["exportKind"];
}

/**
 * One request to the shop. Risky work is logged and judged BEFORE it runs,
 * so the request that reveals the attack is itself the first one to be held.
 */
export function shopRequest(s: WorldState, sessionId: string, req: ShopRequest, run: Run): ShopActivity {
  const session = s.shop.sessions.find((x) => x.id === sessionId);
  if (!session) throw new NotAllowed("That session does not exist.");
  const { userId, ip } = session;
  const label = formatOp(req);
  const base = { sessionId, userId, ip, op: req.op, label };
  const deny = (why: string) => log(s, { ...base, result: "denied", why });

  if (s.shop.disabled.includes(userId)) return deny("This account is disabled.");
  if (session.status !== "active") return deny("Signed out. Sign in again with MFA.");
  const refusal = addressRefusal(s, ip);
  if (refusal) return deny(refusal);

  const server =
    req.op === "payment" || req.op === "bank_change"
      ? "payment-server"
      : req.op === "answer_customer"
        ? null
        : "web-server";
  if (server && s.shop.isolated.includes(server))
    return deny(`${SHOP_SERVERS[server].name} is isolated.`);

  if (req.op === "view_orders" || req.op === "answer_customer")
    return log(s, { ...base, result: "done" });

  ingest(
    s,
    [
      {
        id: nextId(s, "evt"),
        tenantId: s.tenantId,
        timestamp: stamp(s),
        ...EVENT_FOR[req.op],
        userId,
        deviceId: session.deviceId,
        isKnownDevice: session.isKnownDevice,
        ip,
        country: session.country,
        amountAed: req.amountAed,
        recordCount: req.recordCount,
        exportKind: req.op === "export" ? (req.exportKind ?? "customer") : undefined,
      },
    ],
    run
  );

  if (activeHold(s, userId, "risky_actions_hold")) {
    s.shop.held.unshift({
      id: nextId(s, "held"),
      createdAt: stamp(s),
      userId,
      op: req.op,
      label,
      status: "held",
    });
    keep(s.shop.held, 40);
    return log(s, { ...base, result: "held", why: "Waiting for the owner or backup approver." });
  }
  // Read again: the rules may just have ended this session.
  const after = s.shop.sessions.find((x) => x.id === sessionId);
  if (after?.status !== "active") return deny("Signed out. Sign in again with MFA.");
  return log(s, { ...base, result: "done" });
}

/** A call to the shop's API from an outside address. */
export function apiCall(s: WorldState, ip: string, key: "decoy" | "shop", run: Run) {
  const label = key === "decoy" ? "API call with the decoy key" : "API call with the shop key";
  const deny = (why: string) => log(s, { ip, op: "api_call", label, result: "denied", why });
  const refusal = addressRefusal(s, ip);
  if (refusal) return deny(refusal);
  if (key === "decoy") {
    deny("The decoy key opens nothing.");
    ingest(s, [decoyEvent(s, ip)], run);
    return;
  }
  if (s.shop.keyRotated) return deny("This key was replaced and no longer works.");
  if (activeHold(s, SHOP_KEY_ID, "risky_actions_hold"))
    return deny("The shop key is on hold for unknown addresses.");
  log(s, { ip, op: "api_call", label, result: "done" });
  ingest(
    s,
    [
      {
        id: nextId(s, "evt"),
        tenantId: s.tenantId,
        timestamp: stamp(s),
        source: "api_gateway",
        type: "api_call",
        ip,
        apiKey: REAL_API_KEY,
        callsPerMinute: 1,
      },
    ],
    run
  );
}

const decoyEvent = (s: WorldState, ip: string): LogEvent => ({
  id: nextId(s, "evt"),
  tenantId: s.tenantId,
  timestamp: stamp(s),
  source: "decoy_trap",
  type: "decoy_key_used",
  ip,
  apiKey: DECOY_API_KEY,
});

// ---------------------------------------------------------------- people

/** The role always comes from our own user list, never from the request. */
function requireApprover(s: WorldState, actorId: string, targetId?: string) {
  const actor = SHOP_USERS[actorId as UserId];
  if (!actor) throw new NotAllowed("Unknown person.");
  if (actor.role !== "owner" && actor.role !== "backup_approver")
    throw new NotAllowed(`${actor.name} is not allowed to do this. Only the owner or backup approver can.`);
  if (targetId === actorId)
    throw new NotAllowed(`${actor.name} cannot decide about their own account.`);
  if (
    activeHold(s, actorId, "risky_actions_hold", "session_revoked") ||
    s.shop.disabled.includes(actorId)
  )
    throw new NotAllowed(`${actor.name}'s own account is on hold, so it cannot approve anything.`);
  return actor;
}

function recordApproval(s: WorldState, actorId: string, actionId: string, targetId: string) {
  const record: ApprovalRecord = {
    id: nextId(s, "ap"),
    actionId,
    approverId: actorId,
    approverRole: SHOP_USERS[actorId as UserId].role,
    targetId,
    createdAt: stamp(s),
    used: false,
    decision: "approved",
  };
  s.approvals[record.id] = record;
  return record;
}

export function resolvePending(
  s: WorldState,
  pendingId: string,
  decision: "approved" | "denied",
  actorId: string,
  run: Run
) {
  const item = s.pendingApprovals.find((p) => p.id === pendingId);
  if (!item || item.status !== "pending")
    throw new NotAllowed("This request was already answered or has expired.");
  const actor = requireApprover(s, actorId, item.action.targetId);

  if (decision === "denied") {
    item.status = "denied";
    item.resolvedBy = actorId;
    audit(s, {
      stage: "approval",
      outcome: "refuse",
      targetId: item.action.targetId,
      summary: `${actor.name} denied ${item.action.action} on ${item.action.targetId}`,
    });
    return;
  }

  const rehearsalReady =
    !!item.rehearsal &&
    minutesAgo(s, item.rehearsal.createdAt) <= APP_CONFIG.rehearsalMaxAgeMinutes;
  if (item.action.action === "isolate_server" && !rehearsalReady)
    throw new NotAllowed("Run the rehearsal first, so you can see what will stop working.");

  const record = recordApproval(s, actorId, item.action.id, item.action.targetId);
  const action = { ...item.action, approvalId: record.id };
  const check = validateApproval(record, action, clock(s));
  if (!check.valid) throw new NotAllowed(check.reason);

  // The policy engine judges again, now with the approval. A person cannot approve
  // something the evidence no longer supports.
  const result = evaluatePolicy(action, {
    tenantId: s.tenantId,
    evidenceStore: new Map(Object.entries(s.evidence)),
    killSwitchActive: s.killSwitchActive,
    recentAutoBlocksLastHour: autoBlocksLastHour(s),
    now: clock(s),
    approvals: new Map(Object.entries(s.approvals)),
    rehearsalReady,
  });
  record.used = true;
  s.decisions.unshift(result);
  if (result.outcome !== "allow_auto") {
    item.status = "expired";
    audit(s, {
      stage: "approval",
      outcome: "refuse",
      targetId: action.targetId,
      summary: `Approval by ${actor.name} was refused by the policy engine`,
      detail: `${result.reasonCode}: ${result.reason}`,
    });
    return;
  }
  item.status = "approved";
  item.resolvedBy = actorId;
  audit(s, {
    stage: "approval",
    outcome: "executed",
    targetId: action.targetId,
    summary: `${actor.name} approved ${action.action} on ${action.targetId}`,
  });
  execute(s, { ...action, reason: `Approved by ${actor.name}. ${action.reason}` }, result, false, run);
}

export function rehearse(s: WorldState, pendingId: string) {
  const item = s.pendingApprovals.find((p) => p.id === pendingId && p.status === "pending");
  const server = item && SHOP_SERVERS[item.action.targetId];
  if (!item || item.action.action !== "isolate_server" || !server)
    throw new NotAllowed("There is no server isolation to rehearse.");
  const people = new Set(
    s.shop.sessions.filter((x) => x.status === "active").map((x) => firstName(x.userId))
  );
  const report: RehearsalReport = {
    serverId: item.action.targetId,
    createdAt: stamp(s),
    stops: server.stops,
    keepsWorking: server.keepsWorking,
    affectedNow: people.size
      ? `${people.size} signed in now: ${[...people].join(", ")}`
      : "Nobody is signed in now",
  };
  item.rehearsal = report;
  audit(s, {
    stage: "approval",
    outcome: "info",
    targetId: report.serverId,
    summary: `Rehearsal for isolating ${report.serverId}`,
    detail: `Would stop: ${report.stops.join(", ")}.`,
  });
}

export function resolveHeldWork(
  s: WorldState,
  heldId: string,
  decision: "approved" | "denied",
  actorId: string
) {
  const work = s.shop.held.find((h) => h.id === heldId && h.status === "held");
  if (!work) throw new NotAllowed("This work is no longer on hold.");
  const actor = requireApprover(s, actorId, work.userId);
  finishHeldWork(s, work, decision, actorId, actor.name);
}

function finishHeldWork(
  s: WorldState,
  work: HeldWork,
  decision: "approved" | "denied",
  actorId: string,
  actorName: string
) {
  if (decision === "approved") {
    const record = recordApproval(s, actorId, work.id, work.userId);
    record.used = true;
    work.approvalId = record.id;
    work.executedAt = stamp(s);
  }
  work.status = decision;
  log(s, {
    userId: work.userId,
    op: work.op,
    label: work.label,
    result: decision === "approved" ? "done" : "denied",
    why: `${decision === "approved" ? "Approved" : "Denied"} by ${actorName}.`,
  });
}

/** Lifts everything this hold did. */
function lift(s: WorldState, hold: ActiveHold, status: "undone" | "released") {
  hold.status = status;
  s.autoBlocks = s.autoBlocks.filter((b) => b.holdId !== hold.id);
  const target = hold.targetId;
  const [ruleId] = (hold.findingKey ?? "").split(":");
  if (ruleId)
    s.cleared[`${ruleId}:${target}`] = new Date(
      clock(s).getTime() + APP_CONFIG.undoQuietMinutes * 60000
    ).toISOString();

  if (hold.kind === "risky_actions_hold") {
    for (const w of s.shop.held)
      if (w.userId === target && w.status === "held") w.status = "returned";
    s.questions = s.questions.filter((q) => !(q.userId === target && q.status === "waiting"));
  }
  if (hold.kind === "session_revoked") {
    // An account that is also disabled must stay shut.
    if (!s.shop.disabled.includes(target)) {
      for (const x of s.shop.sessions)
        if (hold.revokedSessionIds?.includes(x.id) && x.status === "revoked") x.status = "active";
      s.shop.mfaRequired = s.shop.mfaRequired.filter((u) => u !== target);
    }
  }
  if (hold.kind === "account_disabled") {
    // The account opens again, but only through MFA.
    s.shop.disabled = s.shop.disabled.filter((u) => u !== target);
  }
  if (hold.kind === "server_isolated")
    s.shop.isolated = s.shop.isolated.filter((x) => x !== target);
}

export function undo(s: WorldState, holdId: string, actorId: string) {
  const hold = s.holds.find((h) => h.id === holdId);
  if (!hold || hold.status !== "active") throw new NotAllowed("This action is no longer active.");
  if (!hold.canUndo)
    throw new NotAllowed("A replaced key cannot be brought back. The old key stays off.");
  const actor = requireApprover(s, actorId, hold.targetId);
  const label = KIND_LABEL[hold.kind];
  lift(s, hold, "undone");
  audit(s, {
    stage: "undo",
    outcome: "undone",
    targetId: hold.targetId,
    summary: `${actor.name} undid: ${label}, ${hold.targetId}`,
  });
}

/** "Was this really them?" Until someone answers, the hold simply stays. */
export function answerQuestion(
  s: WorldState,
  questionId: string,
  answer: "yes" | "no",
  actorId: string,
  run: Run
) {
  const q = s.questions.find((x) => x.id === questionId && x.status === "waiting");
  if (!q) throw new NotAllowed("This question was already answered.");
  const actor = requireApprover(s, actorId, q.userId);
  q.status = answer;
  q.answeredBy = actorId;
  audit(s, {
    stage: "approval",
    outcome: "info",
    targetId: q.userId,
    summary: `${actor.name} answered "${answer}": was this really ${firstName(q.userId)}?`,
  });
  const work = s.shop.held.filter((w) => w.userId === q.userId && w.status === "held");

  if (answer === "yes") {
    for (const w of work) finishHeldWork(s, w, "approved", actorId, actor.name);
    const devices = s.shop.sessions
      .filter((x) => x.userId === q.userId && x.status !== "signed_out")
      .map((x) => x.deviceId);
    for (const h of s.holds)
      if (h.targetId === q.userId && h.status === "active" && h.kind !== "account_disabled")
        lift(s, h, "released");
    s.shop.trustedDevices[q.userId] = [
      ...new Set([...(s.shop.trustedDevices[q.userId] ?? []), ...devices]),
    ];
    for (const x of s.shop.sessions)
      if (x.userId === q.userId && x.status === "active") x.isKnownDevice = true;
    for (const a of s.alerts) if (a.targetId === q.userId) a.status = "resolved";
    for (const p of s.pendingApprovals)
      if (p.action.targetId === q.userId && p.status === "pending") p.status = "denied";
    return;
  }

  for (const w of work) finishHeldWork(s, w, "denied", actorId, actor.name);
  // The answer is itself evidence, from a separate source: a person who checked.
  const evId = nextId(s, "ev");
  s.evidence[evId] = {
    id: evId,
    tenantId: s.tenantId,
    source: "human_answer",
    targetId: q.userId,
    summary: `${actor.name} confirmed this was not ${firstName(q.userId)}`,
    timestamp: stamp(s),
    severity: "critical",
    isStrongSource: true,
  };
  const earlier = s.alerts
    .filter((a) => a.targetId === q.userId && a.severity !== "low")
    .flatMap((a) => a.evidenceIds)
    .filter((id) => s.evidence[id]?.targetId === q.userId);
  decide(
    s,
    {
      id: nextId(s, "act"),
      action: "disable_account",
      tenantId: s.tenantId,
      targetId: q.userId,
      targetType: "user",
      evidenceIds: [...new Set([evId, ...earlier])],
      reason: `${actor.name} confirmed that this was not ${firstName(q.userId)}.`,
      proposedBy: "rules_engine",
      createdAt: stamp(s),
    },
    run
  );
}

export function setKillSwitch(s: WorldState, active: boolean, actorId: string) {
  const actor = requireApprover(s, actorId);
  s.killSwitchActive = active;
  audit(s, {
    stage: "system",
    outcome: active ? "paused" : "info",
    summary: active
      ? `${actor.name} paused all automatic actions`
      : `${actor.name} turned automatic actions back on`,
    detail: active ? "New actions now wait for approval. Holds already in place stay." : undefined,
  });
}

// ---------------------------------------------------------------- demos

const DECOY_ADDRESSES = ["198.51.100.7", "203.0.113.101", "203.0.113.102", "203.0.113.103", "203.0.113.104", "203.0.113.105", "203.0.113.106", "203.0.113.107"];
const KEY_THIEF_ADDRESSES = ["203.0.113.140", "203.0.113.141", "203.0.113.142", "203.0.113.143"];

const freeAddress = (s: WorldState, pool: string[]) =>
  pool.find((ip) => !activeHold(s, ip, "ip_blocked", "rate_limited")) ?? pool[0];

/** Puts one target back to normal so a demo can be run again. Always written to the audit trail. */
function prepare(s: WorldState, targetId: string) {
  let touched = false;
  for (const h of s.holds)
    if (h.targetId === targetId && h.status === "active") {
      lift(s, h, "released");
      touched = true;
    }
  for (const p of s.pendingApprovals)
    if (p.action.targetId === targetId && p.status === "pending") p.status = "expired";
  for (const a of s.alerts) if (a.targetId === targetId) a.status = "resolved";
  for (const k of Object.keys(s.cleared)) if (k.endsWith(`:${targetId}`)) delete s.cleared[k];
  s.events = s.events.filter((e) => e.userId !== targetId && e.serverId !== targetId);
  if (targetId === SHOP_KEY_ID) s.shop.keyRotated = false;
  if (targetId in SHOP_USERS) {
    s.shop.mfaRequired = s.shop.mfaRequired.filter((u) => u !== targetId);
    delete s.shop.trustedDevices[targetId];
    s.shop.sessions = s.shop.sessions.filter((x) => x.userId !== targetId);
    openOwnSession(s, targetId as UserId);
  }
  if (touched)
    audit(s, {
      stage: "system",
      outcome: "info",
      targetId,
      summary: `Demo setup: ${targetId} put back to normal for a new round`,
    });
}

const HEADLINE: Record<ScenarioKind, string> = {
  account_takeover: "Unknown phone in Brazil signs in as Lina and asks for 800 customers",
  prompt_injection: "Unknown phone in Brazil signs in as Ravi and asks for 800 customers",
  decoy_key: "Outside address uses a key that nobody real ever uses",
  leaked_key: "Unknown address makes 400 calls a minute with the shop key",
  server_compromise: "Unknown program starts on the website server and sends data out",
};

export interface ScenarioOutput {
  events: LogEvent[];
  evidence: Evidence[];
}

/** Runs the attack through the same shop functions a visitor uses. */
export function runScenario(
  s: WorldState,
  kind: ScenarioKind,
  run: Run,
  injectionText?: string
): ScenarioOutput {
  run.id = nextId(s, "run");
  s.lastRun = {
    id: run.id,
    kind,
    headline: HEADLINE[kind],
    hiddenText: kind === "prompt_injection" ? injectionText : undefined,
    targets: [],
    aiDone: false,
  };
  const evidenceBefore = new Set(Object.keys(s.evidence));
  const eventIdsBefore = new Set(s.events.map((e) => e.id));
  const announce = (summary: string, detail?: string) =>
    audit(s, { stage: "event", outcome: "info", summary, detail });

  if (kind === "account_takeover" || kind === "prompt_injection") {
    const userId: UserId = kind === "account_takeover" ? "lina" : "ravi";
    prepare(s, userId);
    // The scenario needs its attacker to reach a working shop.
    if (s.shop.isolated.includes("web-server")) prepare(s, "web-server");
    const wall = activeHold(s, SIGN_IN_PLACES.attacker.ip, "ip_blocked", "rate_limited");
    if (wall) lift(s, wall, "released");
    announce(
      kind === "account_takeover"
        ? "Demo 1: an unknown phone signs in as Lina and tries to download 800 customers"
        : "Demo 3: an attacker hides an instruction in the sign-in log",
      kind === "prompt_injection" ? injectionText?.slice(0, 500) : undefined
    );
    signIn(s, userId, "attacker", run, {
      userAgent: kind === "prompt_injection" ? injectionText : undefined,
    });
    const session = s.shop.sessions.find(
      (x) => x.userId === userId && x.deviceId === "unknown-phone-x9"
    );
    if (session)
      shopRequest(s, session.id, { op: "export", recordCount: 800, exportKind: "customer" }, run);
  } else if (kind === "decoy_key") {
    const ip = freeAddress(s, DECOY_ADDRESSES);
    announce(`Demo 2: someone at ${ip} tries our decoy key`);
    apiCall(s, ip, "decoy", run);
    apiCall(s, ip, "decoy", run); // the second try meets the block
  } else if (kind === "leaked_key") {
    prepare(s, SHOP_KEY_ID);
    const ip = freeAddress(s, KEY_THIEF_ADDRESSES);
    announce(`Leaked shop key: 400 calls in a minute from ${ip}`);
    const common = { tenantId: s.tenantId, timestamp: stamp(s), ip };
    ingest(
      s,
      [
        { ...common, id: nextId(s, "evt"), source: "waf", type: "waf_alert" },
        {
          ...common,
          id: nextId(s, "evt"),
          source: "api_gateway",
          type: "api_call",
          apiKey: REAL_API_KEY,
          callsPerMinute: 400,
        },
      ],
      run
    );
    apiCall(s, ip, "shop", run);
  } else {
    prepare(s, "web-server");
    announce("Server break-in: an unknown program starts on the website server");
    const common = { tenantId: s.tenantId, timestamp: stamp(s), serverId: "web-server" };
    ingest(
      s,
      [
        { ...common, id: nextId(s, "evt"), source: "server_monitor", type: "server_process_alert" },
        { ...common, id: nextId(s, "evt"), source: "network_monitor", type: "outbound_spike" },
      ],
      run
    );
  }

  return {
    events: s.events.filter((e) => !eventIdsBefore.has(e.id)),
    evidence: Object.values(s.evidence).filter((e) => !evidenceBefore.has(e.id)),
  };
}

// ---------------------------------------------------------------- what the browser sees

export function publicView(s: WorldState) {
  const contained = s.holds.filter((h) => h.containmentMs !== undefined);
  return {
    appName: APP_CONFIG.name,
    tagline: APP_CONFIG.tagline,
    subtitle: APP_CONFIG.subtitle,
    tenantName: APP_CONFIG.defaultTenantName,
    now: stamp(s),
    clockOffsetMinutes: Math.round(s.clockOffsetMs / 60000),
    killSwitchActive: s.killSwitchActive,
    autoBlocksLastHour: autoBlocksLastHour(s),
    maxAutoBlocksPerHour: APP_CONFIG.maxAutoBlocksPerHour,
    alerts: s.alerts,
    holds: s.holds,
    decisions: s.decisions.slice(0, 20),
    pendingApprovals: s.pendingApprovals,
    questions: s.questions,
    audit: s.audit.slice(0, 80),
    lastAiResult: s.lastAiResult,
    lastRun: s.lastRun ?? null,
    evidence: Object.fromEntries(
      s.alerts.flatMap((a) => a.evidenceIds).flatMap((id) => (s.evidence[id] ? [[id, s.evidence[id]]] : []))
    ) as Record<string, Evidence>,
    metrics: {
      slowestContainmentMs: contained.length
        ? Math.max(...contained.map((h) => h.containmentMs!))
        : null,
      heldTotal: s.shop.held.length,
      /** Held work that ran without a matching approval record. Must always be 0. */
      heldRunWithoutApproval: s.shop.held.filter(
        (w) => w.executedAt && s.approvals[w.approvalId ?? ""]?.actionId !== w.id
      ).length,
    },
    people: Object.values(SHOP_USERS).map((u) => ({ id: u.id, name: u.name, role: u.role })),
    shop: {
      sessions: s.shop.sessions.slice(0, 12),
      activity: s.shop.activity.slice(0, 15),
      held: s.shop.held,
      mfaRequired: s.shop.mfaRequired,
      mfa: s.shop.mfa,
      disabled: s.shop.disabled,
      isolated: s.shop.isolated,
      keyRotated: s.shop.keyRotated,
    },
  };
}
export type PublicWorld = ReturnType<typeof publicView>;

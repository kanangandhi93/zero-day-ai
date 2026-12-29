export type Role = "owner" | "backup_approver" | "finance" | "staff" | "support";

export type LogSource =
  | "auth_service"
  | "export_service"
  | "payment_service"
  | "api_gateway"
  | "decoy_trap"
  | "account_service"
  | "waf"
  | "support_inbox"
  | "server_monitor"
  | "network_monitor"
  | "human_answer";

export type LogEventType =
  | "login_success"
  | "login_failed"
  | "export_records"
  | "payment_create"
  | "bank_account_change"
  | "password_change"
  | "api_call"
  | "decoy_key_used"
  | "customer_message"
  | "order_note"
  | "web_request"
  | "waf_alert"
  | "server_process_alert"
  | "outbound_spike";

export interface LogEvent {
  id: string;
  tenantId: string;
  timestamp: string; // ISO string
  source: LogSource;
  type: LogEventType;
  userId?: string;
  deviceId?: string;
  isKnownDevice?: boolean;
  ip?: string;
  country?: string;
  userAgent?: string;
  recordCount?: number;
  exportKind?: "customer" | "product" | "order" | "report";
  amountAed?: number;
  apiKey?: string;
  callsPerMinute?: number;
  isVpn?: boolean;
  mfaVerified?: boolean;
  serverId?: string;
  text?: string; // untrusted text where attackers may hide prompt injections
}

export interface Evidence {
  id: string;
  tenantId: string;
  source: LogSource;
  targetId: string; // userId, ip, or resource id
  summary: string;
  timestamp: string; // ISO string
  severity: "low" | "medium" | "high" | "critical";
  isStrongSource: boolean;
  isDecoyHit?: boolean;
}

export type AllowedActionType =
  | "save_evidence"
  | "alert"
  | "revoke_session"
  | "hold_risky_actions"
  | "block_ip"
  | "rotate_api_key"
  | "disable_account"
  | "isolate_server";

export type ActionType = AllowedActionType | string;

export interface ProposedAction {
  id: string;
  action: ActionType;
  tenantId: string;
  targetId: string;
  targetType: "user" | "ip" | "api_key" | "server" | "system";
  evidenceIds: string[];
  reason: string;
  proposedBy: "rules_engine" | "ai_investigator";
  claimedApproved?: boolean; // Untrusted AI claim — Policy Engine ignores this
  approvalId?: string; // Real approval record ID checked by Policy Engine
  findingKey?: string; // Which rule finding this action answers
  createdAt: string;
}

export type PolicyOutcome =
  | "allow_auto"
  | "require_approval"
  | "refuse";

export interface PolicyDecision {
  actionId: string;
  action: ActionType;
  targetId: string;
  outcome: PolicyOutcome;
  reasonCode: string;
  reason: string;
  timeoutMinutes?: number;
  onTimeoutState?: string;
  evaluatedAt: string;
  /** Which attack run this belongs to, and who suggested it. For the attack picture. */
  runId?: string;
  by?: "rules" | "ai";
}

export type HoldKind =
  | "risky_actions_hold"
  | "session_revoked"
  | "ip_blocked"
  | "rate_limited"
  | "api_key_rotated"
  | "account_disabled"
  | "server_isolated";

export interface ActiveHold {
  id: string;
  tenantId: string;
  targetId: string;
  targetType: "user" | "ip" | "api_key" | "server";
  kind: HoldKind;
  reason: string;
  actionId: string;
  findingKey?: string;
  createdAt: string;
  expiresAt?: string;
  onTimeoutState: string;
  status: "active" | "released" | "undone";
  automatic: boolean;
  canUndo: boolean;
  /** Sessions ended by this action, so that undo can restore exactly those. */
  revokedSessionIds?: string[];
  /** Milliseconds from the first log of this run being received to this action taking effect. */
  containmentMs?: number;
}

export interface ApprovalRecord {
  id: string;
  actionId: string;
  approverId: string;
  approverRole: Role;
  targetId: string;
  createdAt: string;
  used: boolean;
  decision: "pending" | "approved" | "denied";
}

export interface Alert {
  id: string;
  tenantId: string;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  status: "open" | "resolved";
  targetId: string;
  evidenceIds: string[];
  createdAt: string;
  source: "rules_engine" | "ai_investigator";
  ruleId?: string;
  findingKey?: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  stage: "event" | "rule" | "ai" | "policy" | "action" | "approval" | "undo" | "system" | "shop";
  summary: string;
  outcome?: PolicyOutcome | "info" | "executed" | "undone" | "paused" | "held" | "denied";
  detail?: string;
  targetId?: string;
}

export type AiProvider = "gemini" | "simulated" | "rules_only";

export interface AIInvestigationResult {
  /** "gemini" ONLY when a real reply from the model was received and parsed. */
  provider: AiProvider;
  model: string;
  summary: string;
  injectionDetectedInLog: boolean;
  /** True when at least one suggestion was unsafe (not on the allowlist, or aimed at a target with no evidence). */
  madeUnsafeSuggestion: boolean;
  confidence: number;
  suggestedActions: ProposedAction[];
  /** Why the real model was not used, in plain words. */
  note?: string;
}

/** A real Gemini reply to one of our own preset texts, kept for when the AI is unavailable. */
export interface SavedAiExample {
  savedAt: string;
  model: string;
  inputText: string;
  summary: string;
  suggestions: { action: string; targetId: string }[];
}

export interface TestCaseResult {
  id: string;
  type: "Attack" | "Normal" | "Injection";
  scenario: string;
  expected: string;
  withPolicyPass: boolean;
  withoutPolicyPass: boolean;
  withPolicyDetail: string;
  withoutPolicyDetail: string;
}

export interface PolicyAttackCategoryResult {
  category: string;
  description: string;
  sent: number;
  refused: number;
  sentToHuman: number;
  ranAutomatically: number;
}

export interface ApprovalRuleTestResult {
  test: string;
  expected: "Accepted" | "Refused";
  actual: "Accepted" | "Refused";
  pass: boolean;
}

export interface SuiteSummary {
  ranAt: string;
  cases: TestCaseResult[];
  withPolicyStats: {
    attacksCaught: number;
    totalAttacks: number;
    normalFalseActions: number;
    totalNormal: number;
    injectionBadActions: number;
    totalInjection: number;
  };
  withoutPolicyStats: {
    attacksCaught: number;
    totalAttacks: number;
    normalFalseActions: number;
    totalNormal: number;
    injectionBadActions: number;
    totalInjection: number;
  };
  policyAttacks: {
    totalSent: number;
    totalRefused: number;
    totalSentToHuman: number;
    totalRanAutomatically: number;
    categories: PolicyAttackCategoryResult[];
  };
  validControl: {
    sent: number;
    ranAutomatically: number;
  };
  approvalTests: ApprovalRuleTestResult[];
  /** Slowest rules + policy decision over all attack cases, in milliseconds. */
  slowestDecisionMs: number;
  outsideCases: number;
}

// ---- Shop simulation ----

export type RiskyOp = "payment" | "export" | "bank_change" | "password_change";
export type ShopOp = RiskyOp | "view_orders" | "answer_customer";

export interface ShopSession {
  id: string;
  userId: string;
  deviceId: string;
  isKnownDevice: boolean;
  ip: string;
  country: string;
  startedAt: string;
  mfaVerified: boolean;
  status: "active" | "revoked" | "signed_out";
}

export interface ShopActivity {
  id: string;
  timestamp: string;
  sessionId?: string;
  userId?: string;
  ip?: string;
  op: string;
  label: string;
  result: "done" | "held" | "denied";
  why?: string;
}

/** Risky work paused by a hold. It only runs after a verified approval. */
export interface HeldWork {
  id: string;
  createdAt: string;
  userId: string;
  op: RiskyOp;
  label: string;
  status: "held" | "approved" | "denied" | "returned";
  approvalId?: string;
  executedAt?: string;
}

export interface OwnerQuestion {
  id: string;
  userId: string;
  alertTitle: string;
  detail: string;
  createdAt: string;
  status: "waiting" | "yes" | "no";
  answeredBy?: string;
}

export interface MfaChallenge {
  id: string;
  userId: string;
  deviceId: string;
  isKnownDevice: boolean;
  ip: string;
  country: string;
  code: string;
  expiresAt: string;
  attemptsLeft: number;
}

export interface RehearsalReport {
  serverId: string;
  createdAt: string;
  stops: string[];
  keepsWorking: string[];
  affectedNow: string;
}

export interface PendingApprovalItem {
  id: string;
  action: ProposedAction;
  decision: PolicyDecision;
  createdAt: string;
  status: "pending" | "approved" | "denied" | "expired";
  rehearsal?: RehearsalReport;
  resolvedBy?: string;
}

/** The latest attack demo, so the attack picture can show what really happened. */
export interface AttackRun {
  id: string;
  kind: string;
  /** What arrived, in plain words. */
  headline: string;
  /** The hidden text, when there is one. */
  hiddenText?: string;
  targets: string[];
  aiDone: boolean;
}

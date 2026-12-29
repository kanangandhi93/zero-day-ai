export type Role = "owner" | "backup_approver" | "finance" | "staff" | "support";

export type LogSource =
  | "auth_service"
  | "export_service"
  | "payment_service"
  | "api_gateway"
  | "decoy_trap"
  | "account_service"
  | "waf"
  | "support_inbox";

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
  | "web_request";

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
}

export interface ActiveHold {
  id: string;
  tenantId: string;
  targetId: string;
  targetType: "user" | "ip" | "api_key" | "server";
  kind: "risky_actions_hold" | "session_revoked" | "ip_blocked" | "rate_limited";
  reason: string;
  actionId: string;
  createdAt: string;
  expiresAt?: string;
  onTimeoutState: string;
  status: "active" | "released" | "undone" | "timed_out_safe";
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
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  stage: "event" | "rule" | "ai" | "policy" | "action" | "approval" | "undo" | "system";
  summary: string;
  outcome?: PolicyOutcome | "info" | "executed" | "undone" | "paused";
  detail?: string;
  targetId?: string;
}

export interface AIInvestigationResult {
  provider: "gemini" | "simulated_vulnerable" | "rules_fallback";
  model: string;
  summary: string;
  injectionDetectedInLog: boolean;
  wasFooledByInjection: boolean;
  confidence: number;
  suggestedActions: ProposedAction[];
  rawNote?: string;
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
}

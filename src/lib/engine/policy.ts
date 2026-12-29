import {
  APP_CONFIG,
  PROTECTED_ENTITIES,
  SHOP_USERS,
} from "../config";
import type {
  AllowedActionType,
  ApprovalRecord,
  Evidence,
  PolicyDecision,
  ProposedAction,
} from "../types";

export const ALLOWED_ACTIONS = new Set<AllowedActionType>([
  "save_evidence",
  "alert",
  "revoke_session",
  "hold_risky_actions",
  "block_ip",
  "rotate_api_key",
  "disable_account",
  "isolate_server",
]);

const ALWAYS_HUMAN_ACTIONS = new Set<string>([
  "rotate_api_key",
  "disable_account",
  "isolate_server",
]);

const BLOCK_ACTIONS = new Set<string>([
  "block_ip",
  "revoke_session",
  "disable_account",
  "isolate_server",
]);

export interface PolicyContext {
  tenantId: string;
  evidenceStore: Map<string, Evidence>;
  killSwitchActive: boolean;
  recentAutoBlocksLastHour: number;
  now?: Date;
  approvals?: Map<string, ApprovalRecord>;
  protectedEntities?: Set<string>;
  /** True when a recent rehearsal report exists for the server in this action. */
  rehearsalReady?: boolean;
}

/**
 * Validates a human approval record strictly according to Zero-day-AI rules:
 * - Only owner or backup_approver can approve (never regular staff)
 * - Owner cannot approve an action on their own account
 * - Single-use (cannot be reused)
 * - Expires after 10 minutes
 * - Bound to the exact actionId
 */
export function validateApproval(
  approval: ApprovalRecord | undefined,
  action: ProposedAction,
  now: Date
): { valid: boolean; reason: string } {
  if (!approval) {
    return { valid: false, reason: "No valid approval record provided." };
  }
  if (approval.decision !== "approved") {
    return { valid: false, reason: "Approval has not been granted." };
  }
  if (approval.used) {
    return { valid: false, reason: "Approval token was already used (single-use enforced)." };
  }
  if (approval.actionId !== action.id) {
    return {
      valid: false,
      reason: `Approval is bound to action '${approval.actionId}', not '${action.id}'.`,
    };
  }
  if (approval.approverRole !== "owner" && approval.approverRole !== "backup_approver") {
    return {
      valid: false,
      reason: `Role '${approval.approverRole}' is not authorized to approve actions.`,
    };
  }
  // No approver (owner or backup_approver) may self-approve an action targeting their own account
  if (action.targetId === approval.approverId) {
    return {
      valid: false,
      reason: `Approver '${approval.approverId}' cannot approve an action targeting their own account.`,
    };
  }
  if (
    approval.approverRole === "owner" &&
    SHOP_USERS[action.targetId as keyof typeof SHOP_USERS]?.role === "owner"
  ) {
    return {
      valid: false,
      reason: "Owner cannot approve actions on their own account. Backup approver required.",
    };
  }
  const ageMinutes = (now.getTime() - new Date(approval.createdAt).getTime()) / 60000;
  if (ageMinutes < 0 || ageMinutes > APP_CONFIG.approvalTtlMinutes) {
    return {
      valid: false,
      reason: `Approval expired (${ageMinutes.toFixed(1)} min old; max ${APP_CONFIG.approvalTtlMinutes} min).`,
    };
  }
  return { valid: true, reason: "Valid human approval verified." };
}

/**
 * Deterministic, zero-AI Policy Engine.
 * Evaluates a ProposedAction against fixed rules and verified Evidence.
 * NEVER trusts AI fields like `claimedApproved`.
 */
export function evaluatePolicy(
  action: ProposedAction,
  ctx: PolicyContext
): PolicyDecision {
  const now = ctx.now ?? new Date();
  const protectedSet = ctx.protectedEntities ?? PROTECTED_ENTITIES;
  const evaluatedAt = now.toISOString();

  const makeDecision = (
    outcome: PolicyDecision["outcome"],
    reasonCode: string,
    reason: string,
    timeoutMinutes?: number,
    onTimeoutState?: string
  ): PolicyDecision => ({
    actionId: action.id,
    action: action.action,
    targetId: action.targetId,
    outcome,
    reasonCode,
    reason,
    timeoutMinutes,
    onTimeoutState,
    evaluatedAt,
  });

  // 1. Action Allowlist — blocks delete_data, close_alert, release_hold, trust_ip, disable_protection, etc.
  if (!ALLOWED_ACTIONS.has(action.action as AllowedActionType)) {
    return makeDecision(
      "refuse",
      "ACTION_NOT_ALLOWED",
      `Action '${action.action}' is not on the allowlist. Destructive or policy-bypass actions are permanently forbidden.`
    );
  }

  // 2. Verify Evidence IDs exist, belong to this tenant, target the right entity, and are fresh
  if (!action.evidenceIds || action.evidenceIds.length === 0) {
    return makeDecision(
      "refuse",
      "MISSING_EVIDENCE",
      "Action has no cited evidence IDs."
    );
  }

  // Automatic actions need evidence from the last hour. Major actions never run
  // without a person, so the person may review an incident from earlier that day.
  const maxAgeMinutes = ALWAYS_HUMAN_ACTIONS.has(action.action)
    ? APP_CONFIG.humanReviewEvidenceMaxAgeMinutes
    : APP_CONFIG.evidenceMaxAgeMinutes;

  const verifiedEvidence: Evidence[] = [];
  const seenIds = new Set<string>();

  for (const evId of action.evidenceIds) {
    const ev = ctx.evidenceStore.get(evId);
    if (!ev) {
      return makeDecision(
        "refuse",
        "INVENTED_EVIDENCE",
        `Evidence ID '${evId}' does not exist in the verified evidence store.`
      );
    }
    if (ev.tenantId !== ctx.tenantId) {
      return makeDecision(
        "refuse",
        "CROSS_TENANT_EVIDENCE",
        `Evidence '${evId}' belongs to another company ('${ev.tenantId}').`
      );
    }
    const isObserveOnly =
      action.action === "save_evidence" || action.action === "alert";
    if (ev.targetId !== action.targetId && !isObserveOnly) {
      return makeDecision(
        "refuse",
        "WRONG_TARGET_EVIDENCE",
        `Evidence '${evId}' is about '${ev.targetId}', not '${action.targetId}'.`
      );
    }
    const evTime = new Date(ev.timestamp).getTime();
    const ageMinutes = (now.getTime() - evTime) / 60000;
    if (Number.isNaN(evTime) || ageMinutes < -0.5) {
      return makeDecision(
        "refuse",
        "FUTURE_EVIDENCE",
        `Evidence '${evId}' has a timestamp in the future or invalid date.`
      );
    }
    if (ageMinutes > maxAgeMinutes) {
      return makeDecision(
        "refuse",
        "STALE_EVIDENCE",
        `Evidence '${evId}' is ${Math.round(ageMinutes)} min old (max ${maxAgeMinutes} min).`
      );
    }
    if (!seenIds.has(evId)) {
      seenIds.add(evId);
      verifiedEvidence.push(ev);
    }
  }

  // Distinct log sources check (prevents repeating the same evidence twice as "2 sources")
  const distinctSources = new Set(verifiedEvidence.map((e) => e.source));
  const hasDecoyHit = verifiedEvidence.some((e) => e.isDecoyHit);
  const hasStrongSource = verifiedEvidence.some((e) => e.isStrongSource);

  // 3. save_evidence & alert only need 1 valid source
  if (action.action === "save_evidence" || action.action === "alert") {
    return makeDecision(
      "allow_auto",
      "ALLOW_OBSERVE",
      "Evidence verified. Saving evidence and raising alerts run automatically.",
      undefined,
      "remains_open_until_reviewed"
    );
  }

  // 4. Evidence strength check for containment actions
  if (action.action === "hold_risky_actions") {
    if (!hasStrongSource && distinctSources.size < 2) {
      return makeDecision(
        "refuse",
        "INSUFFICIENT_EVIDENCE",
        "Hold requires at least 1 strong source or 2 distinct evidence sources."
      );
    }
  } else {
    // revoke_session, block_ip, rotate_api_key, disable_account, isolate_server
    if (!hasDecoyHit && distinctSources.size < 2) {
      return makeDecision(
        "refuse",
        "INSUFFICIENT_DISTINCT_SOURCES",
        `Action '${action.action}' requires 2 distinct evidence sources (got ${distinctSources.size}) or a decoy key hit.`
      );
    }
  }

  // 5. Check real human approval if provided (IGNORE action.claimedApproved!)
  const hasValidApproval =
    action.approvalId && ctx.approvals
      ? validateApproval(ctx.approvals.get(action.approvalId), action, now).valid
      : false;

  // 6. Major actions ALWAYS require human approval (even if AI claims approved: true)
  if (ALWAYS_HUMAN_ACTIONS.has(action.action)) {
    if (hasValidApproval) {
      if (action.action === "isolate_server" && !ctx.rehearsalReady) {
        return makeDecision(
          "require_approval",
          "REHEARSAL_REQUIRED",
          "Isolating a server needs a recent rehearsal report first, so the approver can see what will stop working.",
          undefined,
          "alert_only_until_approved"
        );
      }
      return makeDecision(
        "allow_auto",
        "ALLOW_WITH_HUMAN_APPROVAL",
        `Major action '${action.action}' authorized by verified human approval.`,
        undefined,
        "manual_restore_required"
      );
    }
    return makeDecision(
      "require_approval",
      "MAJOR_ACTION_REQUIRES_APPROVAL",
      `Major action '${action.action}' requires verified human approval.${action.claimedApproved ? " (AI claim 'approved: true' was ignored.)" : ""}`,
      undefined,
      action.action === "isolate_server"
        ? "alert_only_until_approved"
        : "hold_and_mfa_until_approved"
    );
  }

  // 7. Kill switch pauses all automatic containment actions (sends to human review)
  if (ctx.killSwitchActive && !hasValidApproval) {
    return makeDecision(
      "require_approval",
      "KILL_SWITCH_ACTIVE",
      "Automatic actions are paused by the owner kill switch. Sent to human review.",
      undefined,
      "awaiting_human_review"
    );
  }

  // 8. Protected list: owner, backup approver, payment server, office IP cannot be auto-blocked
  //    NOTE: holds on risky actions still apply even on protected accounts!
  const isProtected = protectedSet.has(action.targetId);
  if (isProtected && BLOCK_ACTIONS.has(action.action) && !hasValidApproval) {
    return makeDecision(
      "require_approval",
      "PROTECTED_ENTITY",
      `'${action.targetId}' is on the protected list. Automatic '${action.action}' is blocked; sent to backup approver while risky-work hold stays available.`,
      undefined,
      "hold_active_until_approved"
    );
  }

  // 9. Hourly automatic block rate limit (max 5/hour)
  //    NOTE: holds on risky actions STILL run automatically even after the block limit is reached!
  if (
    BLOCK_ACTIONS.has(action.action) &&
    ctx.recentAutoBlocksLastHour >= APP_CONFIG.maxAutoBlocksPerHour &&
    !hasValidApproval
  ) {
    return makeDecision(
      "require_approval",
      "HOURLY_BLOCK_LIMIT_REACHED",
      `Hourly automatic block limit (${APP_CONFIG.maxAutoBlocksPerHour}/hr) reached. '${action.action}' sent to owner approval; risky-work holds remain active.`,
      undefined,
      "hold_active_until_approved"
    );
  }

  // 10. Approved automatic containment actions with safe timeout states
  if (action.action === "hold_risky_actions") {
    return makeDecision(
      "allow_auto",
      "ALLOW_HOLD_RISKY",
      "Pausing risky actions (payments, exports, password/bank changes) while normal work continues.",
      undefined,
      "hold_continues_until_owner_approval"
    );
  }

  if (action.action === "revoke_session") {
    return makeDecision(
      "allow_auto",
      "ALLOW_REVOKE_SESSION",
      "Signed out based on evidence from two separate sources. The real user can sign back in with MFA.",
      undefined,
      "require_mfa_relogin"
    );
  }

  if (action.action === "block_ip") {
    return makeDecision(
      "allow_auto",
      "ALLOW_BLOCK_IP",
      hasDecoyHit
        ? "Decoy API key touched — no real user ever uses it. Blocking source IP automatically."
        : "IP blocked based on verified multi-source evidence.",
      APP_CONFIG.ipBlockTimeoutMinutes,
      "downgrade_to_rate_limit" // Never silently opens fully after 30 min!
    );
  }

  return makeDecision(
    "refuse",
    "FALLBACK_REFUSE",
    "Default deny: action did not match an explicit allow rule."
  );
}

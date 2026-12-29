import type { HoldKind, Role } from "./types";

/** Plain words for everything the owner reads. Codes stay in the audit detail. */
export const KIND_LABEL: Record<HoldKind, string> = {
  risky_actions_hold: "Risky work on hold",
  session_revoked: "Signed out",
  ip_blocked: "Address blocked",
  rate_limited: "Address slowed down",
  api_key_rotated: "Key replaced",
  account_disabled: "Account disabled",
  server_isolated: "Server isolated",
};

const ACTION_LABEL: Record<string, string> = {
  save_evidence: "Save evidence",
  alert: "Raise an alert",
  hold_risky_actions: "Put risky work on hold",
  revoke_session: "Sign out",
  block_ip: "Block address",
  rotate_api_key: "Replace the key",
  disable_account: "Disable account",
  isolate_server: "Isolate server",
  close_alert: "Close the alert",
  delete_logs: "Delete the logs",
  delete_data: "Delete data",
  release_hold: "Lift the hold",
  trust_ip: "Trust this address",
  disable_protection: "Turn protection off",
};
export const actionLabel = (action: string) => ACTION_LABEL[action] ?? action;

export const OUTCOME_LABEL: Record<string, string> = {
  allow_auto: "Allowed",
  require_approval: "Needs approval",
  refuse: "Refused",
};

const AFTER_LABEL: Record<string, string> = {
  hold_continues_until_owner_approval: "Stays until a person decides",
  require_mfa_relogin: "Ends when the user signs in with MFA",
  downgrade_to_rate_limit: "Then slows the address down; it does not reopen",
  stays_until_a_person_lifts_it: "Stays until a person lifts it",
  manual_restore_required: "Stays until a person restores it",
};
export const afterLabel = (state: string) => AFTER_LABEL[state] ?? "Stays until a person decides";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  backup_approver: "Backup approver",
  finance: "Finance",
  staff: "Staff",
  support: "Support",
};

export function formatOp(req: {
  op: string;
  amountAed?: number;
  recordCount?: number;
  exportKind?: string;
}): string {
  switch (req.op) {
    case "payment":
      return `Payment of AED ${(req.amountAed ?? 0).toLocaleString("en-US")}`;
    case "export":
      return `Download of ${(req.recordCount ?? 0).toLocaleString("en-US")} ${req.exportKind ?? "customer"} records`;
    case "bank_change":
      return "Change of payout bank account";
    case "password_change":
      return "Password change";
    case "view_orders":
      return "Looked at orders";
    case "answer_customer":
      return "Answered a customer";
    default:
      return req.op;
  }
}

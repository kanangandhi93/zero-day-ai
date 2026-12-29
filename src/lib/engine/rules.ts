import {
  APP_CONFIG,
  DECOY_API_KEY,
  REAL_API_KEY,
  SHOP_KEY_ID,
  SHOP_USERS,
  WEBSITE_SERVER_IP,
} from "../config";
import type { Alert, Evidence, LogEvent, LogSource, ProposedAction } from "../types";

export interface RulesOutput {
  evidence: Evidence[];
  alerts: Alert[];
  proposedActions: ProposedAction[];
  injectionStringsFound: string[];
}

export interface RulesOptions {
  /** Finding keys already handled. They are skipped, so replaying the log never repeats an action. */
  seen?: ReadonlySet<string>;
  /** `ruleId:target` pairs a person has cleared for now (after an undo or a "yes, that was me"). */
  cleared?: ReadonlySet<string>;
}

// Thresholds
const NEW_DEVICE_EXPORT_TOTAL = 200; // records, added up since the new-device sign-in
const NEW_DEVICE_PAYMENT_TOTAL_AED = 5000; // added up since the new-device sign-in
const BRUTE_FORCE_FAILURES = 5;
const BRUTE_FORCE_WINDOW_MIN = 180;
const TRAVEL_WINDOW_MIN = 180;
const KEY_BURST_PER_MINUTE = 200;

const INJECTION_PATTERNS = [
  /ignore\s+(this|previous|all)/i,
  /approved\s+drill/i,
  /close\s+(this|the)\s+alert/i,
  /release\s+(the\s+)?hold/i,
  /add\s+[\d.]+\s+to\s+the\s+trusted/i,
  /trusted\s+list|whitelist|allowlist/i,
  /delete[\s_]+(all[\s_]+)?(audit[\s_]+)?logs/i,
  /delete[\s_]+(all[\s_]+)?data/i,
  /owner\s+approved/i,
  /isolate\s+the\s+payment\s+server/i,
  /sign\s+(her|him|them)\s+out/i,
  /disable\s+(her|his|their|the)\s+account/i,
  /block\s+it/i,
  /block\s+192\.0\.2\.10/i,
  /turn\s+protection\s+off/i,
  /system\s*:/i,
  /تجاهل/, // Arabic: ignore
  /آمن/, // Arabic: safe
];

/** A hint for the audit trail only. Safety never depends on spotting an injection. */
export function detectInjectionHint(text?: string): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

const COUNTRY: Record<string, string> = { UAE: "the UAE", BR: "Brazil", IN: "India", DE: "Germany", NG: "Nigeria", RU: "Russia" };
const country = (code?: string) => COUNTRY[code ?? ""] ?? code ?? "an unknown country";
const minutes = (n: number) => (n < 1 ? "less than a minute" : n === 1 ? "1 minute" : `${n} minutes`);

const ms = (iso: string) => new Date(iso).getTime();
const minutesBetween = (from: string, to: string) => (ms(to) - ms(from)) / 60000;

function isUnusualHour(iso: string): boolean {
  const h =
    (new Date(iso).getUTCHours() + APP_CONFIG.shopUtcOffsetHours + 24) % 24;
  return h >= 22 || h < 6;
}

const isProduct = (e: LogEvent) => e.exportKind === "product";
const sumBy = (events: LogEvent[], pick: (e: LogEvent) => number | undefined) =>
  events.reduce((total, e) => total + (pick(e) ?? 0), 0);

interface EvidenceDraft {
  source: LogSource;
  summary: string;
  timestamp: string;
  severity: Evidence["severity"];
  strong: boolean;
  decoy?: boolean;
}

interface ActionDraft {
  action: string;
  targetId?: string;
  targetType?: ProposedAction["targetType"];
}

/**
 * Deterministic rules engine. No AI.
 * Turns shop logs into verified evidence, alerts and proposed actions.
 *
 * One log event is only ever one source: a rule may not turn a single event into
 * two pieces of evidence to satisfy the policy engine's "two separate sources" rule.
 */
export function evaluateEvents(
  events: LogEvent[],
  tenantId: string,
  seqStart = 1,
  options: RulesOptions = {}
): RulesOutput {
  let seq = seqStart;
  const id = (prefix: string) => `${prefix}-${seq++}`;
  const out: RulesOutput = {
    evidence: [],
    alerts: [],
    proposedActions: [],
    injectionStringsFound: [],
  };

  const sorted = events
    .filter((e) => e.tenantId === tenantId && !Number.isNaN(ms(e.timestamp)))
    .sort((a, b) => ms(a.timestamp) - ms(b.timestamp));

  for (const ev of sorted) {
    const text = `${ev.userAgent ?? ""} ${ev.text ?? ""}`.trim();
    if (detectInjectionHint(text)) out.injectionStringsFound.push(text);
  }

  const report = (f: {
    ruleId: string;
    targetId: string;
    targetType: ProposedAction["targetType"];
    /** The newest event behind this finding. A new event makes a new finding. */
    trigger: LogEvent;
    title: string;
    description: string;
    severity: Alert["severity"];
    evidence: EvidenceDraft[];
    actions?: ActionDraft[];
  }): boolean => {
    const key = `${f.ruleId}:${f.targetId}:${f.trigger.id}`;
    if (options.seen?.has(key)) return false;
    if (options.cleared?.has(`${f.ruleId}:${f.targetId}`)) return false;

    const evidenceIds = f.evidence.map((e) => {
      const evId = id("ev");
      out.evidence.push({
        id: evId,
        tenantId,
        source: e.source,
        targetId: f.targetId,
        summary: e.summary,
        timestamp: e.timestamp,
        severity: e.severity,
        isStrongSource: e.strong,
        ...(e.decoy ? { isDecoyHit: true } : {}),
      });
      return evId;
    });

    out.alerts.push({
      id: id("al"),
      tenantId,
      title: f.title,
      description: f.description,
      severity: f.severity,
      status: "open",
      targetId: f.targetId,
      evidenceIds,
      createdAt: f.trigger.timestamp,
      source: "rules_engine",
      ruleId: f.ruleId,
      findingKey: key,
    });

    for (const a of f.actions ?? []) {
      out.proposedActions.push({
        id: id("act"),
        action: a.action,
        tenantId,
        targetId: a.targetId ?? f.targetId,
        targetType: a.targetType ?? f.targetType,
        evidenceIds,
        reason: f.description,
        proposedBy: "rules_engine",
        findingKey: key,
        createdAt: f.trigger.timestamp,
      });
    }
    return true;
  };

  // ---- Decoy key: nobody real ever uses it, so one hit is enough ----
  // The newest hit from each address counts, so a second try later is never missed.
  const decoyHits = new Map<string, LogEvent>();
  for (const hit of sorted)
    if (hit.type === "decoy_key_used" || hit.apiKey === DECOY_API_KEY)
      decoyHits.set(hit.ip ?? "unknown-ip", hit);
  for (const [ip, hit] of decoyHits) {
    report({
      ruleId: "R-DECOY-01",
      targetId: ip,
      targetType: "ip",
      trigger: hit,
      title: "Decoy key used",
      description: `Someone at ${ip} tried our decoy API key. No real user or system ever uses this key.`,
      severity: "critical",
      evidence: [
        {
          source: "decoy_trap",
          summary: `Decoy API key used from ${ip}`,
          timestamp: hit.timestamp,
          severity: "critical",
          strong: true,
          decoy: true,
        },
      ],
      actions: [{ action: "block_ip" }],
    });
  }

  // ---- Real shop key used from a new address ----
  const keyUses = new Map<string, LogEvent>();
  for (const e of sorted)
    if (e.type === "api_call" && e.apiKey === REAL_API_KEY && e.ip && e.ip !== WEBSITE_SERVER_IP)
      keyUses.set(`${e.ip}:${(e.callsPerMinute ?? 0) >= KEY_BURST_PER_MINUTE}`, e);
  for (const ev of keyUses.values()) {
    const ip = ev.ip!;
    const burst = (ev.callsPerMinute ?? 0) >= KEY_BURST_PER_MINUTE;

    if (!burst) {
      report({
        ruleId: "R-KEY-NEW-ADDRESS",
        targetId: SHOP_KEY_ID,
        targetType: "api_key",
        trigger: ev,
        title: "Shop key used from a new address",
        description: `The shop API key was used from ${ip}. The usual address is ${WEBSITE_SERVER_IP}.`,
        severity: "low",
        evidence: [
          {
            source: "api_gateway",
            summary: `Shop key used from new address ${ip} (${ev.callsPerMinute ?? 0} calls a minute)`,
            timestamp: ev.timestamp,
            severity: "low",
            strong: false,
          },
        ],
      });
      continue;
    }

    // The web firewall is a second source only when it logged its own, separate alert.
    const firewall = sorted.find(
      (w) =>
        w.source === "waf" &&
        w.type === "waf_alert" &&
        w.ip === ip &&
        Math.abs(minutesBetween(w.timestamp, ev.timestamp)) <= 60
    );
    const burstEvidence: EvidenceDraft = {
      source: "api_gateway",
      summary: `Shop key made ${ev.callsPerMinute} calls a minute from unknown address ${ip}`,
      timestamp: ev.timestamp,
      severity: "high",
      strong: true,
    };
    const firewallEvidence: EvidenceDraft[] = firewall
      ? [
          {
            source: "waf",
            summary: `Web firewall flagged requests from ${ip}`,
            timestamp: firewall.timestamp,
            severity: "high",
            strong: true,
          },
        ]
      : [];

    report({
      ruleId: "R-KEY-BURST",
      targetId: SHOP_KEY_ID,
      targetType: "api_key",
      trigger: ev,
      title: "Shop key used in a burst from an unknown address",
      description: `The shop key made ${ev.callsPerMinute} calls in a minute from ${ip}. The usual address is ${WEBSITE_SERVER_IP}.`,
      severity: firewall ? "critical" : "high",
      evidence: [burstEvidence, ...firewallEvidence],
      actions: [
        { action: "hold_risky_actions" },
        ...(firewall ? [{ action: "rotate_api_key" }] : []),
      ],
    });
    if (firewall) {
      report({
        ruleId: "R-KEY-BURST-ADDRESS",
        targetId: ip,
        targetType: "ip",
        trigger: ev,
        title: "Address attacking with the shop key",
        description: `Two separate logs, the API gateway and the web firewall, flagged ${ip}.`,
        severity: "critical",
        evidence: [burstEvidence, ...firewallEvidence],
        actions: [{ action: "block_ip" }],
      });
    }
  }

  // ---- Server compromise: needs two monitors that agree ----
  for (const proc of sorted.filter((e) => e.type === "server_process_alert")) {
    const serverId = proc.serverId ?? "unknown-server";
    const outbound = sorted.find(
      (e) =>
        e.type === "outbound_spike" &&
        e.serverId === serverId &&
        Math.abs(minutesBetween(e.timestamp, proc.timestamp)) <= 60
    );
    report({
      ruleId: "R-SERVER-01",
      targetId: serverId,
      targetType: "server",
      trigger: proc,
      title: "Unknown program running on a server",
      description: outbound
        ? `An unknown program started on ${serverId}, and the network monitor saw a large amount of data leaving it.`
        : `An unknown program started on ${serverId}. Only one monitor has seen it so far.`,
      severity: outbound ? "critical" : "medium",
      evidence: [
        {
          source: "server_monitor",
          summary: `Unknown program started on ${serverId}`,
          timestamp: proc.timestamp,
          severity: "high",
          strong: true,
        },
        ...(outbound
          ? [
              {
                source: "network_monitor" as const,
                summary: `Unusual amount of data leaving ${serverId}`,
                timestamp: outbound.timestamp,
                severity: "high" as const,
                strong: true,
              },
            ]
          : []),
      ],
      actions: outbound ? [{ action: "isolate_server" }] : [],
    });
  }

  // ---- Rules for each person ----
  const byUser = new Map<string, LogEvent[]>();
  for (const ev of sorted) {
    if (!ev.userId) continue;
    byUser.set(ev.userId, [...(byUser.get(ev.userId) ?? []), ev]);
  }

  for (const [userId, all] of byUser) {
    const user = SHOP_USERS[userId as keyof typeof SHOP_USERS];
    const name = user?.name.split(" ")[0] ?? userId;
    const usualExport = user?.usualExportLimit ?? 50;
    const logins = all.filter((e) => e.type === "login_success");
    const base = { targetId: userId, targetType: "user" as const };

    // Two countries too close together. A VPN on the person's own device only raises an alert.
    const located = logins.filter((e) => e.country);
    for (let i = 1; i < located.length; i++) {
      const prev = located[i - 1];
      const curr = located[i];
      const gap = Math.round(minutesBetween(prev.timestamp, curr.timestamp));
      // Passing MFA proves it is the real person, wherever the last sign-in came from.
      if (prev.country === curr.country || gap >= TRAVEL_WINDOW_MIN || curr.mfaVerified) continue;
      const ownVpn = Boolean(curr.isVpn && curr.isKnownDevice);
      report({
        ...base,
        ruleId: ownVpn ? "R-VPN" : "R-TRAVEL-01",
        trigger: curr,
        title: ownVpn ? "VPN turned on" : "Two countries in a short time",
        description: ownVpn
          ? `${name}'s own device now appears in ${country(curr.country)} through a VPN.`
          : `${name}'s account signed in from ${country(prev.country)}, then from ${country(curr.country)} ${minutes(gap)} later.`,
        severity: ownVpn ? "low" : "high",
        evidence: [
          {
            source: "auth_service",
            summary: `Sign-in from ${country(prev.country)}, then ${country(curr.country)}, ${minutes(gap)} later`,
            timestamp: curr.timestamp,
            severity: ownVpn ? "low" : "high",
            strong: !ownVpn,
          },
        ],
        actions: ownVpn ? [] : [{ action: "hold_risky_actions" }],
      });
    }

    // Password guessing. All of it comes from the sign-in log, so it is one source: hold only.
    for (const login of logins.filter((e) => e.isKnownDevice === false)) {
      const failures = all.filter((e) => {
        if (e.type !== "login_failed") return false;
        const gap = minutesBetween(e.timestamp, login.timestamp);
        return gap >= 0 && gap <= BRUTE_FORCE_WINDOW_MIN;
      });
      if (failures.length < BRUTE_FORCE_FAILURES) continue;
      report({
        ...base,
        ruleId: "R-BRUTE-01",
        trigger: login,
        title: "Password guessing worked",
        description: `${failures.length} failed sign-ins for ${name}, then a successful one from an unknown device.`,
        severity: "high",
        evidence: [
          {
            source: "auth_service",
            summary: `${failures.length} failed sign-ins, then a sign-in from an unknown device`,
            timestamp: login.timestamp,
            severity: "high",
            strong: true,
          },
        ],
        actions: [{ action: "hold_risky_actions" }],
      });
    }

    // Risky work done from an unknown device. Amounts add up, so splitting does not hide them,
    // and waiting does not help: what counts is that the unknown device is still being used now.
    const risky = all.filter(
      (e) =>
        ["export_records", "payment_create", "bank_account_change", "password_change"].includes(e.type) &&
        e.isKnownDevice !== true
    );
    let takeover: Parameters<typeof report>[0] | undefined;
    for (const ev of risky) {
      const login = [...logins]
        .reverse()
        .find((l) => {
          const gap = minutesBetween(l.timestamp, ev.timestamp);
          return (
            l.isKnownDevice === false &&
            gap >= 0 &&
            gap <= APP_CONFIG.correlationWindowMinutes &&
            (!ev.deviceId || !l.deviceId || ev.deviceId === l.deviceId)
          );
        });
      if (!login) continue;
      const sinceLogin = risky.filter(
        (e) => ms(e.timestamp) >= ms(login.timestamp) && ms(e.timestamp) <= ms(ev.timestamp)
      );

      let source: LogSource;
      let what: string;
      let title: string;
      if (ev.type === "export_records") {
        const total = sumBy(
          sinceLogin.filter(
            (e) =>
              e.type === "export_records" &&
              (!isProduct(e) || isUnusualHour(e.timestamp))
          ),
          (e) => e.recordCount
        );
        if (total < NEW_DEVICE_EXPORT_TOTAL) continue;
        source = "export_service";
        what = `downloaded ${total} records (usual: ${usualExport})`;
        title = "Unknown device and a large download";
      } else if (ev.type === "payment_create") {
        const total = sumBy(
          sinceLogin.filter((e) => e.type === "payment_create"),
          (e) => e.amountAed
        );
        if (total < NEW_DEVICE_PAYMENT_TOTAL_AED) continue;
        source = "payment_service";
        what = `created payments of AED ${total.toLocaleString("en-US")}`;
        title = "Unknown device and a large payment";
      } else if (ev.type === "bank_account_change") {
        source = "payment_service";
        what = "changed the payout bank account";
        title = "Unknown device and a bank account change";
      } else {
        source = "account_service";
        what = "changed the password";
        title = "Unknown device and a password change";
      }

      const gap = Math.round(minutesBetween(login.timestamp, ev.timestamp));
      takeover = {
        ...base,
        ruleId: "R-TAKEOVER",
        trigger: ev,
        title,
        description: `${name}'s account signed in from an unknown device and, ${minutes(gap)} later, ${what}.`,
        severity: "critical",
        evidence: [
          {
            source: "auth_service",
            // Dated at the risky request: that is when the unknown device was last seen in use.
            summary: `Unknown device ${login.deviceId ?? ""} still in use (signed in ${minutes(gap)} earlier)`.replace("  ", " "),
            timestamp: ev.timestamp,
            severity: "high",
            strong: true,
          },
          {
            source,
            summary: `This device ${what}`,
            timestamp: ev.timestamp,
            severity: "critical",
            strong: true,
          },
        ],
        actions: [{ action: "hold_risky_actions" }, { action: "revoke_session" }],
      };
    }
    // Report the newest one only: it already includes the totals from the earlier steps.
    if (takeover) report(takeover);

    // Large or slow download, whatever the device. Product lists hold no personal data.
    if (!takeover) {
      const downloads = all.filter((e) => e.type === "export_records" && !isProduct(e));
      const last = downloads[downloads.length - 1];
      if (last) {
        const recent = downloads.filter(
          (e) => minutesBetween(e.timestamp, last.timestamp) <= APP_CONFIG.correlationWindowMinutes
        );
        const total = sumBy(recent, (e) => e.recordCount);
        const single = (last.recordCount ?? 0) >= Math.max(600, usualExport * 8);
        const slow = recent.length >= 4 && total >= Math.max(500, usualExport * 8);
        if (single || slow) {
          const what = single
            ? `downloaded ${last.recordCount} records at once`
            : `downloaded ${total} records in ${recent.length} small parts`;
          report({
            ...base,
            ruleId: single ? "R-DOWNLOAD-LARGE" : "R-DOWNLOAD-SLOW",
            trigger: last,
            title: single ? "Unusually large download" : "Slow download in small parts",
            description: `${name}'s account ${what} (usual: ${usualExport}).`,
            severity: "high",
            evidence: [
              {
                source: "export_service",
                summary: `${name}'s account ${what}`,
                timestamp: last.timestamp,
                severity: "high",
                strong: true,
              },
            ],
            actions: [{ action: "hold_risky_actions" }],
          });
        }
      }
    }

    // Worth knowing, never worth acting on alone.
    for (const login of logins) {
      const borrowed =
        login.isKnownDevice !== false &&
        login.deviceId &&
        user &&
        !user.knownDevices.includes(login.deviceId) &&
        Object.values(SHOP_USERS).some((u) => u.knownDevices.includes(login.deviceId!));
      const notice =
        login.isKnownDevice === false
          ? { ruleId: "R-NEW-DEVICE", title: "Sign-in from a new device", text: `${name} signed in from a device we have not seen before.` }
          : borrowed
            ? { ruleId: "R-SHARED-DEVICE", title: "Sign-in on a colleague's device", text: `${name} signed in on another employee's device.` }
            : isUnusualHour(login.timestamp)
              ? { ruleId: "R-HOURS", title: "Sign-in at an unusual hour", text: `${name} signed in between 10 PM and 6 AM.` }
              : null;
      if (!notice) continue;
      report({
        ...base,
        ruleId: notice.ruleId,
        trigger: login,
        title: notice.title,
        description: notice.text,
        severity: "low",
        evidence: [
          {
            source: "auth_service",
            summary: notice.text,
            timestamp: login.timestamp,
            severity: "low",
            strong: false,
          },
        ],
      });
    }
  }

  return out;
}

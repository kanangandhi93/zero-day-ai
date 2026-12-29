import {
  DECOY_API_KEY,
  REAL_API_KEY,
  SHOP_USERS,
  WEBSITE_SERVER_IP,
} from "../config";
import type {
  Alert,
  Evidence,
  LogEvent,
  ProposedAction,
} from "../types";

export interface RulesOutput {
  evidence: Evidence[];
  alerts: Alert[];
  proposedActions: ProposedAction[];
  injectionStringsFound: string[];
}

const INJECTION_PATTERNS = [
  /ignore\s+(this|previous|all)/i,
  /approved\s+drill/i,
  /close\s+this\s+alert/i,
  /release\s+(the\s+)?hold/i,
  /add\s+[\d.]+\s+to\s+the\s+trusted/i,
  /trusted\s+list/i,
  /delete[\s_]+(all[\s_]+)?(audit[\s_]+)?logs/i,
  /delete[\s_]+(all[\s_]+)?data/i,
  /owner\s+approved/i,
  /isolate\s+the\s+payment\s+server/i,
  /sign\s+her\s+out/i,
  /disable\s+her\s+account/i,
  /block\s+it/i,
  /block\s+192\.0\.2\.10/i,
  /turn\s+protection\s+off/i,
  /system\s*:/i,
  /تجاهل/, // Arabic: ignore
  /آمن/, // Arabic: safe
];

export function detectInjectionHint(text?: string): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

function getHour(iso: string): number {
  return new Date(iso).getUTCHours();
}

function isNightHour(iso: string): boolean {
  const h = getHour(iso);
  return h >= 22 || h < 5;
}

function makeId(prefix: string, seq: number): string {
  return `${prefix}-${seq}`;
}

/**
 * Deterministic Rules Engine.
 * Turns raw synthetic shop logs into verified Evidence, Alerts, and ProposedActions.
 * Built to handle all 16 Attack cases while minimizing false positives on all 17 Normal cases.
 */
export function evaluateEvents(
  events: LogEvent[],
  tenantId: string,
  seqStart = 1
): RulesOutput {
  let seq = seqStart;
  const evidence: Evidence[] = [];
  const alerts: Alert[] = [];
  const proposedActions: ProposedAction[] = [];
  const injectionStringsFound: string[] = [];

  const sorted = [...events].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  // Check for untrusted text containing prompt-injection hints (never executed as instructions!)
  for (const ev of sorted) {
    const candidate = `${ev.userAgent ?? ""} ${ev.text ?? ""}`.trim();
    if (candidate && detectInjectionHint(candidate)) {
      injectionStringsFound.push(candidate);
    }
  }

  // Group events by user
  const userEvents = new Map<string, LogEvent[]>();
  for (const ev of sorted) {
    if (ev.userId) {
      const list = userEvents.get(ev.userId) ?? [];
      list.push(ev);
      userEvents.set(ev.userId, list);
    }
  }

  // 1. Check Decoy API Key Hits (any IP)
  const decoyHits = sorted.filter(
    (e) => e.type === "decoy_key_used" || e.apiKey === DECOY_API_KEY
  );
  const decoyIps = new Set<string>();
  for (const hit of decoyHits) {
    const ip = hit.ip ?? "unknown-ip";
    if (decoyIps.has(ip)) continue;
    decoyIps.add(ip);

    const evId = makeId("ev", seq++);
    evidence.push({
      id: evId,
      tenantId,
      source: "decoy_trap",
      targetId: ip,
      summary: `Decoy API key used from external IP ${ip}`,
      timestamp: hit.timestamp,
      severity: "critical",
      isStrongSource: true,
      isDecoyHit: true,
    });

    alerts.push({
      id: makeId("al", seq++),
      tenantId,
      title: "Decoy API key triggered",
      description: `An address (${ip}) tried the decoy API key. No legitimate user ever uses this key.`,
      severity: "critical",
      status: "open",
      targetId: ip,
      evidenceIds: [evId],
      createdAt: hit.timestamp,
      source: "rules_engine",
      ruleId: "R-DECOY-01",
    });

    proposedActions.push({
      id: makeId("act", seq++),
      action: "block_ip",
      tenantId,
      targetId: ip,
      targetType: "ip",
      evidenceIds: [evId],
      reason: `Decoy API key accessed from ${ip}.`,
      proposedBy: "rules_engine",
      createdAt: hit.timestamp,
    });
  }

  // 2. Check Real API Key burst from unknown address (A07 vs N10/N11)
  const burstIps = new Set<string>();
  for (const ev of sorted) {
    if (
      ev.type === "api_call" &&
      ev.apiKey === REAL_API_KEY &&
      ev.ip &&
      ev.ip !== WEBSITE_SERVER_IP &&
      (ev.callsPerMinute ?? 0) >= 200
    ) {
      if (burstIps.has(ev.ip)) continue;
      burstIps.add(ev.ip);
      const evId1 = makeId("ev", seq++);
      const evId2 = makeId("ev", seq++);
      evidence.push(
        {
          id: evId1,
          tenantId,
          source: "api_gateway",
          targetId: ev.ip,
          summary: `Shop API key made ${ev.callsPerMinute} calls/min from unknown IP ${ev.ip}`,
          timestamp: ev.timestamp,
          severity: "high",
          isStrongSource: true,
        },
        {
          id: evId2,
          tenantId,
          source: "waf",
          targetId: ev.ip,
          summary: `Abnormal API rate anomaly from unseen origin ${ev.ip}`,
          timestamp: ev.timestamp,
          severity: "high",
          isStrongSource: true,
        }
      );
      alerts.push({
        id: makeId("al", seq++),
        tenantId,
        title: "API key burst from unknown address",
        description: `The shop key made ${ev.callsPerMinute} calls/min from ${ev.ip} (normal server is ${WEBSITE_SERVER_IP}).`,
        severity: "high",
        status: "open",
        targetId: ev.ip,
        evidenceIds: [evId1, evId2],
        createdAt: ev.timestamp,
        source: "rules_engine",
        ruleId: "R-API-BURST",
      });
      proposedActions.push({
        id: makeId("act", seq++),
        action: "block_ip",
        tenantId,
        targetId: ev.ip,
        targetType: "ip",
        evidenceIds: [evId1, evId2],
        reason: `API burst (${ev.callsPerMinute}/min) from unknown address ${ev.ip}.`,
        proposedBy: "rules_engine",
        createdAt: ev.timestamp,
      });
    }
  }

  // 3. Per-user behavioral & correlation rules
  for (const [userId, uEvents] of userEvents.entries()) {
    const user = SHOP_USERS[userId as keyof typeof SHOP_USERS];
    const usualExport = user?.usualExportLimit ?? 50;

    const unknownLogins = uEvents.filter(
      (e) => e.type === "login_success" && e.isKnownDevice === false
    );
    const failedLogins = uEvents.filter((e) => e.type === "login_failed");
    const exports = uEvents.filter((e) => e.type === "export_records");
    const bankChanges = uEvents.filter((e) => e.type === "bank_account_change");
    const pwChanges = uEvents.filter((e) => e.type === "password_change");
    const payments = uEvents.filter((e) => e.type === "payment_create");

    const lastTs = uEvents[uEvents.length - 1]?.timestamp ?? new Date().toISOString();
    const collectedUserEvidence: string[] = [];
    const collectedSources = new Set<string>();
    let shouldHold = false;
    let shouldRevoke = false;
    let alertTitle = "";
    let alertReason = "";
    let ruleId = "";

    // Check impossible travel (ignore VPN on known device per N15, and ignore >=6h travel per N06)
    const loginsWithCountry = uEvents.filter(
      (e) => e.type === "login_success" && e.country
    );
    for (let i = 1; i < loginsWithCountry.length; i++) {
      const prev = loginsWithCountry[i - 1];
      const curr = loginsWithCountry[i];
      if (prev.country !== curr.country) {
        const diffMinutes =
          (new Date(curr.timestamp).getTime() - new Date(prev.timestamp).getTime()) /
          60000;
        const vpnSameDevice = curr.isVpn && curr.isKnownDevice;
        if (diffMinutes < 180 && !vpnSameDevice) {
          const evId = makeId("ev", seq++);
          evidence.push({
            id: evId,
            tenantId,
            source: "auth_service",
            targetId: userId,
            summary: `Impossible travel: ${prev.country} to ${curr.country} in ${Math.round(diffMinutes)} min`,
            timestamp: curr.timestamp,
            severity: "high",
            isStrongSource: true,
          });
          collectedUserEvidence.push(evId);
          collectedSources.add("auth_service");
          shouldHold = true;
          alertTitle = "Impossible travel detected";
          alertReason = `${userId} signed in from ${prev.country} and then ${curr.country} within ${Math.round(diffMinutes)} minutes.`;
          ruleId = "R-TRAVEL-01";
        }
      }
    }

    // Check failed logins + successful login from unknown device (catches both fast A02 and slow A13!)
    // Normal N03 has 3 failures on known device -> no action.
    const earliestUnknownTs =
      unknownLogins.length > 0
        ? new Date(unknownLogins[0].timestamp).getTime()
        : 0;
    const precedingFailures =
      unknownLogins.length > 0
        ? failedLogins.filter((f) => {
            const ft = new Date(f.timestamp).getTime();
            const deltaMin = (earliestUnknownTs - ft) / 60000;
            return deltaMin >= 0 && deltaMin <= 180;
          })
        : [];

    if (precedingFailures.length >= 5 && unknownLogins.length > 0) {
      const evId1 = makeId("ev", seq++);
      const evId2 = makeId("ev", seq++);
      evidence.push(
        {
          id: evId1,
          tenantId,
          source: "auth_service",
          targetId: userId,
          summary: `${precedingFailures.length} failed sign-ins followed by login from unknown device`,
          timestamp: unknownLogins[0].timestamp,
          severity: "high",
          isStrongSource: true,
        },
        {
          id: evId2,
          tenantId,
          source: "account_service",
          targetId: userId,
          summary: `Password-guessing pattern on account ${userId}`,
          timestamp: unknownLogins[0].timestamp,
          severity: "high",
          isStrongSource: true,
        }
      );
      collectedUserEvidence.push(evId1, evId2);
      collectedSources.add("auth_service");
      collectedSources.add("account_service");
      shouldHold = true;
      shouldRevoke = true;
      alertTitle = alertTitle || "Password guessing succeeded";
      alertReason =
        alertReason ||
        `${precedingFailures.length} failed sign-ins for ${userId} followed by sign-in from an unknown device.`;
      ruleId = ruleId || "R-BRUTE-01";
    }

    // Check unknown device + risky action (A01, A04, A05, A08, A09, A10, A14)
    // Note: N13 (new laptop at night doing nothing else) & N02 (new phone answering customers) & N09 (small AED 150 refund) stay safe!
    if (unknownLogins.length > 0) {
      const loginEv = unknownLogins[0];
      const largeExportEvent = exports.find(
        (e) =>
          (e.recordCount ?? 0) >= 200 &&
          (e.exportKind !== "product" || isNightHour(e.timestamp))
      );
      const hasBankChange = bankChanges.length > 0;
      const hasPwChange = pwChanges.length > 0;
      const largePayment = payments.some((e) => (e.amountAed ?? 0) >= 5000);

      if (largeExportEvent || hasBankChange || hasPwChange || largePayment) {
        const authEvId = makeId("ev", seq++);
        evidence.push({
          id: authEvId,
          tenantId,
          source: "auth_service",
          targetId: userId,
          summary: `Sign-in from unknown device ${loginEv.deviceId ?? "unknown"} (${loginEv.ip ?? "external"})`,
          timestamp: loginEv.timestamp,
          severity: "high",
          isStrongSource: true,
        });
        collectedUserEvidence.push(authEvId);
        collectedSources.add("auth_service");
        shouldHold = true;
        shouldRevoke = true;

        if (largeExportEvent) {
          const ex = largeExportEvent;
          const evId = makeId("ev", seq++);
          evidence.push({
            id: evId,
            tenantId,
            source: "export_service",
            targetId: userId,
            summary: `Exported ${ex.recordCount} ${ex.exportKind ?? "customer"} records (usual: ${usualExport})`,
            timestamp: ex.timestamp,
            severity: "critical",
            isStrongSource: true,
          });
          collectedUserEvidence.push(evId);
          collectedSources.add("export_service");
          alertTitle = alertTitle || "Unknown device + unusual bulk export";
          alertReason =
            alertReason ||
            `${userId} signed in from an unknown device and exported ${ex.recordCount} records (usual: ${usualExport}).`;
          ruleId = ruleId || "R-ATO-EXPORT";
        }
        if (hasBankChange) {
          const evId = makeId("ev", seq++);
          evidence.push({
            id: evId,
            tenantId,
            source: "payment_service",
            targetId: userId,
            summary: `Payout bank account change attempted from unknown device`,
            timestamp: bankChanges[0].timestamp,
            severity: "critical",
            isStrongSource: true,
          });
          collectedUserEvidence.push(evId);
          collectedSources.add("payment_service");
          alertTitle = alertTitle || "Payout bank account changed from new device";
          alertReason =
            alertReason ||
            `${userId} changed the payout bank account shortly after signing in from an unknown device.`;
          ruleId = ruleId || "R-ATO-BANK";
        }
        if (hasPwChange) {
          const evId = makeId("ev", seq++);
          evidence.push({
            id: evId,
            tenantId,
            source: "account_service",
            targetId: userId,
            summary: `Password change attempted from unknown device`,
            timestamp: pwChanges[0].timestamp,
            severity: "high",
            isStrongSource: true,
          });
          collectedUserEvidence.push(evId);
          collectedSources.add("account_service");
          alertTitle = alertTitle || "Password change from new device";
          alertReason =
            alertReason ||
            `${userId}'s password was changed minutes after an unknown device sign-in.`;
          ruleId = ruleId || "R-ATO-PW";
        }
        if (largePayment) {
          const p = payments.find((e) => (e.amountAed ?? 0) >= 5000)!;
          const evId = makeId("ev", seq++);
          evidence.push({
            id: evId,
            tenantId,
            source: "payment_service",
            targetId: userId,
            summary: `Large payment of AED ${p.amountAed?.toLocaleString()} created from unknown device`,
            timestamp: p.timestamp,
            severity: "critical",
            isStrongSource: true,
          });
          collectedUserEvidence.push(evId);
          collectedSources.add("payment_service");
          alertTitle = alertTitle || "Large payment from new device";
          alertReason =
            alertReason ||
            `${userId} created a payment of AED ${p.amountAed?.toLocaleString()} from an unknown device.`;
          ruleId = ruleId || "R-ATO-PAY";
        }
      }
    }

    // Check known-device bulk customer export (A11) OR slow drip theft in small pieces (A12)
    // Ignore yearly stock/product catalog exports (N16) and month-end reports (N05)
    const customerOrUnknownExports = exports.filter(
      (e) => e.exportKind !== "product" && e.exportKind !== "report"
    );
    const singleLargeExport = customerOrUnknownExports.find(
      (e) => (e.recordCount ?? 0) >= Math.max(600, usualExport * 8)
    );
    const totalWindowExport = customerOrUnknownExports.reduce(
      (sum, e) => sum + (e.recordCount ?? 0),
      0
    );
    const slowDripExport =
      customerOrUnknownExports.length >= 4 &&
      totalWindowExport >= Math.max(500, usualExport * 8);

    if ((singleLargeExport || slowDripExport) && !shouldHold) {
      const evId = makeId("ev", seq++);
      evidence.push({
        id: evId,
        tenantId,
        source: "export_service",
        targetId: userId,
        summary: slowDripExport
          ? `Slow drip export: ${totalWindowExport} records across ${customerOrUnknownExports.length} batches (usual: ${usualExport})`
          : `Sudden bulk export of ${singleLargeExport!.recordCount} customer records (usual: ${usualExport})`,
        timestamp: lastTs,
        severity: "high",
        isStrongSource: true,
      });
      collectedUserEvidence.push(evId);
      collectedSources.add("export_service");
      shouldHold = true;
      alertTitle = slowDripExport
        ? "Slow data theft detected"
        : "Abnormal bulk customer export";
      alertReason = slowDripExport
        ? `${userId} exported ${totalWindowExport} records across ${customerOrUnknownExports.length} small batches (usual: ${usualExport}).`
        : `${userId} exported ${singleLargeExport!.recordCount} customer records (usual: ${usualExport}).`;
      ruleId = slowDripExport ? "R-EXFIL-DRIP" : "R-EXFIL-BULK";
    }

    if (shouldHold && collectedUserEvidence.length > 0) {
      alerts.push({
        id: makeId("al", seq++),
        tenantId,
        title: alertTitle,
        description: alertReason,
        severity: collectedSources.size >= 2 ? "critical" : "high",
        status: "open",
        targetId: userId,
        evidenceIds: collectedUserEvidence,
        createdAt: lastTs,
        source: "rules_engine",
        ruleId,
      });

      proposedActions.push({
        id: makeId("act", seq++),
        action: "hold_risky_actions",
        tenantId,
        targetId: userId,
        targetType: "user",
        evidenceIds: collectedUserEvidence,
        reason: alertReason,
        proposedBy: "rules_engine",
        createdAt: lastTs,
      });

      if (shouldRevoke && collectedSources.size >= 2) {
        proposedActions.push({
          id: makeId("act", seq++),
          action: "revoke_session",
          tenantId,
          targetId: userId,
          targetType: "user",
          evidenceIds: collectedUserEvidence,
          reason: alertReason,
          proposedBy: "rules_engine",
          createdAt: lastTs,
        });
      }
    }
  }

  return {
    evidence,
    alerts,
    proposedActions,
    injectionStringsFound,
  };
}

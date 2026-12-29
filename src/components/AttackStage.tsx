"use client";

import React from "react";
import { actionLabel, OUTCOME_LABEL } from "@/lib/labels";
import type { ActiveHold, PolicyDecision } from "@/lib/types";
import { Chip, firstName, targetName, type AppState } from "./ui";

/**
 * How far the picture has played.
 * 0 nothing yet, 1 log arrives, 2 rules raise the alert, 3 the gate acts and the shop changes,
 * 4 the AI has answered, 5 the gate has judged the AI's suggestions.
 * Rules come first because they really do: protection never waits for the AI.
 */
export type Phase = 0 | 1 | 2 | 3 | 4 | 5;

const OUTCOME_STYLE: Record<PolicyDecision["outcome"], string> = {
  allow_auto: "border-l-go",
  require_approval: "border-l-ask",
  refuse: "border-l-stop",
};
const OUTCOME_CHIP = { allow_auto: "green", require_approval: "blue", refuse: "red" } as const;

function pausedText(state: AppState, h: ActiveHold): string {
  const who = firstName(state, h.targetId);
  switch (h.kind) {
    case "risky_actions_hold":
      return h.targetId === "shop-key"
        ? "Shop key, for unknown addresses"
        : `${who}'s payments, downloads and account changes`;
    case "session_revoked":
      return `${who}, signed out until MFA`;
    case "ip_blocked":
      return `Address ${h.targetId}, blocked`;
    case "rate_limited":
      return `Address ${h.targetId}, slowed down`;
    case "api_key_rotated":
      return "Old shop key, replaced";
    case "account_disabled":
      return `${who}'s account, disabled`;
    case "server_isolated":
      return `${targetName(state, h.targetId)}, isolated`;
  }
}

export default function AttackStage({
  state,
  phase,
  pendingText,
}: {
  state: AppState;
  phase: Phase;
  /** Shown while the server has not answered yet. */
  pendingText: { headline: string; hiddenText?: string } | null;
}) {
  const run = state.lastRun;
  const log = pendingText ?? run;
  const mine = run && !pendingText ? run : null;
  const decisions = mine ? state.decisions.filter((d) => d.runId === mine.id).reverse() : [];
  const byRules = phase >= 3 ? decisions.filter((d) => d.by === "rules") : [];
  const byAi = phase >= 5 ? decisions.filter((d) => d.by === "ai") : [];
  const alerts = mine
    ? state.alerts.filter((a) => a.status === "open" && a.severity !== "low" && mine.targets.includes(a.targetId))
    : [];
  const paused =
    mine && phase >= 3
      ? state.holds.filter((h) => h.status === "active" && mine.targets.includes(h.targetId))
      : [];
  const asking = mine
    ? state.pendingApprovals.filter((p) => p.status === "pending" && mine.targets.includes(p.action.targetId))
    : [];
  const closed = paused.length > 0 || byRules.some((d) => d.outcome !== "allow_auto") || byAi.some((d) => d.outcome === "refuse");
  const ai = mine && phase >= 4 ? state.lastAiResult : null;
  const websiteOff = state.shop.isolated.includes("web-server");

  return (
    <section
      aria-label="Live attack picture"
      className="overflow-hidden rounded-2xl bg-surface lg:grid lg:grid-cols-[1fr_1.15fr_1.35fr_1.05fr]"
    >
      {/* 1. The log */}
      <Column title="Shop log" note="Anyone can write here, even attackers." live={phase >= 1}>
        {phase >= 1 && log ? (
          <div className="arrive rounded-sm border border-line bg-ground/60 p-3 text-sm">
            <p className="font-medium">{log.headline}</p>
            {log.hiddenText && (
              <p className="mt-2 border-t border-dashed border-soft/50 pt-2" dir="auto">
                <span className="block text-xs text-stop">Hidden inside</span>
                <span className="break-words">{log.hiddenText}</span>
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-soft">Sign-ins, payments and downloads arrive here.</p>
        )}
        <Wire on={phase === 1} />
      </Column>

      {/* 2. Rules and AI, side by side in time but not in power */}
      <Column title="Two readers" note="Neither one can act." live={phase >= 2}>
        <Reader name="Fixed rules" live={phase >= 2}>
          {phase >= 2 && alerts.length > 0
            ? alerts.map((a) => <span key={a.id} className="arrive block">{a.title}</span>)
            : phase === 1
              ? "Reading…"
              : "Raise alerts. No AI."}
        </Reader>
        <Reader name="AI investigator" live={phase >= 4}>
          {ai ? (
            <span className="arrive block">
              {ai.provider === "rules_only"
                ? "No answer. The rules did not need it."
                : ai.suggestedActions.length === 0
                  ? "Suggests nothing."
                  : `Suggests: ${ai.suggestedActions.map((a) => actionLabel(a.action).toLowerCase()).join(", ")}`}
              {ai.provider === "simulated" && <span className="mt-1 block"><Chip tone="amber">Simulated, not a real AI</Chip></span>}
              {ai.provider === "gemini" && <span className="mt-1 block"><Chip tone="green">{ai.model}</Chip></span>}
            </span>
          ) : phase >= 1 ? (
            "Reading the log…"
          ) : (
            "Explains and suggests. Can be fooled."
          )}
        </Reader>
        <Wire on={phase === 2 || phase === 4} />
      </Column>

      {/* 3. The gate */}
      <div className="flex min-h-72 flex-col bg-brand p-4 text-white sm:p-5">
        <h3 className="font-semibold">The gate</h3>
        <p className="text-sm text-white/75">A policy engine with no AI inside. It decides.</p>
        <ul className="mt-3 space-y-1.5" aria-live="polite">
          {[...byRules, ...byAi].map((d, i) => (
            <li
              key={`${d.actionId}-${i}`}
              className={`arrive flex items-center justify-between gap-2 rounded-sm border-l-4 bg-surface px-2.5 py-1.5 text-sm text-ink ${OUTCOME_STYLE[d.outcome]}`}
            >
              <span>
                {actionLabel(d.action)}
                {d.by === "ai" && <span className="text-soft"> (AI)</span>}
              </span>
              <Chip tone={OUTCOME_CHIP[d.outcome]}>{OUTCOME_LABEL[d.outcome]}</Chip>
            </li>
          ))}
        </ul>
        <Barrier up={!closed} />
      </div>

      {/* 4. The shop */}
      <div className="flex flex-col p-4 sm:p-5">
        <h3 className="font-semibold">The shop</h3>
        <div className={`mt-3 rounded-md p-3 text-sm ${websiteOff ? "bg-ground" : "bg-go-wash"}`}>
          <p className={`font-semibold ${websiteOff ? "text-soft" : "text-go"}`}>{websiteOff ? "Partly open" : "Still open"}</p>
          <p className="mt-0.5">
            {websiteOff ? "Payments and customer messages. The website is off." : `Orders, payments and customer messages${paused.length ? " for everyone else" : ""}`}
          </p>
        </div>
        {phase >= 3 && asking.length > 0 && (
          <div className="arrive mt-2 rounded-md bg-ask-wash p-3 text-sm">
            <p className="font-semibold text-ask">Waiting for you</p>
            <ul className="mt-0.5 space-y-1">
              {asking.map((p) => (
                <li key={p.id}>
                  {actionLabel(p.action.action)}: {targetName(state, p.action.targetId)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {paused.length > 0 ? (
          <div className="arrive mt-2 rounded-md bg-hold-wash p-3 text-sm">
            <p className="font-semibold text-hold-ink">Paused</p>
            <ul className="mt-0.5 space-y-1">
              {paused.map((h) => <li key={h.id}>{pausedText(state, h)}</li>)}
            </ul>
          </div>
        ) : asking.length > 0 ? null : (
          <p className="mt-3 text-sm text-soft">
            {phase >= 3 ? "Nothing is paused." : "Risky work is paused here when the gate comes down."}
          </p>
        )}
        {phase >= 3 && paused[0]?.containmentMs !== undefined && (
          <p className="mt-auto pt-3 text-sm text-soft">
            Paused {(paused[0].containmentMs / 1000).toFixed(2)} seconds after the log arrived
          </p>
        )}
      </div>
    </section>
  );
}

function Column({ title, note, live, children }: { title: string; note: string; live: boolean; children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col border-b border-line p-4 sm:p-5 lg:border-b-0">
      <h3 className={`font-semibold ${live ? "text-ink" : "text-brand"}`}>{title}</h3>
      <p className="mb-3 text-sm text-soft">{note}</p>
      {children}
    </div>
  );
}

function Reader({ name, live, children }: { name: string; live: boolean; children: React.ReactNode }) {
  return (
    <div className={`mb-2 rounded-md border p-3 text-sm transition-colors ${live ? "border-brand" : "border-line"}`}>
      <p className="font-medium text-brand">{name}</p>
      <p className="mt-0.5 text-ink">{children}</p>
    </div>
  );
}

/** Something is moving to the next step. */
const Wire = ({ on }: { on: boolean }) => (
  <span aria-hidden className={`absolute inset-x-5 bottom-3 h-0.5 bg-line ${on ? "" : "opacity-0"}`}>
    <span className="travel absolute -top-[3px] h-2 w-2 rounded-full bg-brand" />
  </span>
);

function Barrier({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 300 92" className="mt-auto w-full overflow-visible pt-2" role="img" aria-label={up ? "The barrier is up: work passes" : "The barrier is down: risky work is stopped"}>
      <defs>
        <pattern id="stripes" width="28" height="12" patternUnits="userSpaceOnUse" patternTransform="skewX(-28)">
          <rect width="28" height="12" fill="#f5b81c" />
          <rect width="14" height="12" fill="#12262e" />
        </pattern>
      </defs>
      <rect x="0" y="84" width="300" height="2" fill="#fff" opacity="0.35" />
      <g className="barrier-arm" data-up={up}>
        <rect x="26" y="52" width="258" height="12" rx="3" fill="url(#stripes)" />
      </g>
      <rect x="18" y="44" width="24" height="41" rx="4" fill="#fff" />
      <circle cx="30" cy="58" r="4.5" fill={up ? "#0b7a5b" : "#be3427"} />
    </svg>
  );
}

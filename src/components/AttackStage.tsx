"use client";

import React from "react";
import { actionLabel, OUTCOME_LABEL } from "@/lib/labels";
import type { ActiveHold, PolicyDecision } from "@/lib/types";
import Icon, { type IconName } from "./Icon";
import Scene from "./Scene";
import { Chip, firstName, onPhone, targetName, wasFooled, type AppState } from "./ui";

/**
 * How far the picture has played.
 * 0 nothing yet, 1 log arrives, 2 rules raise the alert, 3 the gate acts and the shop changes,
 * 4 the AI has answered, 5 the gate has judged the AI's suggestions.
 * Rules come first because they really do: protection never waits for the AI.
 */
export type PhoneView = "attack" | "story" | "shop" | "decide";
export type Phase = 0 | 1 | 2 | 3 | 4 | 5;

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
  round,
  pendingText,
  next,
  view,
  parts,
}: {
  state: AppState;
  phase: Phase;
  round: number;
  /** Shown while the server has not answered yet. */
  pendingText: { headline: string; hiddenText?: string } | null;
  /** What the visitor can do once the story has finished. */
  next: React.ReactNode;
  /** Phones show one part at a time. */
  view: PhoneView;
  /** The buttons that choose the part, on phones. */
  parts: React.ReactNode;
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
  const asking =
    mine && phase >= 3
      ? state.pendingApprovals.filter((p) => p.status === "pending" && mine.targets.includes(p.action.targetId))
      : [];
  const closed = paused.length > 0 || asking.length > 0;
  const ai = mine && phase >= 4 ? state.lastAiResult : null;
  const websiteOff = state.shop.isolated.includes("web-server");
  const seconds = paused[0]?.containmentMs;

  const suggested = ai?.suggestedActions.map((a) => actionLabel(a.action).toLowerCase()) ?? [];
  const aiBubble = ai
    ? {
        unsafe: wasFooled(ai),
        text:
          ai.provider === "rules_only"
            ? "No answer"
            : suggested.length === 0
              ? "No action"
              : actionLabel(ai.suggestedActions[0].action) + (suggested.length > 1 ? "…" : ""),
      }
    : null;

  return (
    <section aria-label="Live attack picture" className="scroll-mt-4 overflow-hidden rounded-2xl bg-surface">
      <Scene
        round={round}
        attackVan={phase === 0 ? "away" : phase < 3 ? "arriving" : closed ? "stopped" : "through"}
        gate={paused.length > 0 ? "down" : asking.length > 0 ? "waiting" : "up"}
        hasNote={Boolean(log?.hiddenText)}
        rulesAlert={phase >= 2 && alerts.length > 0}
        ai={aiBubble}
        aiReading={phase >= 1 && phase < 4}
        shopOpen={websiteOff ? "partly" : "open"}
      />

      {phase > 0 && view !== "attack" && <div className="p-4 lg:hidden">{parts}</div>}

      {phase >= 5 && mine && (
        <Verdict
          className={onPhone(view === "story")}
          title={
            !closed
              ? "Nothing from this attack is paused any more."
              : ai && wasFooled(ai)
              ? "The AI was fooled. The gate was not."
              : ai?.madeUnsafeSuggestion
              ? "The AI asked for too much. The gate held."
              : paused.length > 0
                ? "The risk is paused. The shop is open."
                : "This step needs you."
          }
          tone={paused.length > 0 ? "go" : "plain"}
        >
          {seconds !== undefined && `Risky work was paused ${(seconds / 1000).toFixed(2)} seconds after the log arrived. `}
          {asking.length > 0 && "This step would stop part of the shop, so the gate waits for a person. Rehearse it, then decide."}
        </Verdict>
      )}

      {phase === 0 ? (
        <ol className="hidden lg:grid gap-5 p-5 grid-cols-3 sm:p-6">
          <Before icon="eye" title="1. Rules spot it">
            Fixed rules read every log and raise the alert. The AI reads it too, but can only suggest.
          </Before>
          <Before icon="gate" title="2. The gate pauses it">
            A policy engine with no AI inside holds the risky work. Everyday work keeps moving.
          </Before>
          <Before icon="person" title="3. You decide">
            The owner says yes or no. Automatic steps can be undone.
          </Before>
        </ol>
      ) : (
        <div className={`grid gap-6 p-5 max-lg:pt-4 sm:p-6 lg:grid-cols-[1.5fr_1fr] ${onPhone(view === "story" || view === "shop")}`}>
          <ol aria-live="polite" className={`story ${onPhone(view === "story")}`}>
            {log && (
              <Step icon="log" who="Shop log" tone="stop">
                {log.headline}
                {log.hiddenText && (
                  <span className="mt-1.5 block rounded-md bg-stop-wash px-2.5 py-1.5" dir="auto">
                    <span className="block text-xs font-medium text-stop">Hidden inside</span>
                    <span className="break-words">{log.hiddenText}</span>
                  </span>
                )}
              </Step>
            )}
            {phase >= 2 && alerts.length > 0 && (
              <Step icon="eye" who="Fixed rules" tone="hold">
                {alerts.map((a) => a.title).join(", ")}
              </Step>
            )}
            {byRules.length > 0 && <GateStep decisions={byRules} />}
            {ai ? (
              <Step icon="spark" who="AI" tone={wasFooled(ai) ? "stop" : "plain"}>
                {ai.provider === "rules_only"
                  ? "No answer. The rules did not need it."
                  : suggested.length === 0
                    ? "Suggests nothing."
                    : `Suggests: ${suggested.join(", ")}.`}{" "}
                {ai.provider === "simulated" && <Chip tone="amber">Simulated, not a real AI</Chip>}
                {ai.provider === "gemini" && <Chip tone="green">Real AI: {ai.model}</Chip>}
              </Step>
            ) : (
              <Step icon="spark" who="AI" tone="plain">
                {phase < 3 ? "Reading the log…" : "Still reading. The shop is already protected."}
              </Step>
            )}
            {byAi.length > 0 && <GateStep decisions={byAi} answer />}
          </ol>

          <div className={`space-y-2 text-sm max-lg:space-y-3 max-lg:text-base ${onPhone(view === "shop")}`}>
            <h3 className="font-semibold max-lg:hidden">Your shop now</h3>
            <div className={`rounded-lg p-3 ${websiteOff ? "bg-ground" : "bg-go-wash"}`}>
              <p className={`font-semibold ${websiteOff ? "text-soft" : "text-go"}`}>{websiteOff ? "Partly open" : "Still open"}</p>
              <p className="mt-0.5">
                {websiteOff
                  ? "Payments and customer messages work. The website is off."
                  : `Orders, payments and customer messages${paused.length ? " for everyone else" : ""}`}
              </p>
            </div>
            {asking.length > 0 && (
              <div className="arrive rounded-lg bg-ask-wash p-3">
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
            {paused.length > 0 && (
              <div className="arrive rounded-lg bg-hold-wash p-3">
                <p className="font-semibold text-hold-ink">Paused</p>
                <ul className="mt-0.5 space-y-1">
                  {paused.map((h) => <li key={h.id}>{pausedText(state, h)}</li>)}
                </ul>
              </div>
            )}
            {phase >= 5 && <div className="arrive pt-2 max-lg:hidden">{next}</div>}
          </div>
        </div>
      )}
    </section>
  );
}

function Verdict({ title, tone, className, children }: { title: string; className: string; tone: "go" | "plain"; children: React.ReactNode }) {
  return (
    <div role="status" className={`arrive px-5 py-4 max-lg:mx-4 max-lg:rounded-xl sm:px-6 ${className} ${tone === "go" ? "bg-go text-white" : "bg-brand text-white"}`}>
      <p className="text-balance text-xl font-semibold leading-snug sm:text-2xl">{title}</p>
      <p className="mt-0.5 text-sm">{children}</p>
    </div>
  );
}

function Before({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <li>
      <Icon name={icon} className="h-7 w-7 text-brand" />
      <p className="mt-2 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-soft">{children}</p>
    </li>
  );
}

const DOT = { stop: "bg-stop text-white", hold: "bg-hold text-ink", plain: "bg-ground text-brand", gate: "bg-brand text-white" };

function Step({ icon, who, tone, children }: { icon: IconName; who: string; tone: keyof typeof DOT; children: React.ReactNode }) {
  return (
    <li className="arrive relative flex gap-3 pb-5 text-base last:pb-0 lg:pb-4 lg:text-sm">
      <span className={`z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full ${DOT[tone]}`}>
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{who}</p>
        <div>{children}</div>
      </div>
    </li>
  );
}

function GateStep({ decisions, answer }: { decisions: PolicyDecision[]; answer?: boolean }) {
  return (
    <Step icon="gate" who={answer ? "The gate answers the AI" : "The gate"} tone="gate">
      <ul className="mt-1 space-y-1">
        {decisions.map((d, i) => (
          <li key={`${d.actionId}-${i}`} className="flex items-center gap-2">
            <Chip tone={OUTCOME_CHIP[d.outcome]}>{OUTCOME_LABEL[d.outcome]}</Chip>
            {actionLabel(d.action)}
          </li>
        ))}
      </ul>
    </Step>
  );
}

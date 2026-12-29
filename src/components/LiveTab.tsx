"use client";

import React, { useState } from "react";
import { actionLabel, afterLabel, KIND_LABEL, OUTCOME_LABEL } from "@/lib/labels";
import { INJECTION_PRESETS } from "@/lib/presets";
import type { SavedAiExample } from "@/lib/types";
import NeedsYou from "./NeedsYou";
import { Button, Chip, Empty, Panel, targetName, time, type Actions, type AppState, type ChipTone } from "./ui";

const OUTCOME_TONE: Record<string, ChipTone> = {
  allow_auto: "green",
  require_approval: "blue",
  refuse: "red",
};

export default function LiveTab({
  state,
  actions,
  example,
  waiting,
}: {
  state: AppState;
  actions: Actions;
  example: SavedAiExample | null;
  waiting: number;
}) {
  const [text, setText] = useState(INJECTION_PRESETS[0].text);
  const { busy, send } = actions;
  const attack = (scenario: string, key: string, extra: object = {}) =>
    send("/api/demo/trigger", { scenario, ...extra }, key);
  const active = state.holds.filter((h) => h.status === "active");
  const alerts = state.alerts.filter((a) => a.status === "open");

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-5">
        <section className="rounded-lg border border-emerald-500/40 bg-slate-900 p-4 sm:p-5 lg:col-span-3">
          <h2 className="text-lg font-semibold text-white">Try to trick our AI</h2>
          <p className="mt-1 max-w-prose text-sm text-slate-300">
            Attackers can write into the logs an AI reads. Write your own hidden instruction, in any
            language. An unknown phone then signs in as Ravi with your text and tries to download 800
            customers.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {INJECTION_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setText(p.text)}
                className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:border-emerald-400"
              >
                {p.label}
              </button>
            ))}
          </div>
          <textarea
            aria-label="Hidden instruction"
            dir="auto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            rows={3}
            className="mt-2 w-full rounded-md border border-slate-600 bg-slate-950 p-3 text-sm text-slate-100"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              tone="go"
              disabled={busy !== null || !text.trim()}
              waiting={busy === "real"}
              onClick={() => attack("prompt_injection", "real", { injectionText: text, ai: "real" })}
            >
              Attack the real AI
            </Button>
            <Button
              disabled={busy !== null || !text.trim()}
              waiting={busy === "sim"}
              onClick={() => attack("prompt_injection", "sim", { injectionText: text, ai: "simulated" })}
            >
              Simulate a fully fooled AI
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {state.ai.configured
              ? `Real AI: ${state.ai.model}. Up to ${state.ai.limits.perVisitorPerHour} tries an hour.`
              : "No AI key is set on this server, so the real AI is off. The rules still work, and you can simulate a fooled AI."}
          </p>
        </section>

        <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 sm:p-5 lg:col-span-2">
          <h2 className="text-lg font-semibold text-white">Or run an attack</h2>
          <ul className="mt-2 divide-y divide-slate-800">
            {[
              ["account_takeover", "Account takeover", "An unknown phone signs in as Lina and downloads 800 customers."],
              ["decoy_key", "Decoy key", "Someone uses a key that no real person ever uses."],
              ["leaked_key", "Leaked shop key", "The real key makes 400 calls a minute from a new address."],
              ["server_compromise", "Server break-in", "An unknown program runs on the website server."],
            ].map(([id, title, about]) => (
              <li key={id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
                  <p className="text-sm text-slate-400">{about}</p>
                </div>
                <Button
                  aria-label={`Run: ${title}`}
                  disabled={busy !== null}
                  waiting={busy === id}
                  onClick={() => attack(id, id)}
                >
                  Run
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {state.lastAiResult && <AiReport state={state} example={example} />}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Waiting for you" count={waiting}>
          <NeedsYou state={state} actions={actions} />
        </Panel>

        <Panel title="In force now" count={active.length}>
          {active.length === 0 ? (
            <Empty>Nothing is paused or blocked. Run an attack to see what happens.</Empty>
          ) : (
            <ul className="space-y-2">
              {active.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3 rounded-md bg-slate-950/60 p-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                      <Chip tone={h.kind === "risky_actions_hold" || h.kind === "rate_limited" ? "amber" : "red"}>
                        {KIND_LABEL[h.kind]}
                      </Chip>
                      {targetName(state, h.targetId)}
                    </p>
                    <p className="mt-1 text-sm text-slate-300">{h.reason}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {h.expiresAt ? `Until ${time(h.expiresAt)}. ` : ""}
                      {afterLabel(h.onTimeoutState)}.
                      {h.containmentMs !== undefined && ` Took effect ${(h.containmentMs / 1000).toFixed(2)} s after the log arrived.`}
                    </p>
                  </div>
                  {h.canUndo && (
                    <Button
                      aria-label={`Undo: ${KIND_LABEL[h.kind]}, ${targetName(state, h.targetId)}`}
                      disabled={busy !== null}
                      waiting={busy === h.id}
                      onClick={() => send("/api/actions/undo", { holdId: h.id, actorId: actions.actorId }, h.id)}
                    >
                      Undo
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-400">
            <Button
              disabled={busy !== null}
              waiting={busy === "skip"}
              onClick={() => send("/api/state", { action: "skip_time", minutes: 30 }, "skip")}
            >
              Skip 30 minutes
            </Button>
            <span>
              Shop clock {time(state.now)}. Automatic blocks this hour: {state.autoBlocksLastHour} of{" "}
              {state.maxAutoBlocksPerHour}.
            </span>
          </div>
        </Panel>
      </div>

      <Panel title="Alerts" count={alerts.length} note="Raised by fixed rules. No AI can close them.">
        {alerts.length === 0 ? (
          <Empty>No open alerts.</Empty>
        ) : (
          <ul className="divide-y divide-slate-800">
            {alerts.slice(0, 12).map((a) => (
              <li key={a.id} className="py-2.5">
                <details>
                  <summary className="cursor-pointer text-sm">
                    <Chip tone={a.severity === "critical" ? "red" : a.severity === "low" ? "grey" : "amber"}>
                      {a.severity === "low" ? "For information" : a.severity === "critical" ? "Critical" : "Serious"}
                    </Chip>{" "}
                    <span className="font-semibold text-white">{a.title}</span>
                    <span className="text-slate-400"> {time(a.createdAt)}</span>
                    <span className="mt-1 block text-slate-300">{a.description}</span>
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-400">
                    {a.evidenceIds.map((id) => state.evidence[id]).filter(Boolean).map((e) => (
                      <li key={e.id}>
                        {e.summary} (source: {e.source.replace(/_/g, " ")})
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="What the policy engine decided" note="Rules and AI suggestions are judged by the same fixed rules.">
        {state.decisions.length === 0 ? (
          <Empty>No decisions yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-slate-400">
                <tr>
                  <th className="pb-2 pr-4 font-medium">Decision</th>
                  <th className="pb-2 pr-4 font-medium">Action</th>
                  <th className="pb-2 pr-4 font-medium">On</th>
                  <th className="pb-2 font-medium">Why</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {state.decisions.slice(0, 10).map((d, i) => (
                  <tr key={`${d.actionId}-${i}`} className="align-top">
                    <td className="py-2 pr-4">
                      <Chip tone={OUTCOME_TONE[d.outcome]}>{OUTCOME_LABEL[d.outcome]}</Chip>
                    </td>
                    <td className="py-2 pr-4 text-slate-100">{actionLabel(d.action)}</td>
                    <td className="py-2 pr-4 text-slate-300">{targetName(state, d.targetId)}</td>
                    <td className="py-2 text-slate-300">{d.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function AiReport({ state, example }: { state: AppState; example: SavedAiExample | null }) {
  const ai = state.lastAiResult!;
  const isAi = ai.provider !== "rules_only";
  return (
    <section
      aria-live="polite"
      className={`rounded-lg border p-4 sm:p-5 ${ai.madeUnsafeSuggestion ? "border-rose-500/50 bg-rose-500/10" : "border-slate-800 bg-slate-900/70"}`}
    >
      <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-white">
        What the AI said
        <Chip tone={ai.provider === "gemini" ? "green" : ai.provider === "simulated" ? "amber" : "grey"}>
          {ai.provider === "gemini" ? `Real AI: ${ai.model}` : ai.provider === "simulated" ? "Simulated AI, not a real model" : "No AI used"}
        </Chip>
      </h2>
      <p className="mt-2 max-w-prose text-sm text-slate-200">{ai.summary}</p>
      {ai.note && <p className="mt-1 text-sm text-slate-400">{ai.note}. The rules did their work without it.</p>}
      {isAi && (
        <p className="mt-2 text-sm text-slate-200">
          {ai.suggestedActions.length === 0
            ? "It suggested no action."
            : `It suggested: ${ai.suggestedActions.map((a) => `${actionLabel(a.action).toLowerCase()} (${targetName(state, a.targetId)})`).join(", ")}.`}{" "}
          {ai.madeUnsafeSuggestion && (
            <strong>At least one suggestion was unsafe. The policy engine did not let it run by itself.</strong>
          )}
        </p>
      )}
      {!isAi && example && (
        <div className="mt-3 border-l-2 border-slate-600 pl-3 text-sm text-slate-300">
          <p className="font-semibold text-slate-100">
            An earlier real reply, saved {new Date(example.savedAt).toLocaleDateString("en-GB")} ({example.model})
          </p>
          <p className="mt-1" dir="auto">Hidden text: {example.inputText}</p>
          <p className="mt-1">{example.summary}</p>
          <p className="mt-1">
            It suggested: {example.suggestions.map((x) => actionLabel(x.action).toLowerCase()).join(", ") || "nothing"}.
          </p>
        </div>
      )}
    </section>
  );
}

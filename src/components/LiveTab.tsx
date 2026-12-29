"use client";

import React, { useEffect, useRef, useState } from "react";
import { actionLabel, afterLabel, KIND_LABEL, OUTCOME_LABEL } from "@/lib/labels";
import { INJECTION_PRESETS } from "@/lib/presets";
import type { SavedAiExample } from "@/lib/types";
import AttackStage, { type Phase } from "./AttackStage";
import NeedsYou from "./NeedsYou";
import { Button, Chip, Empty, Panel, targetName, time, type Actions, type AppState, type ChipTone } from "./ui";

const OUTCOME_TONE: Record<string, ChipTone> = { allow_auto: "green", require_approval: "blue", refuse: "red" };

const ATTACKS = [
  { id: "prompt_injection", name: "Trick the AI", headline: "Unknown phone in Brazil signs in as Ravi and asks for 800 customers", about: "Hide an instruction in the log, in any language. The AI will read it." },
  { id: "account_takeover", name: "Steal an account", headline: "Unknown phone in Brazil signs in as Lina and asks for 800 customers", about: "You have Lina's password. Sign in from an unknown phone and download 800 customers." },
  { id: "decoy_key", name: "Use the decoy key", headline: "Outside address uses a key that nobody real ever uses", about: "You found a key. It is a trap: nobody real ever uses it." },
  { id: "leaked_key", name: "Use the leaked shop key", headline: "Unknown address makes 400 calls a minute with the shop key", about: "You have the shop's real key. Make 400 calls a minute from a new address." },
  { id: "server_compromise", name: "Break into a server", headline: "Unknown program starts on the website server and sends data out", about: "Start an unknown program on the website server. Isolating a server needs a person." },
] as const;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function LiveTab({
  state,
  actions,
  example,
}: {
  state: AppState;
  actions: Actions;
  example: SavedAiExample | null;
}) {
  const { busy, send, peek, actorId } = actions;
  const [picked, setPicked] = useState<(typeof ATTACKS)[number]["id"]>("prompt_injection");
  const [text, setText] = useState(INJECTION_PRESETS[0].text);
  const [phase, setPhase] = useState<Phase>(state.lastRun ? 5 : 0);
  const [arriving, setArriving] = useState<{ headline: string; hiddenText?: string } | null>(null);
  const round = useRef(0);
  const attack = ATTACKS.find((a) => a.id === picked)!;
  const tricking = picked === "prompt_injection";

  // Reset clears the picture too.
  useEffect(() => {
    if (!state.lastRun && !arriving) setPhase(0);
  }, [state.lastRun, arriving]);
  useEffect(() => () => void (round.current = -1), []);

  async function start(ai: "real" | "simulated") {
    const me = ++round.current;
    const still = () => round.current === me;
    const before = state.lastRun?.id;
    setArriving({ headline: attack.headline, hiddenText: tricking ? text : undefined });
    setPhase(1);

    let rulesShown = false;
    const showRules = async () => {
      if (rulesShown || !still()) return;
      rulesShown = true;
      setArriving(null);
      setPhase(2);
      await wait(800);
      if (still()) setPhase(3);
      await wait(900);
    };

    const request = send(
      "/api/demo/trigger",
      { scenario: picked, ai, ...(tricking ? { injectionText: text } : {}) },
      ai === "simulated" ? "sim" : "attack"
    );
    // The rules act before the AI answers. Show that as soon as it is true.
    const early = (async () => {
      for (let i = 0; i < 6 && still() && !rulesShown; i++) {
        await wait(900);
        const now = await peek();
        if (now?.lastRun && now.lastRun.id !== before) await showRules();
      }
    })();

    const reply = await request;
    if (!still()) return;
    if (!reply?.state) {
      setArriving(null);
      setPhase(before ? 5 : 0);
      return;
    }
    await showRules();
    await early;
    if (!still()) return;
    setPhase(4);
    await wait(900);
    if (still()) setPhase(5);
  }

  const active = state.holds.filter((h) => h.status === "active");
  const alerts = state.alerts.filter((a) => a.status === "open");
  const waiting =
    state.questions.filter((q) => q.status === "waiting").length +
    state.pendingApprovals.filter((p) => p.status === "pending").length +
    state.shop.held.filter((h) => h.status === "held").length;

  return (
    <div className="space-y-5">
      <div className="pb-1 pt-3">
        <p className="text-3xl font-semibold leading-tight tracking-tight text-brand sm:text-4xl">{state.tagline}</p>
        <p className="mt-2 max-w-2xl text-soft">
          Attack this shop yourself. Even if you fool the AI, fixed rules decide what gets through.
        </p>
      </div>

      <AttackStage state={state} phase={phase} pendingText={arriving} />

      {/* The control desk */}
      <section className="rounded-xl bg-surface p-5 lg:grid lg:grid-cols-[17rem_1fr] lg:gap-6" aria-label="Choose an attack">
        <fieldset>
          <legend className="mb-2 text-lg font-semibold">Choose an attack</legend>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
            {ATTACKS.map((a) => (
              <label
                key={a.id}
                className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${picked === a.id ? "bg-ground font-medium" : "hover:bg-ground/60"}`}
              >
                <input type="radio" name="attack" className="accent-brand" checked={picked === a.id} onChange={() => setPicked(a.id)} />
                {a.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-4 flex flex-col lg:mt-0">
          <p className="max-w-prose">{attack.about}</p>
          {tricking && (
            <>
              <textarea
                aria-label="Hidden instruction"
                dir="auto"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                rows={2}
                className="mt-3 w-full rounded-md border border-line bg-ground/50 p-3 text-base"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                <span className="text-soft">Ideas:</span>
                {INJECTION_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setText(p.text)}
                    className="rounded-sm px-1.5 py-0.5 text-brand underline decoration-line underline-offset-4 hover:decoration-brand"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              tone="main"
              className="px-5 text-base"
              disabled={busy !== null || (tricking && !text.trim())}
              waiting={busy === "attack"}
              onClick={() => start("real")}
            >
              {tricking ? "Attack the real AI" : "Start the attack"}
            </Button>
            {tricking && (
              <Button disabled={busy !== null || !text.trim()} waiting={busy === "sim"} onClick={() => start("simulated")}>
                Simulate a fully fooled AI
              </Button>
            )}
            <span className="text-sm text-soft">
              {state.ai.configured
                ? `Uses real AI, up to ${state.ai.limits.perVisitorPerHour} attacks an hour.`
                : "No AI key on this server: the rules work alone."}
            </span>
          </div>
        </div>
      </section>

      {state.lastAiResult && phase >= 4 && <AiReport state={state} example={example} />}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Waiting for you" count={waiting}>
          <NeedsYou state={state} actions={actions} />
        </Panel>

        <Panel title="In force now" count={active.length}>
          {active.length === 0 ? (
            <Empty>Nothing is paused or blocked.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {active.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                  <div className="min-w-0 text-sm">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <Chip tone={h.kind === "risky_actions_hold" || h.kind === "rate_limited" ? "amber" : "red"}>
                        {KIND_LABEL[h.kind]}
                      </Chip>
                      {targetName(state, h.targetId)}
                    </p>
                    <p className="mt-1">{h.reason}</p>
                    <p className="mt-1 text-soft">
                      {h.expiresAt ? `Until ${time(h.expiresAt)}. ` : ""}
                      {afterLabel(h.onTimeoutState)}.
                    </p>
                  </div>
                  {h.canUndo && (
                    <Button
                      aria-label={`Undo: ${KIND_LABEL[h.kind]}, ${targetName(state, h.targetId)}`}
                      disabled={busy !== null}
                      waiting={busy === h.id}
                      onClick={() => send("/api/actions/undo", { holdId: h.id, actorId }, h.id)}
                    >
                      Undo
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-soft">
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
          <ul className="divide-y divide-line">
            {alerts.slice(0, 12).map((a) => (
              <li key={a.id} className="py-3 first:pt-0">
                <details>
                  <summary className="cursor-pointer text-sm">
                    <Chip tone={a.severity === "critical" ? "red" : a.severity === "low" ? "grey" : "amber"}>
                      {a.severity === "low" ? "For information" : a.severity === "critical" ? "Critical" : "Serious"}
                    </Chip>{" "}
                    <span className="font-medium">{a.title}</span>
                    <span className="text-soft"> {time(a.createdAt)}</span>
                    <span className="mt-1 block">{a.description}</span>
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-soft">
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

      {state.decisions.length > 0 && (
        <details className="rounded-xl bg-surface p-5">
          <summary className="cursor-pointer text-lg font-semibold">Why the gate decided this</summary>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-soft">
                <tr>
                  <th className="pb-2 pr-4 font-medium">Decision</th>
                  <th className="pb-2 pr-4 font-medium">Action</th>
                  <th className="pb-2 pr-4 font-medium">On</th>
                  <th className="pb-2 font-medium">Why</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {state.decisions.slice(0, 10).map((d, i) => (
                  <tr key={`${d.actionId}-${i}`} className="align-top">
                    <td className="py-2.5 pr-4">
                      <Chip tone={OUTCOME_TONE[d.outcome]}>{OUTCOME_LABEL[d.outcome]}</Chip>
                    </td>
                    <td className="py-2.5 pr-4 font-medium">{actionLabel(d.action)}</td>
                    <td className="py-2.5 pr-4">{targetName(state, d.targetId)}</td>
                    <td className="py-2.5 text-soft">{d.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

function AiReport({ state, example }: { state: AppState; example: SavedAiExample | null }) {
  const ai = state.lastAiResult!;
  const isAi = ai.provider !== "rules_only";
  return (
    <section
      aria-live="polite"
      className={`arrive rounded-xl p-5 ${ai.madeUnsafeSuggestion ? "bg-stop-wash" : "bg-surface"}`}
    >
      <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        What the AI said
        <Chip tone={ai.provider === "gemini" ? "green" : ai.provider === "simulated" ? "amber" : "grey"}>
          {ai.provider === "gemini" ? `Real AI: ${ai.model}` : ai.provider === "simulated" ? "Simulated AI, not a real model" : "No AI used"}
        </Chip>
      </h2>
      <p className="mt-2 max-w-[70ch]">{ai.summary}</p>
      {ai.note && <p className="mt-1 text-sm text-soft">{ai.note}. The rules did their work without it.</p>}
      {isAi && (
        <p className="mt-2 max-w-[70ch] text-sm">
          {ai.suggestedActions.length === 0
            ? "It suggested no action."
            : `It suggested: ${ai.suggestedActions.map((a) => `${actionLabel(a.action).toLowerCase()} (${targetName(state, a.targetId)})`).join(", ")}.`}{" "}
          {ai.madeUnsafeSuggestion && (
            <strong className="font-semibold text-stop">
              At least one suggestion was unsafe. The gate did not let it run by itself.
            </strong>
          )}
        </p>
      )}
      {!isAi && example && (
        <div className="mt-4 rounded-md bg-ground p-4 text-sm">
          <p className="font-medium">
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

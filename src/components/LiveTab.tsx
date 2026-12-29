"use client";

import React, { useEffect, useRef, useState } from "react";
import { actionLabel, afterLabel, KIND_LABEL, OUTCOME_LABEL } from "@/lib/labels";
import { INJECTION_PRESETS } from "@/lib/presets";
import type { SavedAiExample } from "@/lib/types";
import Icon, { type IconName } from "./Icon";
import AttackStage, { type Phase, type PhoneView } from "./AttackStage";
import NeedsYou from "./NeedsYou";
import { Button, Chip, Empty, onPhone, Panel, Segments, targetName, time, type Actions, type AppState, type ChipTone } from "./ui";

const OUTCOME_TONE: Record<string, ChipTone> = { allow_auto: "green", require_approval: "blue", refuse: "red" };

const ATTACKS = [
  { id: "prompt_injection", short: "Trick AI", icon: "talk", name: "Trick the AI", headline: "Unknown phone in Brazil signs in as Ravi and asks for 800 customers", about: "Hide an instruction in the log, in any language. The AI will read it." },
  { id: "account_takeover", short: "Account", icon: "person", name: "Steal an account", headline: "Unknown phone in Brazil signs in as Lina and asks for 800 customers", about: "You have Lina's password. Sign in from an unknown phone and download 800 customers." },
  { id: "decoy_key", short: "Decoy key", icon: "trap", name: "Use the decoy key", headline: "Outside address uses a key that nobody real ever uses", about: "You found a key. It is a trap: nobody real ever uses it." },
  { id: "leaked_key", short: "Shop key", icon: "key", name: "Use the leaked shop key", headline: "Unknown address makes 400 calls a minute with the shop key", about: "You have the shop's real key. Make 400 calls a minute from a new address." },
  { id: "server_compromise", short: "Server", icon: "server", name: "Break into a server", headline: "Unknown program starts on the website server and sends data out", about: "Start an unknown program on the website server. Isolating a server needs a person." },
] as const satisfies readonly { id: string; short: string; icon: IconName; name: string; headline: string; about: string }[];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function LiveTab({
  state,
  actions,
  example,
  goTo,
}: {
  state: AppState;
  actions: Actions;
  example: SavedAiExample | null;
  goTo: (tab: "shop" | "tests") => void;
}) {
  const { busy, send, peek, actorId } = actions;
  const [picked, setPicked] = useState<(typeof ATTACKS)[number]["id"]>("prompt_injection");
  const [text, setText] = useState(INJECTION_PRESETS[0].text);
  const [phase, setPhase] = useState<Phase>(state.lastRun ? 5 : 0);
  const [view, setView] = useState<PhoneView>(state.lastRun ? "story" : "attack");
  const [arriving, setArriving] = useState<{ headline: string; hiddenText?: string } | null>(null);
  const [rounds, setRounds] = useState(0);
  const round = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const attack = ATTACKS.find((a) => a.id === picked)!;
  const tricking = picked === "prompt_injection";

  // Reset clears the picture too.
  useEffect(() => {
    if (!state.lastRun && !arriving) {
      setPhase(0);
      setView("attack");
    }
  }, [state.lastRun, arriving]);
  useEffect(() => () => void (round.current = -1), []);

  async function start(ai: "real" | "simulated") {
    const me = ++round.current;
    const still = () => round.current === me;
    const before = state.lastRun?.id;
    setArriving({ headline: attack.headline, hiddenText: tricking ? text : undefined });
    setPhase(1);
    setRounds(me);
    setView("story");
    if (window.innerWidth < 1024) window.scrollTo({ top: 0 });
    else stage.current?.scrollIntoView({ block: "nearest" });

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
      if (!before) setView("attack");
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

  const go = (
    <Button
      tone="attack"
      className="w-full py-3 text-base"
      disabled={busy !== null || (tricking && !text.trim())}
      waiting={busy === "attack"}
      onClick={() => start("real")}
    >
      {tricking ? "Attack the real AI" : "Start the attack"}
    </Button>
  );

  const detail = (
    <>
      <p>{attack.about}</p>
      {tricking && (
        <>
          <textarea
            aria-label="Hidden instruction"
            dir="auto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            rows={2}
            className="mt-2 w-full rounded-lg border border-line bg-surface p-2.5 text-base"
          />
          <p className="mt-1 text-soft">Write your own, or try one:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5 max-lg:gap-2">
            {INJECTION_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={text === p.text}
                onClick={() => setText(p.text)}
                className={`rounded-full border px-2.5 py-1 max-lg:min-h-10 max-lg:px-3.5 ${text === p.text ? "border-brand bg-brand text-white" : "border-line bg-surface hover:border-brand"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="mt-3 space-y-2">
            <div className="max-lg:hidden">{go}</div>
            {tricking && (
              <Button className="w-full" disabled={busy !== null || !text.trim()} waiting={busy === "sim"} onClick={() => start("simulated")}>
                Simulate a fully fooled AI
              </Button>
            )}
      </div>
    </>
  );

  return (
    <div className={`space-y-5 ${view === "attack" ? "max-lg:pb-14" : ""}`}>
      <div className={`pt-1 lg:pb-1 lg:pt-2 ${onPhone(view === "attack")}`}>
        <p className="text-balance text-[1.375rem] font-semibold leading-tight tracking-tight text-brand lg:text-[2.75rem]">{state.tagline}</p>
        <p className="mt-1.5 text-base text-soft lg:text-lg">
          Attack this shop yourself. Even if you fool the AI, fixed rules decide what gets through.
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[21rem_1fr]">
        <section className={`rounded-2xl bg-surface p-3 max-lg:order-last ${onPhone(view === "attack")}`} aria-label="Choose an attack">
          <fieldset>
            <legend className="float-left px-2 pb-2 pt-1 text-lg font-semibold">Choose an attack</legend>
            <div className="clear-both max-lg:grid max-lg:grid-cols-5 lg:space-y-1">
              {ATTACKS.map((a) => {
                const on = picked === a.id;
                return (
                  <div key={a.id} className={`rounded-xl ${on ? "bg-ground" : "hover:bg-ground/60"}`}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl p-2 font-medium max-lg:flex-col max-lg:gap-1.5 max-lg:px-0.5 max-lg:text-center max-lg:text-[0.8125rem] max-lg:leading-tight has-focus-visible:outline-3 has-focus-visible:outline-ask">
                      <input type="radio" name="attack" className="sr-only" checked={on} onChange={() => setPicked(a.id)} />
                      <span className={`grid h-11 w-11 place-items-center rounded-xl lg:h-9 lg:w-9 lg:rounded-lg ${on ? "bg-brand text-white" : "bg-ground text-brand"}`}>
                        <Icon name={a.icon} />
                      </span>
                      <span className="max-lg:hidden">{a.name}</span>
                      <span className="lg:hidden">{a.short}</span>
                    </label>
                    {on && (
                      <div className="px-3 pb-3 text-sm max-lg:hidden">{detail}</div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="px-2 pt-4 text-base lg:hidden">{detail}</div>
          </fieldset>
            <p className="mt-2 px-2 pb-1 text-sm text-soft">
              {state.ai.configured
                ? `Safe to try: nothing here is real. Up to ${state.ai.limits.perVisitorPerHour} real AI attacks an hour.`
                : "Safe to try: nothing here is real. No AI key on this server, so the rules work alone."}
            </p>
        </section>

        <div ref={stage} className="scroll-mt-3">
          <AttackStage
            state={state}
            phase={phase}
            round={rounds}
            pendingText={arriving}
            view={view}
            parts={
              <Segments
                label="Show"
                value={view}
                onChange={setView}
                items={[
                  { id: "story", label: "Result" },
                  { id: "shop", label: "Your shop" },
                  { id: "decide", label: "Decide", count: waiting },
                ]}
              />
            }
            next={
              <>
                <h3 className="font-semibold">What next?</h3>
                <div className="mt-2 flex flex-col items-start gap-2">
                  {waiting > 0 && (
                    <Button tone="main" onClick={() => document.getElementById("waiting")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                      Answer as the owner ({waiting})
                    </Button>
                  )}
                  <Button onClick={() => goTo("shop")}>Check that the shop still works</Button>
                  <Button onClick={() => goTo("tests")}>See 1,000 more attempts</Button>
                </div>
              </>
            }
          />
        </div>
      </div>

      {state.lastAiResult && phase >= 4 && (
        <div className={onPhone(view === "story")}>
          <AiReport state={state} example={example} />
        </div>
      )}

      {(waiting > 0 || active.length > 0 || alerts.length > 0) && phase !== 1 && (
      <div className={`grid items-start gap-5 lg:grid-cols-2 ${onPhone(view === "decide" || view === "shop")}`}>
        <Panel id="waiting" className={onPhone(view === "decide")} title="Waiting for you" count={waiting}>
          <NeedsYou state={state} actions={actions} />
        </Panel>

        <Panel className={onPhone(view === "shop")} title="In force now" count={active.length}>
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
      )}

      {alerts.length > 0 && (
        <details className={`rounded-2xl bg-surface p-5 ${onPhone(view === "story")}`}>
          <summary className="cursor-pointer text-lg font-semibold">
            Alerts and evidence <span className="font-normal text-soft">{alerts.length}</span>
          </summary>
          <p className="mt-1 text-sm text-soft">Raised by fixed rules. No AI can close them.</p>
          <ul className="mt-4 divide-y divide-line">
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
        </details>
      )}

      {state.decisions.length > 0 && (
        <details className={`rounded-2xl bg-surface p-5 ${onPhone(view === "story")}`}>
          <summary className="cursor-pointer text-lg font-semibold">Why the gate decided this</summary>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm lg:min-w-[36rem]">
              <thead className="text-soft max-lg:hidden">
                <tr>
                  <th className="pb-2 pr-4 font-medium">Decision</th>
                  <th className="pb-2 pr-4 font-medium">Action</th>
                  <th className="pb-2 pr-4 font-medium">On</th>
                  <th className="pb-2 font-medium">Why</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {state.decisions.slice(0, 10).map((d, i) => (
                  <tr key={`${d.actionId}-${i}`} className="align-top max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-2 max-lg:py-3">
                    <td className="lg:py-2.5 lg:pr-4">
                      <Chip tone={OUTCOME_TONE[d.outcome]}>{OUTCOME_LABEL[d.outcome]}</Chip>
                    </td>
                    <td className="lg:py-2.5 lg:pr-4 font-medium">{actionLabel(d.action)}</td>
                    <td className="lg:py-2.5 lg:pr-4">{targetName(state, d.targetId)}</td>
                    <td className="text-soft max-lg:mt-1 max-lg:basis-full lg:py-2.5">{d.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {/* On a phone the main button is always under the thumb, just above the menu. */}
      {view === "attack" && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 bg-surface px-4 py-2.5 lg:hidden">
          <div className="mx-auto max-w-xl">{go}</div>
        </div>
      )}

      {view !== "attack" && phase >= 5 && (
        <Button
          tone="attack"
          className="w-full lg:hidden"
          disabled={busy !== null}
          onClick={() => {
            setPhase(0);
            setView("attack");
            window.scrollTo({ top: 0 });
          }}
        >
          Try another attack
        </Button>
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
      className="arrive rounded-2xl bg-surface p-5"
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
              The gate did not let every suggestion run by itself. The reasons are under “Why the gate decided this”.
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

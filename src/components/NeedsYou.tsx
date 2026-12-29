"use client";

import React from "react";
import { actionLabel } from "@/lib/labels";
import { Avatar, Button, Empty, targetName, type Actions, type AppState } from "./ui";

/** Everything that waits for a person, most urgent first. */
export default function NeedsYou({ state, actions }: { state: AppState; actions: Actions }) {
  const { busy, send, actorId } = actions;
  const questions = state.questions.filter((q) => q.status === "waiting");
  const approvals = state.pendingApprovals.filter((p) => p.status === "pending");
  const held = state.shop.held.filter((h) => h.status === "held");
  const off = busy !== null;

  if (!questions.length && !approvals.length && !held.length)
    return <Empty>Nothing needs an answer. If you do not answer, holds simply stay in place.</Empty>;

  return (
    <ul className="space-y-2">
      {questions.map((q) => (
        <li key={q.id} className="rounded-xl bg-ground/70 p-4">
          <p className="flex items-center gap-2.5 font-semibold">
            <Avatar state={state} id={q.userId} className="h-8 w-8" />
            Was this really {targetName(state, q.userId).split(" ")[0]}?
          </p>
          <p className="mt-1 text-sm text-ink">{q.detail}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              className="max-lg:flex-auto"
              tone="go"
              disabled={off}
              waiting={busy === `${q.id}y`}
              onClick={() => send("/api/actions/question", { questionId: q.id, answer: "yes", actorId }, `${q.id}y`)}
            >
              Yes, lift the hold
            </Button>
            <Button
              className="max-lg:flex-auto"
              tone="stop"
              disabled={off}
              waiting={busy === `${q.id}n`}
              onClick={() => send("/api/actions/question", { questionId: q.id, answer: "no", actorId }, `${q.id}n`)}
            >
              No, it was not
            </Button>
          </div>
        </li>
      ))}

      {approvals.map((p) => {
        const needsRehearsal = p.action.action === "isolate_server";
        return (
          <li key={p.id} className="rounded-xl bg-ground/70 p-4">
            <p className="font-medium">
              {actionLabel(p.action.action)}: {targetName(state, p.action.targetId)}?
            </p>
            <p className="mt-1 text-sm text-ink">{p.action.reason}</p>
            <p className="mt-1 text-xs text-soft">{p.decision.reason}</p>
            {p.rehearsal && (
              <dl className="mt-2 grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-stop">Would stop</dt>
                <dd className="text-ink">{p.rehearsal.stops.join(", ")}</dd>
                <dt className="text-go">Keeps working</dt>
                <dd className="text-ink">{p.rehearsal.keepsWorking.join(", ")}</dd>
                <dt className="text-soft">People</dt>
                <dd className="text-ink">{p.rehearsal.affectedNow}</dd>
              </dl>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {needsRehearsal && (
                <Button
                  disabled={off}
                  waiting={busy === `${p.id}r`}
                  onClick={() => send("/api/actions/rehearse", { pendingId: p.id }, `${p.id}r`)}
                >
                  {p.rehearsal ? "Rehearse again" : "Rehearse first"}
                </Button>
              )}
              <Button
                className="max-lg:flex-auto"
                tone="go"
                disabled={off || (needsRehearsal && !p.rehearsal)}
                waiting={busy === `${p.id}a`}
                onClick={() => send("/api/actions/approve", { pendingId: p.id, decision: "approved", actorId }, `${p.id}a`)}
              >
                Approve
              </Button>
              <Button
                disabled={off}
                waiting={busy === `${p.id}d`}
                onClick={() => send("/api/actions/approve", { pendingId: p.id, decision: "denied", actorId }, `${p.id}d`)}
              >
                Deny
              </Button>
            </div>
          </li>
        );
      })}

      {held.map((h) => (
        <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ground/70 p-4">
          <p className="text-sm text-ink">
            <strong className="text-ink">{h.label}</strong> by {targetName(state, h.userId).split(" ")[0]} is on hold
          </p>
          <div className="flex gap-2">
            <Button
              disabled={off}
              waiting={busy === `${h.id}a`}
              onClick={() => send("/api/actions/held", { heldId: h.id, decision: "approved", actorId }, `${h.id}a`)}
            >
              Let it run
            </Button>
            <Button
              disabled={off}
              waiting={busy === `${h.id}d`}
              onClick={() => send("/api/actions/held", { heldId: h.id, decision: "denied", actorId }, `${h.id}d`)}
            >
              Deny
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

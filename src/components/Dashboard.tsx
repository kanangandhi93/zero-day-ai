"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { ROLE_LABEL } from "@/lib/labels";
import type { SavedAiExample, SuiteSummary } from "@/lib/types";
import AuditTab from "./AuditTab";
import LiveTab from "./LiveTab";
import ShopTab from "./ShopTab";
import TestsTab from "./TestsTab";
import { Button, type Actions, type AppState, type ServerReply } from "./ui";

const TABS = [
  { id: "live", label: "Attack demos" },
  { id: "shop", label: "Try the shop" },
  { id: "tests", label: "Test results" },
  { id: "audit", label: "Audit trail" },
] as const;

export default function Dashboard() {
  const [state, setState] = useState<AppState | null>(null);
  const [suite, setSuite] = useState<SuiteSummary | null>(null);
  const [example, setExample] = useState<SavedAiExample | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("live");
  const [actorId, setActorId] = useState("sara");
  const [busy, setBusy] = useState<string | null>("load");
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(async (path: string, body: object | null, key: string) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(
        path,
        body
          ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
          : undefined
      );
      const data = (await res.json()) as ServerReply;
      if (data.state) setState(data.state);
      if (data.suite) setSuite(data.suite);
      if ("savedExample" in data) setExample(data.savedExample ?? null);
      if (data.error) setError(data.error);
    } catch {
      setError("The server did not answer. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    void call("/api/state", null, "load");
  }, [call]);

  if (!state)
    return (
      <main className="mx-auto max-w-6xl px-4 py-16 text-slate-300">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button className="mt-4" onClick={() => call("/api/state", null, "load")}>
              Try again
            </Button>
          </>
        ) : (
          <p>Opening your copy of the shop…</p>
        )}
      </main>
    );

  const actions: Actions = { busy, actorId, send: call };
  const waiting =
    state.questions.filter((q) => q.status === "waiting").length +
    state.pendingApprovals.filter((p) => p.status === "pending").length +
    state.shop.held.filter((h) => h.status === "held").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 pb-5">
        <div className="max-w-lg">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <ShieldCheck className="h-6 w-6 text-emerald-400" aria-hidden />
            {state.appName}
          </h1>
          <p className="mt-1 text-slate-200">{state.tagline}</p>
          <p className="mt-0.5 text-sm text-slate-400">
            {state.subtitle} You have your own copy of an invented shop, so try anything.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-400">
            You are deciding as
            <select
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
              className="mt-1 block rounded-md border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm text-slate-100"
            >
              {state.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name.split(" ")[0]} ({ROLE_LABEL[p.role]})
                </option>
              ))}
            </select>
          </label>
          <Button
            tone={state.killSwitchActive ? "stop" : "plain"}
            disabled={busy !== null}
            waiting={busy === "kill"}
            onClick={() => call("/api/kill-switch", { active: !state.killSwitchActive, actorId }, "kill")}
          >
            {state.killSwitchActive ? "Turn automatic actions on" : "Pause automatic actions"}
          </Button>
          <Button
            disabled={busy !== null}
            waiting={busy === "reset"}
            onClick={() => call("/api/state", { action: "reset" }, "reset")}
          >
            Reset
          </Button>
        </div>
      </header>

      {state.killSwitchActive && (
        <p className="mb-4 rounded-md bg-rose-600/20 px-4 py-2.5 text-sm text-rose-100">
          Automatic actions are paused. Every new action waits for your approval. Holds already in place stay.
        </p>
      )}

      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-800" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => {
              setTab(t.id);
              if (t.id === "tests" && !suite) void call("/api/tests/run", {}, "tests");
            }}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              tab === t.id
                ? "border-emerald-400 text-white"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-100">
          {error}
        </p>
      )}

      {tab === "live" && <LiveTab state={state} actions={actions} example={example} waiting={waiting} />}
      {tab === "shop" && <ShopTab state={state} actions={actions} />}
      {tab === "tests" && <TestsTab suite={suite} state={state} actions={actions} />}
      {tab === "audit" && <AuditTab state={state} />}
    </div>
  );
}

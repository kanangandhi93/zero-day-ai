"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ROLE_LABEL } from "@/lib/labels";
import type { SavedAiExample, SuiteSummary } from "@/lib/types";
import AuditTab from "./AuditTab";
import Icon from "./Icon";
import LiveTab from "./LiveTab";
import ShopTab from "./ShopTab";
import TestsTab from "./TestsTab";
import { Avatar, Button, Count, Logo, type Actions, type AppState, type ServerReply } from "./ui";

const TABS = [
  { id: "live", label: "Attack it", short: "Attack", icon: "target" },
  { id: "shop", label: "Work in the shop", short: "Shop", icon: "shop" },
  { id: "tests", label: "Test results", short: "Tests", icon: "chart" },
  { id: "audit", label: "Audit trail", short: "Audit", icon: "list" },
] as const;

/** Grows with every change, and never goes back, not even after a reset. */
const ageOf = (s: AppState | null) => Number(s?.audit[0]?.id.replace("aud-", "") ?? -1);

export default function Dashboard() {
  const [state, setShown] = useState<AppState | null>(null);
  const newest = useRef<AppState | null>(null);
  /** Answers can arrive out of order. An older one must never replace a newer one. */
  const setState = useCallback((next: AppState) => {
    if (ageOf(next) < ageOf(newest.current)) return false;
    newest.current = next;
    setShown(next);
    return true;
  }, []);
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
      return data;
    } catch {
      setError("The server did not answer. Check your connection and try again.");
      return null;
    } finally {
      setBusy(null);
    }
  }, [setState]);

  const peek = useCallback(async () => {
    try {
      const data = (await (await fetch("/api/state")).json()) as ServerReply;
      return data.state && setState(data.state) ? data.state : null;
    } catch {
      return null; // the main request will report any problem
    }
  }, [setState]);

  useEffect(() => {
    void call("/api/state", null, "load");
  }, [call]);

  if (!state)
    return (
      <main className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-24">
        <Logo className="h-12 w-auto" />
        {error ? (
          <div>
            <p role="alert">{error}</p>
            <Button className="mt-3" onClick={() => call("/api/state", null, "load")}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="text-soft">Opening your copy of the shop…</p>
        )}
      </main>
    );

  const goTo = (id: (typeof TABS)[number]["id"]) => {
    setTab(id);
    window.scrollTo({ top: 0 });
    if (id === "tests" && !suite) void call("/api/tests/run", {}, "tests");
  };
  const waiting =
    state.questions.filter((q) => q.status === "waiting").length +
    state.pendingApprovals.filter((p) => p.status === "pending").length +
    state.shop.held.filter((h) => h.status === "held").length;
  const actions: Actions = { busy, actorId, send: call, peek };

  return (
    <div className="mx-auto max-w-xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:max-w-[78rem] lg:pb-16 sm:px-6">
      <header className="flex items-center gap-x-3 py-3 lg:gap-x-8 lg:py-4">
        <h1 className="flex items-center gap-2 whitespace-nowrap text-lg font-semibold text-brand lg:gap-2.5 lg:text-xl">
          <Logo className="h-8 w-auto" />
          {state.appName}
        </h1>
        <nav className="hidden gap-1 lg:flex" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => goTo(t.id)}
              className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
                tab === t.id ? "bg-brand text-white" : "text-soft hover:text-ink"
              }`}
            >
              <Icon name={t.icon} className="h-4.5 w-4.5" />
              {t.label}
              {t.id === "shop" && waiting > 0 && <Count n={waiting} />}
            </button>
          ))}
        </nav>
        <label className="ml-auto flex items-center gap-2 text-sm text-soft">
          <span className="max-lg:sr-only">Deciding as</span>
          <Avatar state={state} id={actorId} className="h-8 w-8 max-lg:hidden" />
          <select
            value={actorId}
            onChange={(e) => setActorId(e.target.value)}
            aria-label="You decide as"
            className="rounded-lg border border-line bg-surface px-2 py-1.5 text-base text-ink max-lg:min-h-11 max-lg:w-42 lg:text-sm"
          >
            {state.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name.split(" ")[0]} ({ROLE_LABEL[p.role]})
              </option>
            ))}
          </select>
        </label>
      </header>

      {state.killSwitchActive && (
        <p className="mb-4 rounded-md bg-stop px-4 py-2.5 text-sm text-white">
          Automatic actions are paused. Every new action waits for your approval. Holds already in place stay.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-md bg-hold-wash px-4 py-2.5 text-sm text-hold-ink">
          {error}
        </p>
      )}

      <main>
        {tab === "live" && <LiveTab state={state} actions={actions} example={example} goTo={goTo} />}
        {tab === "shop" && <ShopTab state={state} actions={actions} />}
        {tab === "tests" && <TestsTab suite={suite} state={state} actions={actions} />}
        {tab === "audit" && <AuditTab state={state} />}
      </main>

      {/* Phones: the menu sits where the thumb is. */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-xl grid-cols-4">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => goTo(t.id)}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] font-medium ${tab === t.id ? "text-brand" : "text-soft"}`}
            >
              <span className={`relative rounded-full px-4 py-1 ${tab === t.id ? "bg-brand text-white" : ""}`}>
                <Icon name={t.icon} />
                {t.id === "shop" && waiting > 0 && <span className="absolute -right-1 -top-1"><Count n={waiting} /></span>}
              </span>
              {t.short}
            </button>
          ))}
        </div>
      </nav>

      <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-soft">
        <p>All people, companies and data are invented. You have your own copy of the shop.</p>
        <div className="flex gap-2">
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
      </footer>
    </div>
  );
}

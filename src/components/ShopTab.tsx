"use client";

import React, { useState } from "react";
import type { ShopActivity } from "@/lib/types";
import NeedsYou from "./NeedsYou";
import { Button, Chip, Empty, Panel, countryName, targetName, time, type Actions, type AppState } from "./ui";

const field = "rounded-md border border-slate-600 bg-slate-950 px-2 py-1.5 text-sm text-slate-100";

export default function ShopTab({ state, actions }: { state: AppState; actions: Actions }) {
  const { busy, send } = actions;
  const [userId, setUserId] = useState("lina");
  const [place, setPlace] = useState("attacker");
  const [picked, setPicked] = useState<string | null>(null);
  const [amount, setAmount] = useState(150);
  const [records, setRecords] = useState(40);
  const [kind, setKind] = useState("customer");
  const [code, setCode] = useState("");
  const off = busy !== null;

  const sessions = state.shop.sessions;
  const session =
    sessions.find((x) => x.id === picked) ?? sessions.find((x) => x.status === "active") ?? sessions[0];
  const shop = (body: object, key: string) => send("/api/shop", body, key);
  const work = (op: string, extra: object = {}) =>
    session && shop({ do: "work", sessionId: session.id, op, ...extra }, op);

  const running = state.shop.activity.filter((a) => a.result === "done");
  const paused = state.shop.activity.filter((a) => a.result !== "done");

  return (
    <div className="space-y-5">
      {state.shop.isolated.length > 0 && (
        <p className="rounded-md bg-rose-600/20 px-4 py-2.5 text-sm text-rose-100">
          {state.shop.isolated.map((x) => targetName(state, x)).join(" and ")} isolated. Work that needs it is
          refused until someone undoes this under Attack demos.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Sign in" note="Play an employee or an attacker who has their password.">
          <div className="flex flex-wrap gap-2">
            <select aria-label="Who" className={field} value={userId} onChange={(e) => setUserId(e.target.value)}>
              {state.people.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select aria-label="From where" className={field} value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="own">Own device, at the office</option>
              <option value="new">New laptop, in the UAE</option>
              <option value="attacker">Unknown phone, in Brazil</option>
            </select>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              tone="go"
              disabled={off}
              waiting={busy === "in"}
              onClick={() => {
                setPicked(null);
                void shop({ do: "sign_in", userId, place }, "in");
              }}
            >
              Sign in
            </Button>
            <Button
              disabled={off}
              waiting={busy === "wrong"}
              onClick={() => shop({ do: "sign_in", userId, place, wrongPassword: true }, "wrong")}
            >
              Try a wrong password
            </Button>
          </div>

          {state.shop.mfa && (
            <div className="mt-4 rounded-md border border-sky-500/40 bg-sky-500/10 p-3">
              <p className="text-sm text-slate-100">
                <strong>{targetName(state, state.shop.mfa.userId).split(" ")[0]}&apos;s own phone shows {state.shop.mfa.code}.</strong>{" "}
                You see it here only because this is a demo. An attacker would not have this phone.
              </p>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setPicked(null);
                  void shop({ do: "mfa", code }, "mfa").then(() => setCode(""));
                }}
              >
                <input
                  aria-label="MFA code"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6 digits"
                  className={`${field} w-28`}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
                <Button type="submit" tone="go" disabled={off || code.length !== 6} waiting={busy === "mfa"}>
                  Enter code
                </Button>
              </form>
            </div>
          )}

          <h3 className="mt-4 text-sm font-semibold text-slate-200">Who is signed in</h3>
          <ul className="mt-1.5 space-y-1">
            {sessions.map((x) => (
              <li key={x.id}>
                <label className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm ${session?.id === x.id ? "bg-slate-800" : ""}`}>
                  <input type="radio" name="session" className="accent-emerald-400" checked={session?.id === x.id} onChange={() => setPicked(x.id)} />
                  <span className="flex-1 text-slate-200">
                    {targetName(state, x.userId).split(" ")[0]}, {x.isKnownDevice ? "known device" : "unknown device"}, {countryName(x.country)}
                  </span>
                  <Chip tone={x.status === "active" ? "green" : x.status === "revoked" ? "red" : "grey"}>
                    {x.status === "active" ? "Signed in" : x.status === "revoked" ? "Ended for safety" : "Signed out"}
                  </Chip>
                </label>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title={session ? `Work as ${targetName(state, session.userId).split(" ")[0]}` : "Work"}
          note={session ? `From ${session.isKnownDevice ? "a known" : "an unknown"} device in ${countryName(session.country)}.` : undefined}
        >
          <h3 className="text-sm font-semibold text-emerald-300">Normal work</h3>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <Button disabled={off || !session} waiting={busy === "view_orders"} onClick={() => work("view_orders")}>Look at orders</Button>
            <Button disabled={off || !session} waiting={busy === "answer_customer"} onClick={() => work("answer_customer")}>Answer a customer</Button>
          </div>
          <h3 className="mt-4 text-sm font-semibold text-amber-300">Risky work</h3>
          <div className="mt-1.5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm text-slate-300">
                AED{" "}
                <input type="number" min={1} max={1000000} className={`${field} w-28`} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
              </label>
              <Button disabled={off || !session || amount < 1} waiting={busy === "payment"} onClick={() => work("payment", { amountAed: Math.round(amount) })}>Pay</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Number of records" type="number" min={1} max={100000} className={`${field} w-28`} value={records} onChange={(e) => setRecords(Number(e.target.value))} />
              <select aria-label="Kind of records" className={field} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="customer">customer records</option>
                <option value="order">orders</option>
                <option value="report">report records</option>
                <option value="product">products</option>
              </select>
              <Button disabled={off || !session || records < 1} waiting={busy === "export"} onClick={() => work("export", { recordCount: Math.round(records), exportKind: kind })}>Download</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={off || !session} waiting={busy === "bank_change"} onClick={() => work("bank_change")}>Change bank account</Button>
              <Button disabled={off || !session} waiting={busy === "password_change"} onClick={() => work("password_change")}>Change password</Button>
            </div>
          </div>
        </Panel>
      </div>

      <section aria-label="What happened" className="grid overflow-hidden rounded-lg border border-slate-800 sm:grid-cols-2">
        <Lane title="Kept running" empty="Work that goes through appears here." rows={running} state={state} tone="go" />
        <Lane title="Paused or stopped" empty="Work that is held or refused appears here." rows={paused} state={state} tone="hold" />
      </section>

      <Panel title="Waiting for you">
        <NeedsYou state={state} actions={actions} />
      </Panel>
    </div>
  );
}

function Lane({
  title,
  empty,
  rows,
  state,
  tone,
}: {
  title: string;
  empty: string;
  rows: ShopActivity[];
  state: AppState;
  tone: "go" | "hold";
}) {
  return (
    <div className={`p-4 sm:p-5 ${tone === "go" ? "bg-emerald-950/50" : "border-t border-slate-800 bg-amber-950/30 sm:border-l sm:border-t-0"}`}>
      <h2 className={`text-lg font-bold ${tone === "go" ? "text-emerald-300" : "text-amber-300"}`}>{title}</h2>
      <div className="mt-2">
        {rows.length === 0 ? (
          <Empty>{empty}</Empty>
        ) : (
          <ul className="space-y-2">
            {rows.slice(0, 8).map((a) => (
              <li key={a.id} className="text-sm">
                <span className="font-semibold text-white">{a.label}</span>{" "}
                <span className="text-slate-300">
                  {a.userId ? targetName(state, a.userId).split(" ")[0] : a.ip}, {time(a.timestamp)}
                </span>
                {a.why && (
                  <span className="block text-slate-300">
                    {tone === "hold" && (a.result === "held" ? "On hold. " : "Refused. ")}
                    {a.why}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import type { ShopActivity } from "@/lib/types";
import Icon, { type IconName } from "./Icon";
import NeedsYou from "./NeedsYou";
import { Avatar, Button, Chip, countryName, Empty, field, onPhone, Panel, Segments, targetName, time, type Actions, type AppState } from "./ui";

const PLACES = [
  { id: "own", label: "Own device, at the office" },
  { id: "new", label: "New laptop, in the UAE" },
  { id: "attacker", label: "Unknown phone, in Brazil" },
];

const PICK = (on: boolean) =>
  `flex cursor-pointer items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-base max-lg:min-h-11 lg:text-sm has-focus-visible:outline-3 has-focus-visible:outline-ask ${
    on ? "border-brand bg-brand text-white" : "border-line hover:border-brand"
  }`;

export default function ShopTab({ state, actions }: { state: AppState; actions: Actions }) {
  const { busy, send } = actions;
  const [userId, setUserId] = useState("lina");
  const [place, setPlace] = useState("attacker");
  const [picked, setPicked] = useState<string | null>(null);
  const [amount, setAmount] = useState(150);
  const [records, setRecords] = useState(40);
  const [kind, setKind] = useState("customer");
  const [code, setCode] = useState("");
  const [view, setView] = useState<"in" | "work" | "decide">("in");
  const off = busy !== null;

  const sessions = state.shop.sessions;
  const session =
    sessions.find((x) => x.id === picked) ?? sessions.find((x) => x.status === "active") ?? sessions[0];
  const shop = (body: object, key: string) => send("/api/shop", body, key);
  const work = (op: string, extra: object = {}) =>
    session && shop({ do: "work", sessionId: session.id, op, ...extra }, op);

  const waiting =
    state.questions.filter((q) => q.status === "waiting").length +
    state.pendingApprovals.filter((p) => p.status === "pending").length +
    state.shop.held.filter((h) => h.status === "held").length;
  const running = state.shop.activity.filter((a) => a.result === "done");
  const paused = state.shop.activity.filter((a) => a.result !== "done");

  return (
    <div className="space-y-5">
      <div className="pt-1 lg:pb-1 lg:pt-2">
        <h2 className="text-2xl lg:text-3xl font-semibold leading-tight tracking-tight text-brand">Be an employee, or a thief with their password.</h2>
        <p className="mt-1.5 max-w-3xl text-base text-soft lg:text-lg">
          <span className="max-lg:hidden">Everyday work goes through. Risky work that looks wrong is paused. </span>Try this: sign in as Lina from Brazil,
          then download 800 customer records.
        </p>
      </div>
      {state.shop.isolated.length > 0 && (
        <p className="rounded-md bg-stop-wash px-4 py-2.5 text-sm text-stop">
          {state.shop.isolated.map((x) => targetName(state, x)).join(" and ")} isolated. Work that needs it is
          refused until someone undoes this under Attack it.
        </p>
      )}
      <Segments
        label="Show"
        value={view}
        onChange={setView}
        items={[
          { id: "in", label: "1. Sign in" },
          { id: "work", label: "2. Work" },
          { id: "decide", label: "3. Decide", count: waiting },
        ]}
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel className={onPhone(view === "in")} title="Sign in" note="Play an employee or an attacker who has their password.">
          <fieldset>
            <legend className="text-sm font-medium">Who</legend>
            <div className="mt-1.5 flex flex-wrap gap-2 lg:gap-1.5">
              {state.people.map((p) => (
                <label key={p.id} className={PICK(userId === p.id)}>
                  <input type="radio" name="who" className="sr-only" checked={userId === p.id} onChange={() => setUserId(p.id)} />
                  <Avatar state={state} id={p.id} className="h-7 w-7" />
                  {p.name.split(" ")[0]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-5 lg:mt-3">
            <legend className="text-sm font-medium">From where</legend>
            <div className="mt-1.5 flex flex-wrap gap-2 lg:gap-1.5">
              {PLACES.map((x) => (
                <label key={x.id} className={PICK(place === x.id)}>
                  <input type="radio" name="place" className="sr-only" checked={place === x.id} onChange={() => setPlace(x.id)} />
                  <span className="py-1 pl-1.5">{x.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-5 flex flex-wrap gap-2 lg:mt-3">
            <Button
              className="max-lg:flex-1"
              tone="go"
              disabled={off}
              waiting={busy === "in"}
              onClick={() => {
                setPicked(null);
                void shop({ do: "sign_in", userId, place }, "in").then((r) => {
                  if (r?.state && !r.error && !r.state.shop.mfa) {
                    setView("work");
                    window.scrollTo({ top: 0 });
                  }
                });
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
            <div className="mt-4 rounded-md bg-ask-wash p-3">
              <p className="text-sm text-ink">
                <strong>{targetName(state, state.shop.mfa.userId).split(" ")[0]}&apos;s own phone shows {state.shop.mfa.code}.</strong>{" "}
                You see it here only because this is a demo. An attacker would not have this phone.
              </p>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setPicked(null);
                  void shop({ do: "mfa", code }, "mfa").then((r) => {
                    setCode("");
                    if (r?.state && !r.error && !r.state.shop.mfa) {
                    setView("work");
                    window.scrollTo({ top: 0 });
                  }
                  });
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

          <h3 className="mt-6 text-sm font-medium lg:mt-4">Who is signed in</h3>
          <ul className="mt-1.5 space-y-1">
            {sessions.map((x) => (
              <li key={x.id}>
                <label className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm ${session?.id === x.id ? "bg-ground" : ""}`}>
                  <input type="radio" name="session" className="accent-brand" checked={session?.id === x.id} onChange={() => setPicked(x.id)} />
                  <Avatar state={state} id={x.userId} className="h-7 w-7" />
                  <span className="flex-1 text-ink">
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

        <div className={`space-y-5 ${onPhone(view !== "in")}`}>
        <Panel
          className={onPhone(view === "work")}
          title={session ? `Work as ${targetName(state, session.userId).split(" ")[0]}` : "Work"}
          note={session ? `From ${session.isKnownDevice ? "a known" : "an unknown"} device in ${countryName(session.country)}.` : undefined}
        >
          <h3 className="text-sm font-semibold text-go">Normal work</h3>
          <div className="mt-1.5 grid gap-2 lg:flex lg:flex-wrap">
            <Button disabled={off || !session} waiting={busy === "view_orders"} onClick={() => work("view_orders")}><Face icon="orders">Look at orders</Face></Button>
            <Button disabled={off || !session} waiting={busy === "answer_customer"} onClick={() => work("answer_customer")}><Face icon="talk">Answer a customer</Face></Button>
          </div>
          <h3 className="mt-6 text-sm font-semibold text-hold-ink lg:mt-4">Risky work</h3>
          <div className="mt-1.5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm text-ink max-lg:flex-1">
                AED
                <input type="number" min={1} max={1000000} className={`${field} w-28 max-lg:w-full`} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
              </label>
              <Button disabled={off || !session || amount < 1} waiting={busy === "payment"} onClick={() => work("payment", { amountAed: Math.round(amount) })}><Face icon="pay">Pay</Face></Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Number of records" type="number" min={1} max={100000} className={`${field} w-28`} value={records} onChange={(e) => setRecords(Number(e.target.value))} />
              <select aria-label="Kind of records" className={`${field} max-lg:flex-1`} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="customer">customer records</option>
                <option value="order">orders</option>
                <option value="report">report records</option>
                <option value="product">products</option>
              </select>
              <Button className="max-lg:w-full" disabled={off || !session || records < 1} waiting={busy === "export"} onClick={() => work("export", { recordCount: Math.round(records), exportKind: kind })}><Face icon="download">Download</Face></Button>
            </div>
            <div className="grid gap-2 lg:flex lg:flex-wrap">
              <Button disabled={off || !session} waiting={busy === "bank_change"} onClick={() => work("bank_change")}><Face icon="bank">Change bank account</Face></Button>
              <Button disabled={off || !session} waiting={busy === "password_change"} onClick={() => work("password_change")}><Face icon="lock">Change password</Face></Button>
            </div>
          </div>
        </Panel>
      <Panel className={onPhone(view === "decide")} title="Waiting for you">
        <NeedsYou state={state} actions={actions} />
      </Panel>
        </div>
      </div>

      <section aria-label="What happened" className={`grid overflow-hidden rounded-2xl ${onPhone(view === "work")} sm:grid-cols-[1fr_14px_1fr]`}>
        <Lane title="Kept running" empty="Work that goes through appears here." rows={running} state={state} tone="go" />
        {/* The barrier again, seen from above */}
        <div aria-hidden className="h-3 sm:h-auto" style={{ background: "repeating-linear-gradient(-28deg, #f5b81c 0 14px, #12262e 14px 28px)" }} />
        <Lane title="Paused or stopped" empty="Work that is held or refused appears here." rows={paused} state={state} tone="hold" />
      </section>
    </div>
  );
}

const Face = ({ icon, children }: { icon: IconName; children: React.ReactNode }) => (
  <span className="flex items-center gap-2">
    <Icon name={icon} className="h-4.5 w-4.5 text-brand" />
    {children}
  </span>
);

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
    <div className={`p-4 sm:p-5 ${tone === "go" ? "bg-go-wash" : "bg-hold-wash"}`}>
      <h2 className={`text-xl font-semibold ${tone === "go" ? "text-go" : "text-hold-ink"}`}>{title}</h2>
      <div className="mt-2">
        {rows.length === 0 ? (
          <Empty>{empty}</Empty>
        ) : (
          <ul className="space-y-2">
            {rows.slice(0, 8).map((a) => (
              <li key={a.id} className="text-sm">
                <span className="font-medium">{a.label}</span>{" "}
                <span className="text-ink">
                  {a.userId ? targetName(state, a.userId).split(" ")[0] : a.ip}, {time(a.timestamp)}
                </span>
                {a.why && (
                  <span className="block text-ink">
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

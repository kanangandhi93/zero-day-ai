"use client";

import React from "react";
import type { AppState } from "@/lib/server/visitor";
import type { SavedAiExample, SuiteSummary } from "@/lib/types";

export type { AppState };

/** Sends one change to the server. `busy` names the button that is waiting. */
export interface Actions {
  busy: string | null;
  actorId: string;
  send: (path: string, body: object, key: string) => Promise<void>;
}

export interface ServerReply {
  state?: AppState;
  suite?: SuiteSummary;
  savedExample?: SavedAiExample | null;
  error?: string;
}

const TONE = {
  plain: "border border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700",
  go: "bg-emerald-500 text-slate-950 hover:bg-emerald-400",
  warn: "bg-amber-400 text-slate-950 hover:bg-amber-300",
  stop: "bg-rose-600 text-white hover:bg-rose-500",
};

export function Button({
  tone = "plain",
  waiting,
  children,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: keyof typeof TONE;
  waiting?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${TONE[tone]} ${className}`}
    >
      {waiting ? "Working…" : children}
    </button>
  );
}

export function Panel({
  title,
  count,
  note,
  children,
}: {
  title: string;
  count?: number;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <h2 className="text-base font-semibold text-white">
        {title}
        {count ? <span className="ml-2 font-normal text-slate-400">{count}</span> : null}
      </h2>
      {note && <p className="mt-0.5 max-w-prose text-sm text-slate-400">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const CHIP = {
  green: "bg-emerald-500/15 text-emerald-300",
  amber: "bg-amber-500/15 text-amber-300",
  red: "bg-rose-500/15 text-rose-300",
  blue: "bg-sky-500/15 text-sky-300",
  grey: "bg-slate-700/60 text-slate-300",
};
export type ChipTone = keyof typeof CHIP;

export function Chip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${CHIP[tone]}`}>
      {children}
    </span>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="max-w-prose text-sm text-slate-400">{children}</p>
);

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Turns a target id into something a shop owner would say. */
export function targetName(state: AppState, id: string): string {
  const person = state.people.find((p) => p.id === id);
  if (person) return person.name;
  return (
    { "shop-key": "Shop API key", "web-server": "Website server", "payment-server": "Payment server", "backup-service": "Backup service" }[id] ?? id
  );
}

export const countryName = (code: string) =>
  ({ BR: "Brazil", UAE: "the UAE" })[code] ?? code;

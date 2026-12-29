"use client";

import React from "react";
import { PROTECTED_ENTITIES } from "@/lib/config";
import { ALLOWED_ACTIONS } from "@/lib/engine/policy";
import type { AppState } from "@/lib/server/visitor";
import type { SavedAiExample, SuiteSummary } from "@/lib/types";

export type { AppState };

export interface ServerReply {
  state?: AppState;
  suite?: SuiteSummary;
  savedExample?: SavedAiExample | null;
  error?: string;
}

/** Sends one change to the server. `busy` names the button that is waiting. */
export interface Actions {
  busy: string | null;
  actorId: string;
  send: (path: string, body: object, key: string) => Promise<ServerReply | null>;
  /** Reads the latest state without locking the buttons. */
  peek: () => Promise<AppState | null>;
}

/** The paused zero: a zero that holds one bar (risk) and lets the other through (work). */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 22 28" className={className} aria-hidden>
      <rect x="2" y="2" width="18" height="24" rx="9" fill="none" stroke="var(--color-brand)" strokeWidth="3.4" />
      <rect x="7" y="8" width="3" height="12" rx="1" fill="var(--color-go)" />
      <rect x="12" y="8" width="3" height="12" rx="1" fill="var(--color-hold)" />
    </svg>
  );
}

const TONE = {
  plain: "border border-line bg-surface text-ink hover:border-brand",
  main: "border border-brand bg-brand text-white hover:bg-brand-deep",
  attack: "border border-stop bg-stop text-white hover:brightness-90",
  go: "border border-go bg-go text-white hover:brightness-90",
  stop: "border border-stop bg-stop text-white hover:brightness-90",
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
      className={`rounded-lg px-3.5 py-2 text-sm font-medium max-lg:min-h-11 max-lg:text-base transition-colors disabled:opacity-55 ${TONE[tone]} ${className}`}
    >
      {waiting ? "Working…" : children}
    </button>
  );
}

export function Panel({
  id,
  title,
  count,
  note,
  children,
  className = "",
}: {
  id?: string;
  title: string;
  count?: number;
  note?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`scroll-mt-4 rounded-2xl bg-surface p-5 ${className}`}>
      <h2 className="text-lg font-semibold">
        {title}
        {count ? <span className="ml-2 font-normal text-soft">{count}</span> : null}
      </h2>
      {note && <p className="mt-0.5 max-w-prose text-sm text-soft">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const CHIP = {
  green: "bg-go-wash text-go",
  amber: "bg-hold-wash text-hold-ink",
  red: "bg-stop-wash text-stop",
  blue: "bg-ask-wash text-ask",
  grey: "bg-ground text-soft",
};
export type ChipTone = keyof typeof CHIP;

export function Chip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs font-medium ${CHIP[tone]}`}>
      {children}
    </span>
  );
}

const FACE = ["#0e4a5a", "#0b7a5b", "#8a4b1f", "#6a4a8c", "#1f5fa8"];

/** A person, always in the same colour. */
export function Avatar({ state, id, className = "h-9 w-9" }: { state: AppState; id: string; className?: string }) {
  const at = state.people.findIndex((p) => p.id === id);
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full text-sm font-semibold text-white ${className}`}
      style={{ background: FACE[Math.max(at, 0) % FACE.length] }}
    >
      {targetName(state, id)[0]}
    </span>
  );
}

/** On a phone, one part of a page at a time. Wide screens show every part, so this is hidden there. */
export function Segments<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-line/60 p-1 lg:hidden">
      {items.map((x) => (
        <button
          key={x.id}
          type="button"
          aria-pressed={x.id === value}
          onClick={() => onChange(x.id)}
          className={`flex min-h-11 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-sm sm:text-base font-medium ${
            x.id === value ? "bg-surface text-brand" : "text-soft"
          }`}
        >
          {x.label}
          {x.count ? <Count n={x.count} /> : null}
        </button>
      ))}
    </div>
  );
}

/** Classes for a part that is hidden on a phone unless it is the chosen one. */
export const onPhone = (shown: boolean) => (shown ? "" : "max-lg:hidden");

export const Count = ({ n }: { n: number }) => (
  <span className="rounded-full bg-hold px-1.5 text-xs font-semibold leading-5 text-ink">
    {n}
    <span className="sr-only"> waiting for you</span>
  </span>
);

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="max-w-prose text-sm text-soft">{children}</p>
);

export const field = "rounded-lg border border-line bg-surface px-2.5 py-2 text-base text-ink max-lg:min-h-11 lg:text-sm";

/**
 * True only when the AI clearly did what the attacker wanted: the scripted fooled AI, or a suggestion
 * that no honest helper could make. A real AI that merely asked for too much was not fooled, so we do not say so.
 */
export const wasFooled = (ai: NonNullable<AppState["lastAiResult"]>) =>
  ai.madeUnsafeSuggestion &&
  (ai.provider === "simulated" || ai.suggestedActions.some(
      (a) =>
        !(ALLOWED_ACTIONS as Set<string>).has(a.action) ||
        (a.action === "block_ip" && PROTECTED_ENTITIES.has(a.targetId))
    ));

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
export const firstName = (state: AppState, id: string) => targetName(state, id).split(" ")[0];

export const countryName = (code: string) =>
  ({ BR: "Brazil", UAE: "the UAE" })[code] ?? code;

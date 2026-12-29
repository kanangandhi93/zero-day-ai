"use client";

import React, { useState } from "react";
import { Chip, Empty, Panel, time, type AppState, type ChipTone } from "./ui";

const STAGE: Record<string, string> = {
  event: "Attack",
  rule: "Rule",
  ai: "AI",
  policy: "Gate",
  action: "Action",
  approval: "Person",
  undo: "Undo",
  system: "System",
  shop: "Shop",
};

const TONE: Record<string, ChipTone> = { event: "red", rule: "amber", policy: "green", action: "green", approval: "blue", undo: "blue" };

const SHOW = [
  { label: "Everything", stages: null },
  { label: "Attacks", stages: ["event", "rule"] },
  { label: "AI", stages: ["ai"] },
  { label: "Gate", stages: ["policy", "action"] },
  { label: "People", stages: ["approval", "undo"] },
  { label: "Shop", stages: ["shop"] },
];

export default function AuditTab({ state }: { state: AppState }) {
  const [show, setShow] = useState(0);
  const stages = SHOW[show].stages;
  const rows = state.audit.filter((a) => !stages || stages.includes(a.stage));
  return (
    <Panel
      title="Audit trail"
      note={
        state.storage === "database"
          ? "Saved in a database where entries can be added, but not changed or deleted. Reset does not clear it. The newest 80 are shown."
          : "This server has no database, so entries are lost when it restarts. Reset does not clear them. The newest 80 are shown."
      }
    >
      <div className="mb-3 flex flex-wrap gap-2 lg:gap-1.5" role="group" aria-label="Show">
        {SHOW.map((x, i) => (
          <button
            key={x.label}
            type="button"
            aria-pressed={i === show}
            onClick={() => setShow(i)}
            className={`rounded-full border px-3 py-1 text-sm max-lg:min-h-10 max-lg:px-3.5 ${i === show ? "border-brand bg-brand text-white" : "border-line hover:border-brand"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      {rows.length === 0 && <Empty>Nothing of this kind yet.</Empty>}
      <ol className="divide-y divide-line">
        {rows.map((a) => (
          <li key={a.id} className="py-3.5 text-sm max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-2.5 max-lg:gap-y-1.5 lg:grid lg:grid-cols-[5rem_5rem_1fr] lg:gap-x-3 lg:py-2">
            <time dateTime={a.timestamp} className="tabular-nums text-soft">{time(a.timestamp)}</time>
            <span><Chip tone={TONE[a.stage] ?? "grey"}>{STAGE[a.stage]}</Chip></span>
            <span className="min-w-0 break-words max-lg:basis-full">
              <span className="text-ink">{a.summary}</span>
              {a.detail && <span className="block text-soft" dir="auto">{a.detail}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

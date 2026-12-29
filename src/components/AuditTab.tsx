"use client";

import React from "react";
import { Panel, time, type AppState } from "./ui";

const STAGE: Record<string, string> = {
  event: "Attack",
  rule: "Rule",
  ai: "AI",
  policy: "Policy",
  action: "Action",
  approval: "Person",
  undo: "Undo",
  system: "System",
  shop: "Shop",
};

export default function AuditTab({ state }: { state: AppState }) {
  return (
    <Panel
      title="Audit trail"
      note={
        state.storage === "database"
          ? "Saved in a database where entries can be added, but not changed or deleted. Reset does not clear it. The newest 80 are shown."
          : "This server has no database, so entries are lost when it restarts. Reset does not clear them. The newest 80 are shown."
      }
    >
      <ol className="divide-y divide-slate-800">
        {state.audit.map((a) => (
          <li key={a.id} className="grid gap-x-3 py-2 text-sm sm:grid-cols-[5rem_4rem_1fr]">
            <time dateTime={a.timestamp} className="tabular-nums text-slate-400">{time(a.timestamp)}</time>
            <span className="text-slate-400">{STAGE[a.stage]}</span>
            <span className="min-w-0 break-words">
              <span className="text-slate-100">{a.summary}</span>
              {a.detail && <span className="block text-slate-400" dir="auto">{a.detail}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

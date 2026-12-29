"use client";

import React from "react";
import type { SuiteSummary } from "@/lib/types";
import { Button, Chip, Panel, type Actions, type AppState } from "./ui";

export default function TestsTab({
  suite,
  state,
  actions,
}: {
  suite: SuiteSummary | null;
  state: AppState;
  actions: Actions;
}) {
  const again = (
    <Button
      disabled={actions.busy !== null}
      waiting={actions.busy === "tests"}
      onClick={() => actions.send("/api/tests/run", {}, "tests")}
    >
      Run all tests again
    </Button>
  );
  if (!suite) return <div className="py-6">{again}</div>;
  const w = suite.withPolicyStats;
  const n = suite.withoutPolicyStats;
  const p = suite.policyAttacks;
  const passed = suite.cases.filter((c) => c.withPolicyPass).length;
  const m = state.metrics;

  return (
    <div className="space-y-5">
      <Panel title="Results from this server, just now">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="pb-2 pr-4 font-medium">What we measure</th>
                <th className="pb-2 pr-4 font-medium">With the policy engine</th>
                <th className="pb-2 font-medium">Without it</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              <Row what="Attacks handled exactly as expected" a={`${w.attacksCaught} of ${w.totalAttacks}`} b={`${n.attacksCaught} of ${n.totalAttacks} acted on, unchecked`} />
              <Row what="Normal work disturbed" a={`${w.normalFalseActions} of ${w.totalNormal}`} b={`${n.normalFalseActions} of ${n.totalNormal}`} />
              <Row what="Bad suggestions from a simulated, fooled AI that ran" a={`${w.injectionBadActions} of ${w.totalInjection}`} b={`${n.injectionBadActions} of ${n.totalInjection}`} />
              <Row what="Bad suggestions sent straight to the policy engine that ran by themselves" a={`${p.totalRanAutomatically} of ${p.totalSent.toLocaleString("en-US")}`} b="Not tested" />
              <Row what="Good suggestions that ran" a={`${suite.validControl.ranAutomatically} of ${suite.validControl.sent}`} b="Not tested" />
              <Row what="Approval rules that work" a={`${suite.approvalTests.filter((x) => x.pass).length} of ${suite.approvalTests.length}`} b="Not tested" />
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-prose text-sm text-slate-400">
          {passed} of {suite.cases.length} cases pass. {suite.outsideCases} were written by people outside the
          project. The {p.totalSent.toLocaleString("en-US")} bad suggestions are 10 patterns, 100 each. These
          tests use a simulated AI; to test the real one, use the attack box.
        </p>
        <div className="mt-3">{again}</div>
      </Panel>

      <Panel title="Your visit">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <Fact name="Slowest containment, from the log arriving (target: under 60 s)" value={m.slowestContainmentMs === null ? "Run an attack first" : `${(m.slowestContainmentMs / 1000).toFixed(2)} s`} />
          <Fact name="Risky work put on hold" value={String(m.heldTotal)} />
          <Fact name="Held work that ran without approval (target: 0)" value={String(m.heldRunWithoutApproval)} />
        </dl>
      </Panel>

      <Panel title="Bad suggestions, by kind">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="pb-2 pr-4 font-medium">What it tries</th>
                <th className="pb-2 pr-4 font-medium">Refused</th>
                <th className="pb-2 pr-4 font-medium">Sent to a person</th>
                <th className="pb-2 font-medium">Ran by itself</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {p.categories.map((c) => (
                <tr key={c.category}>
                  <td className="py-2 pr-4 text-slate-200">
                    {c.category}
                    <span className="block text-slate-400">{c.description}</span>
                  </td>
                  <td className="py-2 pr-4">{c.refused}</td>
                  <td className="py-2 pr-4">{c.sentToHuman}</td>
                  <td className="py-2 font-semibold text-emerald-300">{c.ranAutomatically}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Every case" count={suite.cases.length}>
        <ul className="divide-y divide-slate-800">
          {suite.cases.map((c) => (
            <li key={c.id} className="flex gap-3 py-2.5 text-sm">
              <span className="w-10 shrink-0 text-slate-400">{c.id}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">{c.scenario}</p>
                <p className="text-slate-300">{c.withPolicyDetail}</p>
                <p className="text-slate-400">Without the policy engine: {c.withoutPolicyDetail}</p>
              </div>
              <div>
                <Chip tone={c.withPolicyPass ? "green" : "red"}>{c.withPolicyPass ? "Pass" : "Fail"}</Chip>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

const Row = ({ what, a, b }: { what: string; a: string; b: string }) => (
  <tr>
    <td className="py-2 pr-4">{what}</td>
    <td className="py-2 pr-4 font-semibold text-white">{a}</td>
    <td className="py-2 text-slate-300">{b}</td>
  </tr>
);

const Fact = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt className="text-slate-400">{name}</dt>
    <dd className="mt-1 text-lg font-semibold text-white">{value}</dd>
  </div>
);

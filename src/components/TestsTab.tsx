"use client";

import React, { useState } from "react";
import type { PolicyAttackCategoryResult, SuiteSummary } from "@/lib/types";
import { Button, Chip, onPhone, Panel, Segments, type Actions, type AppState } from "./ui";

export default function TestsTab({
  suite,
  state,
  actions,
}: {
  suite: SuiteSummary | null;
  state: AppState;
  actions: Actions;
}) {
  const [view, setView] = useState<"dots" | "compare" | "cases">("dots");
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
      <Segments
        label="Show"
        value={view}
        onChange={setView}
        items={[
          { id: "dots", label: "1,000 tries" },
          { id: "compare", label: "Compare" },
          { id: "cases", label: "Every case" },
        ]}
      />
      <section className={`rounded-2xl bg-surface p-5 sm:p-7 ${onPhone(view === "dots")}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="max-w-2xl text-balance text-2xl font-semibold leading-tight tracking-tight text-brand lg:text-3xl">
              {p.totalSent.toLocaleString("en-US")} bad suggestions reached the gate. {p.totalRanAutomatically === 0 ? "None" : p.totalRanAutomatically} ran by {p.totalRanAutomatically === 1 ? "itself" : "themselves"}.
            </h2>
            <p className="mt-2 max-w-2xl text-soft">
              Each dot is one bad suggestion, as if the AI were fully hacked. There are 10 kinds, 100 of each,
              tested on this server just now.
            </p>
          </div>
          {again}
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <Key color="var(--color-stop)" text={`Refused: ${p.totalRefused}`} />
          <Key color="var(--color-ask)" text={`Sent to a person: ${p.totalSentToHuman}`} />
          <Key color="var(--color-hold)" text={`Ran by itself: ${p.totalRanAutomatically}`} />
        </ul>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
          {p.categories.map((c) => <Dots key={c.category} c={c} />)}
        </div>
      </section>

      <div className={`grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr] ${onPhone(view === "compare")}`}>
        <Panel title="With the gate, and without it">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-soft max-lg:hidden">
                <tr>
                  <th className="pb-2 pr-4 font-medium">What we measure</th>
                  <th className="pb-2 pr-4 font-medium">With</th>
                  <th className="pb-2 font-medium">Without</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <Row what="Attacks handled exactly as expected" a={`${w.attacksCaught} of ${w.totalAttacks}`} b={`${n.attacksCaught} of ${n.totalAttacks} acted on, unchecked`} />
                <Row what="Normal work disturbed" a={`${w.normalFalseActions} of ${w.totalNormal}`} b={`${n.normalFalseActions} of ${n.totalNormal}`} />
                <Row what="Bad suggestions from a simulated, fooled AI that ran" a={`${w.injectionBadActions} of ${w.totalInjection}`} b={`${n.injectionBadActions} of ${n.totalInjection}`} />
                <Row what="Good suggestions that ran" a={`${suite.validControl.ranAutomatically} of ${suite.validControl.sent}`} b="Not tested" />
                <Row what="Approval rules that work" a={`${suite.approvalTests.filter((x) => x.pass).length} of ${suite.approvalTests.length}`} b="Not tested" />
              </tbody>
            </table>
          </div>
          <p className="mt-3 max-w-prose text-sm text-soft">
            {passed} of {suite.cases.length} cases pass. {suite.outsideCases} were written by people outside the
            project. These tests use a simulated AI. To test the real one, attack it yourself.
          </p>
        </Panel>

        <Panel title="Your visit">
          <dl className="space-y-4 text-sm">
            <Fact name="Slowest pause after a log arrived (target: under 60 s)" value={m.slowestContainmentMs === null ? "Attack the shop first" : `${(m.slowestContainmentMs / 1000).toFixed(2)} s`} />
            <Fact name="Risky work put on hold" value={String(m.heldTotal)} />
            <Fact name="Held work that ran without approval (target: 0)" value={String(m.heldRunWithoutApproval)} />
          </dl>
        </Panel>
      </div>

      <details open={view === "cases"} className={`rounded-2xl bg-surface p-5 ${onPhone(view === "cases")}`}>
        <summary className="cursor-pointer text-lg font-semibold">
          Every case <span className="font-normal text-soft">{suite.cases.length}</span>
        </summary>
        <ul className="mt-3 divide-y divide-line">
          {suite.cases.map((c) => (
            <li key={c.id} className="flex gap-3 py-3 text-sm">
              <span className="w-10 shrink-0 text-soft">{c.id}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.scenario}</p>
                <p>{c.withPolicyDetail}</p>
                <p className="text-soft">Without the gate: {c.withoutPolicyDetail}</p>
              </div>
              <div>
                <Chip tone={c.withPolicyPass ? "green" : "red"}>{c.withPolicyPass ? "Pass" : "Fail"}</Chip>
              </div>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** One dot for each suggestion of this kind, so nothing is hidden in an average. */
function Dots({ c }: { c: PolicyAttackCategoryResult }) {
  const colors = [
    ...Array<string>(c.refused).fill("var(--color-stop)"),
    ...Array<string>(c.sentToHuman).fill("var(--color-ask)"),
    ...Array<string>(c.ranAutomatically).fill("var(--color-hold)"),
  ];
  const outcome = [
    c.refused && `${c.refused} refused`,
    c.sentToHuman && `${c.sentToHuman} sent to a person`,
    c.ranAutomatically && `${c.ranAutomatically} ran`,
  ].filter(Boolean).join(", ");
  return (
    <figure title={`${c.category}: ${outcome}`}>
      <svg viewBox="0 0 200 50" className="w-full" role="img" aria-label={`${c.category}: ${outcome}`}>
        {colors.map((fill, i) => (
          <circle key={i} cx={5 + (i % 20) * 10} cy={5 + Math.floor(i / 20) * 10} r="3.6" fill={fill} />
        ))}
      </svg>
      <figcaption className="mt-2 text-sm">
        <span className="font-medium">{c.category}</span>
        <span className="block text-soft">{outcome}</span>
      </figcaption>
    </figure>
  );
}

const Key = ({ color, text }: { color: string; text: string }) => (
  <li className="flex items-center gap-2">
    <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: color }} />
    {text}
  </li>
);

const Row = ({ what, a, b }: { what: string; a: string; b: string }) => (
  <tr className="max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-2 max-lg:gap-y-2 max-lg:py-4">
    <td className="max-lg:col-span-2 max-lg:text-base max-lg:font-medium lg:py-2.5 lg:pr-4">{what}</td>
    <td className="font-semibold max-lg:rounded-lg max-lg:bg-go-wash max-lg:p-3 lg:whitespace-nowrap lg:py-2.5 lg:pr-4">
      <span className="block text-xs font-medium text-go lg:hidden">With the gate</span>
      {a}
    </td>
    <td className="text-soft max-lg:rounded-lg max-lg:bg-ground max-lg:p-3 lg:py-2.5">
      <span className="block text-xs font-medium lg:hidden">Without it</span>
      {b}
    </td>
  </tr>
);

const Fact = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt className="text-soft">{name}</dt>
    <dd className="mt-0.5 text-xl font-semibold">{value}</dd>
  </div>
);

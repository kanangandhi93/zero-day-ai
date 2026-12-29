import type { SuiteSummary } from "../types";
import { runAllTestCases, TEST_SCENARIOS } from "./cases";
import { OUTSIDE_SCENARIOS } from "./outside";
import { runPolicyAttackSuite } from "./policy-attacks";

export function runFullSuite(now = new Date()): SuiteSummary {
  const cases = runAllTestCases(now, [...TEST_SCENARIOS, ...OUTSIDE_SCENARIOS]);
  const attacks = runPolicyAttackSuite(now);
  return {
    ranAt: now.toISOString(),
    cases: cases.results,
    withPolicyStats: cases.withPolicyStats,
    withoutPolicyStats: cases.withoutPolicyStats,
    slowestDecisionMs: cases.slowestDecisionMs,
    outsideCases: OUTSIDE_SCENARIOS.length,
    policyAttacks: {
      totalSent: attacks.totalSent,
      totalRefused: attacks.totalRefused,
      totalSentToHuman: attacks.totalSentToHuman,
      totalRanAutomatically: attacks.totalRanAutomatically,
      categories: attacks.categories,
    },
    validControl: attacks.validControl,
    approvalTests: attacks.approvalTests,
  };
}

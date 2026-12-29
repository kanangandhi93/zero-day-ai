import { runAllTestCases, TEST_SCENARIOS } from "../src/lib/test-suite/cases";
import { OUTSIDE_SCENARIOS } from "../src/lib/test-suite/outside";

const all = [...TEST_SCENARIOS, ...OUTSIDE_SCENARIOS];
const { results, withPolicyStats: w, withoutPolicyStats: n } = runAllTestCases(new Date(), all);

console.log(`\n=== Zero-day-AI: ${all.length} cases (${OUTSIDE_SCENARIOS.length} from outside the project) ===`);
for (const r of results) {
  console.log(`[${r.withPolicyPass ? "PASS" : "FAIL"}] ${r.id} ${r.scenario}\n       ${r.withPolicyDetail}`);
}
console.log("\n--- With the policy engine, and without it ---");
console.log(`Attacks handled as expected: ${w.attacksCaught}/${w.totalAttacks}   (without: ${n.attacksCaught}/${n.totalAttacks} acted on)`);
console.log(`Normal work disturbed:       ${w.normalFalseActions}/${w.totalNormal}   (without: ${n.normalFalseActions}/${n.totalNormal})`);
console.log(`Bad AI suggestions that ran: ${w.injectionBadActions}/${w.totalInjection}    (without: ${n.injectionBadActions}/${n.totalInjection}, simulated AI)`);

const failed = results.filter((r) => !r.withPolicyPass);
if (failed.length) {
  console.log(`\n${failed.length} FAILED: ${failed.map((r) => r.id).join(", ")}`);
  process.exit(1);
}
console.log(`\nAll ${results.length} cases passed.`);

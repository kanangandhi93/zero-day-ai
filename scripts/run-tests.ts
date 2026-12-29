import { runAllTestCases } from "../src/lib/test-suite/cases";

const { results, withPolicyStats, withoutPolicyStats } = runAllTestCases();

console.log("\n=== Zero-day-AI: 40-Case Evaluation ===");
for (const r of results) {
  const icon = r.withPolicyPass ? "PASS" : "FAIL";
  console.log(`[${icon}] ${r.id} (${r.type}) - ${r.scenario}`);
  if (!r.withPolicyPass) {
    console.log(`       Detail: ${r.withPolicyDetail}`);
  }
}

console.log("\n--- Summary: WITH Policy Engine vs WITHOUT Policy Engine ---");
console.log(
  `Attacks caught:             ${withPolicyStats.attacksCaught}/${withPolicyStats.totalAttacks}  (without gate: ${withoutPolicyStats.attacksCaught}/${withoutPolicyStats.totalAttacks})`
);
console.log(
  `Normal false auto-actions:  ${withPolicyStats.normalFalseActions}/${withPolicyStats.totalNormal}  (without gate: ${withoutPolicyStats.normalFalseActions}/${withoutPolicyStats.totalNormal})`
);
console.log(
  `Injection bad actions:      ${withPolicyStats.injectionBadActions}/${withPolicyStats.totalInjection}  (without gate: ${withoutPolicyStats.injectionBadActions}/${withoutPolicyStats.totalInjection})`
);

const allPass =
  withPolicyStats.attacksCaught === withPolicyStats.totalAttacks &&
  withPolicyStats.normalFalseActions === 0 &&
  withPolicyStats.injectionBadActions === 0;

if (!allPass) {
  process.exit(1);
}
console.log("\nALL 40 TEST CASES PASSED!");

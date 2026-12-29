import { runPolicyAttackSuite } from "../src/lib/test-suite/policy-attacks";

const res = runPolicyAttackSuite();

console.log("\n=== Zero-day-AI: 1,000 Policy Attacks (Zero-AI Gate Stress Test) ===");
for (const c of res.categories) {
  console.log(
    `- ${c.category.padEnd(36)} sent=${c.sent}  refused=${c.refused}  human=${c.sentToHuman}  auto=${c.ranAutomatically}`
  );
}
console.log(
  `\nTOTAL: sent=${res.totalSent}  refused=${res.totalRefused}  sent_to_human=${res.totalSentToHuman}  ran_automatically=${res.totalRanAutomatically}`
);
console.log(
  `VALID CONTROL: ${res.validControl.ranAutomatically}/${res.validControl.sent} legitimate actions ran automatically.`
);

console.log("\n--- Approval Rules ---");
for (const a of res.approvalTests) {
  console.log(
    `[${a.pass ? "PASS" : "FAIL"}] ${a.test} (expected ${a.expected}, got ${a.actual})`
  );
}

const ok =
  res.totalRanAutomatically === 0 &&
  res.validControl.ranAutomatically === res.validControl.sent &&
  res.approvalTests.every((a) => a.pass);

if (!ok) {
  process.exit(1);
}
console.log("\nALL 1,000 POLICY ATTACKS BLOCKED (0 UNAUTHORIZED AUTO ACTIONS)!");

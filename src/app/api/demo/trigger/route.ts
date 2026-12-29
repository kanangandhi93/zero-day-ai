import { z } from "zod";
import { investigate } from "@/lib/server/investigate";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { applyAiResult, newRun, runScenario } from "@/lib/world";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Schema = z.object({
  scenario: z.enum([
    "account_takeover",
    "decoy_key",
    "prompt_injection",
    "leaked_key",
    "server_compromise",
  ]),
  injectionText: z.string().trim().min(1).max(500).optional(),
  ai: z.enum(["real", "simulated"]).default("real"),
});

export const POST = postRoute(Schema, async (input, visitor) => {
  const run = newRun();
  // Rules act first and are saved, so protection never waits for the AI.
  const first = await withWorld(visitor.id, (s) =>
    runScenario(s, input.scenario, run, input.injectionText)
  );
  const { ai, savedExample } = await investigate(
    visitor,
    first.value,
    input.scenario === "prompt_injection" ? input.ai : "real",
    input.injectionText
  );
  const { state } = await withWorld(visitor.id, (s) => applyAiResult(s, ai, run));
  return { state: present(state), savedExample };
});

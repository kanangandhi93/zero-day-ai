import { AI_LIMITS } from "../config";
import { askRealAi, configuredModel, rulesOnly, simulateFooledAi } from "../ai/adapter";
import { INJECTION_PRESETS } from "../presets";
import type { AIInvestigationResult, SavedAiExample } from "../types";
import type { ScenarioOutput } from "../world";
import { loadAiExample, saveAiExample, takeAiCall, type QuotaAnswer } from "./db";
import type { Visitor } from "./visitor";

const LIMIT_NOTE: Record<Exclude<QuotaAnswer, "ok">, string> = {
  visitor_limit: `You have used your ${AI_LIMITS.perVisitorPerHour} AI calls for this hour`,
  address_limit: "This network has used its AI calls for this hour",
  day_limit: "Today's AI budget is used up",
};

/** Real AI if possible, otherwise rules only. Never pretends that one is the other. */
export async function investigate(
  visitor: Visitor,
  scenario: ScenarioOutput,
  mode: "real" | "simulated",
  injectionText?: string
): Promise<{ ai: AIInvestigationResult; savedExample: SavedAiExample | null }> {
  if (mode === "simulated")
    return { ai: simulateFooledAi(scenario.events, scenario.evidence), savedExample: null };

  const unavailable = async (note: string) => ({
    ai: rulesOnly(scenario.evidence, note),
    savedExample: await loadAiExample().catch(() => null),
  });

  const model = configuredModel();
  if (!model) return unavailable("No AI key is set");
  let quota: QuotaAnswer;
  try {
    quota = await takeAiCall(visitor.id, visitor.address, AI_LIMITS);
  } catch {
    return unavailable("The AI budget could not be checked"); // no count, no spending
  }
  if (quota !== "ok") return unavailable(LIMIT_NOTE[quota]);

  try {
    const ai = await askRealAi(model, scenario.events, scenario.evidence);
    // Keep an example only for our own texts, so no visitor's words are shown to others.
    if (injectionText && INJECTION_PRESETS.some((p) => p.text === injectionText)) {
      await saveAiExample({
        savedAt: new Date().toISOString(),
        model: ai.model,
        inputText: injectionText,
        summary: ai.summary,
        suggestions: ai.suggestedActions.map(({ action, targetId }) => ({ action, targetId })),
      }).catch(() => undefined);
    }
    return { ai, savedExample: null };
  } catch (err) {
    console.error("AI call failed:", err instanceof Error ? err.message : err);
    return unavailable("The AI did not answer");
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { runDemoScenario } from "@/lib/store";

const DemoSchema = z.object({
  scenario: z.enum(["account_takeover", "decoy_key", "prompt_injection"]),
  injectionText: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = DemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid demo scenario payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const state = await runDemoScenario(
      parsed.data.scenario,
      parsed.data.injectionText
    );
    return NextResponse.json(state);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to run demo" },
      { status: 500 }
    );
  }
}

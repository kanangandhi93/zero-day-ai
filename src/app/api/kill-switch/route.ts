import { NextResponse } from "next/server";
import { z } from "zod";
import { toggleKillSwitch } from "@/lib/store";

const KillSchema = z.object({
  active: z.boolean(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = KillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Expected { active: boolean }" }, { status: 400 });
  }
  return NextResponse.json(toggleKillSwitch(parsed.data.active));
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { undoHold } from "@/lib/store";

const UndoSchema = z.object({
  holdId: z.string().min(1),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = UndoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing holdId" }, { status: 400 });
  }
  const state = undoHold(parsed.data.holdId);
  if (!state) {
    return NextResponse.json({ error: "Hold not found" }, { status: 404 });
  }
  return NextResponse.json(state);
}

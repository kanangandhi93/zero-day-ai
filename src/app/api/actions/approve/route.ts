import { NextResponse } from "next/server";
import { z } from "zod";
import { resolvePendingApproval } from "@/lib/store";

const ApproveSchema = z.object({
  pendingId: z.string().min(1),
  decision: z.enum(["approved", "denied"]),
  approver: z.string().max(80).optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = ApproveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid approval payload" }, { status: 400 });
  }
  const state = resolvePendingApproval(
    parsed.data.pendingId,
    parsed.data.decision,
    parsed.data.approver
  );
  if (!state) {
    return NextResponse.json(
      { error: "Pending approval not found or already resolved" },
      { status: 404 }
    );
  }
  return NextResponse.json(state);
}

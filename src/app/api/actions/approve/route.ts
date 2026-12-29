import { z } from "zod";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { newRun, resolvePending } from "@/lib/world";

export const dynamic = "force-dynamic";

const Schema = z.object({
  pendingId: z.string().min(1).max(60),
  decision: z.enum(["approved", "denied"]),
  actorId: z.string().min(1).max(40),
});

export const POST = postRoute(Schema, async (input, visitor) => {
  const { state } = await withWorld(visitor.id, (s) => 
    resolvePending(s, input.pendingId, input.decision, input.actorId, newRun())
  );
  return { state: present(state) };
});

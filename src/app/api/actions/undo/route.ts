import { z } from "zod";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { undo } from "@/lib/world";

export const dynamic = "force-dynamic";

const Schema = z.object({
  holdId: z.string().min(1).max(60),
  actorId: z.string().min(1).max(40),
});

export const POST = postRoute(Schema, async (input, visitor) => {
  const { state } = await withWorld(visitor.id, (s) => undo(s, input.holdId, input.actorId));
  return { state: present(state) };
});

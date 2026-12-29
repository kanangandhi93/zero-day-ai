import { z } from "zod";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { rehearse } from "@/lib/world";

export const dynamic = "force-dynamic";

const Schema = z.object({
  pendingId: z.string().min(1).max(60),
});

export const POST = postRoute(Schema, async (input, visitor) => {
  const { state } = await withWorld(visitor.id, (s) => rehearse(s, input.pendingId));
  return { state: present(state) };
});

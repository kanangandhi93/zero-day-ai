import { z } from "zod";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { setKillSwitch } from "@/lib/world";

export const dynamic = "force-dynamic";

const Schema = z.object({
  active: z.boolean(),
  actorId: z.string().min(1).max(40),
});

export const POST = postRoute(Schema, async (input, visitor) => {
  const { state } = await withWorld(visitor.id, (s) => setKillSwitch(s, input.active, input.actorId));
  return { state: present(state) };
});

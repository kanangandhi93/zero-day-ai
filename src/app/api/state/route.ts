import { z } from "zod";
import { identify, postRoute, present, reply, withWorld } from "@/lib/server/visitor";
import { resetWorld, skipTime } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const visitor = identify(req);
  try {
    const { state } = await withWorld(visitor.id, () => undefined);
    return reply(visitor, { state: present(state) });
  } catch (err) {
    console.error(err);
    return reply(visitor, { error: "The shop could not be loaded. Please try again." }, 500);
  }
}

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reset") }),
  z.object({ action: z.literal("skip_time"), minutes: z.number().int().min(1).max(60) }),
]);

export const POST = postRoute(Schema, async (input, visitor) => {
  const { state } =
    input.action === "reset"
      ? await withWorld(visitor.id, () => undefined, resetWorld)
      : await withWorld(visitor.id, (s) => skipTime(s, input.minutes));
  return { state: present(state) };
});

import { runFullSuite } from "@/lib/test-suite/run";
import { identify, reply } from "@/lib/server/visitor";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return reply(identify(req), { suite: runFullSuite() });
}

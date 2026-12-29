import { z } from "zod";
import { SHOP_USERS } from "@/lib/config";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { newRun, shopRequest, signIn, signOut, verifyMfa, type UserId } from "@/lib/world";

export const dynamic = "force-dynamic";

const userId = z.enum(Object.keys(SHOP_USERS) as [UserId, ...UserId[]]);
const id = z.string().min(1).max(60);

const Schema = z.discriminatedUnion("do", [
  z.object({
    do: z.literal("sign_in"),
    userId,
    place: z.enum(["own", "new", "attacker"]),
    wrongPassword: z.boolean().optional(),
  }),
  z.object({ do: z.literal("mfa"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ do: z.literal("sign_out"), sessionId: id }),
  z.object({
    do: z.literal("work"),
    sessionId: id,
    op: z.enum(["payment", "export", "bank_change", "password_change", "view_orders", "answer_customer"]),
    amountAed: z.number().int().min(1).max(1_000_000).optional(),
    recordCount: z.number().int().min(1).max(100_000).optional(),
    exportKind: z.enum(["customer", "product", "order", "report"]).optional(),
  }),
]);

export const POST = postRoute(Schema, async (input, visitor) => {
  const run = newRun();
  const { state } = await withWorld(visitor.id, (s) => {
    if (input.do === "sign_in")
      signIn(s, input.userId, input.place, run, { wrongPassword: input.wrongPassword });
    else if (input.do === "mfa") verifyMfa(s, input.code, run);
    else if (input.do === "sign_out") signOut(s, input.sessionId);
    else
      shopRequest(
        s,
        input.sessionId,
        {
          op: input.op,
          amountAed: input.op === "payment" ? (input.amountAed ?? 150) : undefined,
          recordCount: input.op === "export" ? (input.recordCount ?? 40) : undefined,
          exportKind: input.exportKind,
        },
        run
      );
  });
  return { state: present(state) };
});

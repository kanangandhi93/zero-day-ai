import { z } from "zod";
import { postRoute, present, withWorld } from "@/lib/server/visitor";
import { answerQuestion, newRun } from "@/lib/world";

export const dynamic = "force-dynamic";

const Schema = z.object({
  questionId: z.string().min(1).max(60),
  answer: z.enum(["yes", "no"]),
  actorId: z.string().min(1).max(40),
});

export const POST = postRoute(Schema, async (input, visitor) => {
  const { state } = await withWorld(visitor.id, (s) => 
    answerQuestion(s, input.questionId, input.answer, input.actorId, newRun())
  );
  return { state: present(state) };
});

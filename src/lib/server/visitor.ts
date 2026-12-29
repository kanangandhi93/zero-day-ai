import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { AI_LIMITS } from "../config";
import { configuredModel } from "../ai/adapter";
import {
  createWorld,
  NotAllowed,
  publicView,
  tick,
  type PublicWorld,
  type WorldState,
} from "../world";
import { databaseConfigured, loadSession, saveSession } from "./db";

const COOKIE = "zd_visitor";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export interface Visitor {
  id: string;
  /** Hashed network address, used only for the AI limit. */
  address: string;
  isNew: boolean;
}

export function identify(req: Request): Visitor {
  const cookie = (req.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const valid = cookie && UUID.test(cookie);
  const ip =
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "local";
  return {
    id: valid ? cookie : randomUUID(),
    address: createHash("sha256").update(`zero-day:${ip}`).digest("hex").slice(0, 24),
    isNew: !valid,
  };
}

export type AppState = PublicWorld & {
  ai: { configured: boolean; model: string | null; limits: typeof AI_LIMITS };
  storage: "database" | "memory";
};

export function present(s: WorldState): AppState {
  const model = configuredModel();
  return {
    ...publicView(s),
    ai: { configured: model !== null, model: model?.name ?? null, limits: AI_LIMITS },
    storage: databaseConfigured() ? "database" : "memory",
  };
}

/**
 * Loads this visitor's shop, changes it, and saves it.
 * If two requests overlap, the later one starts again from the saved copy.
 */
export async function withWorld<T>(
  visitorId: string,
  change: (s: WorldState) => T,
  replaceWith?: (s: WorldState) => WorldState
): Promise<{ state: WorldState; value: T }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const loaded = await loadSession(visitorId);
    let state = loaded?.state.schema === 2 ? loaded.state : createWorld();
    const savedAudit = loaded?.state.schema === 2 ? state.auditSeq : 0;
    const before = JSON.stringify(state);
    if (replaceWith) state = replaceWith(state);
    tick(state);
    const value = change(state);
    if (loaded && JSON.stringify(state) === before) return { state, value };
    const newAudit = state.audit.filter((a) => a.seq > savedAudit);
    if (await saveSession(visitorId, loaded?.version ?? 0, state, newAudit)) return { state, value };
    await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
  }
  throw new Error("This shop is busy. Please try again.");
}

export function reply(visitor: Visitor, body: object, status = 200): NextResponse {
  const res = NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (visitor.isNew) {
    res.headers.append(
      "Set-Cookie",
      `${COOKIE}=${visitor.id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
    );
  }
  return res;
}

/** Shared handling for every POST route: read, check, run, and turn problems into clear answers. */
export function postRoute<S extends z.ZodTypeAny>(
  schema: S,
  handle: (input: z.output<S>, visitor: Visitor) => Promise<object>
) {
  return async (req: Request) => {
    const visitor = identify(req);
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(visitor, { error: "This request is not valid." }, 400);
    try {
      return reply(visitor, await handle(parsed.data, visitor));
    } catch (err) {
      if (err instanceof NotAllowed) return reply(visitor, { error: err.message }, 409);
      console.error(err);
      return reply(visitor, { error: "Something went wrong on our side. Please try again." }, 500);
    }
  };
}

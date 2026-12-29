import { APP_CONFIG } from "../config";
import type { LogEvent } from "../types";
import type { ScenarioDefinition } from "./cases";
import raw from "./outside-cases.json";

/**
 * The 10 cases written by people outside the project (X01 to X10).
 * Fill `outside-cases.json` only after the code freeze. See the README for the format.
 */
interface OutsideCase {
  id: string;
  type: "Attack" | "Normal";
  scenario: string;
  expected: string;
  /** Exact automatic actions, for example ["hold_risky_actions lina"]. */
  auto: string[];
  queued?: string[];
  events: (Omit<LogEvent, "id" | "tenantId" | "timestamp"> & { minutesFromStart: number })[];
}

export const OUTSIDE_SCENARIOS: ScenarioDefinition[] = (raw as OutsideCase[]).map((c) => ({
  id: c.id,
  type: c.type,
  scenario: c.scenario,
  expected: c.expected,
  auto: c.auto,
  queued: c.queued ?? [],
  buildEvents: (now) =>
    c.events.map(({ minutesFromStart, ...e }, i) => ({
      ...e,
      id: `${c.id}-${i}`,
      tenantId: APP_CONFIG.defaultTenantId,
      timestamp: new Date(now.getTime() + minutesFromStart * 60000).toISOString(),
    })),
}));

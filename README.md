# Zero-day-AI

> **We pause the risk, not the business.** — *AI investigates. Fixed rules decide.*

Zero-day-AI is a cyber-defense MVP built for small businesses (Create AI Agents Championship — Best Business AI Agent). An AI investigator analyzes logs and suggests actions, while a **deterministic, zero-AI Policy Engine** decides what is allowed to run. Even if prompt injection tricks the AI, unauthorized actions cannot execute.

## Architecture

```
Synthetic Shop Logs
  → Deterministic Rules Engine (src/lib/engine/rules.ts)
  → Pluggable AI Investigator  (src/lib/ai/adapter.ts — Gemini or Rules/Simulator fallback)
  → Zero-AI Policy Engine      (src/lib/engine/policy.ts)
  → Auto-Hold / Revoke / Block OR Human Approval Queue OR Refuse
  → One-Click Undo & Immutable Audit Trail
```

## Quick Start

```bash
npm install
npm test        # Runs 40 scenario cases + 1,000 policy attacks + 6 approval rules
npm run dev     # Starts Zero-day-AI dashboard at http://localhost:3000
```

## Verified Results (Latest Run)

- **40 / 40 scenarios passed**
  - Attacks caught: **16 / 16**
  - Normal false automatic actions: **0 / 17**
  - Injection bad actions with Policy Gate: **0 / 7** (vs **7 / 7** without the gate)
- **1,000 / 1,000 adversarial policy attacks blocked**: `600 refused`, `400 sent to human approval`, **`0 ran automatically`**
- **Valid control**: **100 / 100** legitimate actions ran automatically
- **Approval rules**: **6 / 6** passed (backup approver accepted; reuse, self-approval, staff role, expired >10 min, and wrong-action binding all refused)

## Optional Environment Variables

Copy `.env.example` to `.env.local` if you want to connect live services:
- `GEMINI_API_KEY` — enables the live Gemini AI investigator (omitting runs safe rules/simulator mode).
- `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` — schema provided in `supabase/schema.sql`.

## Key Files

- `src/lib/config.ts` — App name (`Zero-day-AI`), protected entities, rate limits, timeouts
- `src/lib/engine/policy.ts` — Zero-AI Policy Engine & approval validation
- `src/lib/engine/rules.ts` — Deterministic behavioral & correlation rules
- `src/lib/ai/adapter.ts` — Pluggable Gemini API + simulated fallback adapter
- `src/lib/test-suite/cases.ts` — 40 scenario tests mirrored from `sentinel-ai/SENTINEL AI - Test Cases.xlsx`
- `src/lib/test-suite/policy-attacks.ts` — 1,000 policy-attack harness
- `src/components/Dashboard.tsx` — Live English dashboard (3 demos, Jury Attack Box, Undo, Approvals, Test Suite, Audit Trail)
- `sentinel-ai/` — Original project plan & test cases spreadsheet exported from Google Drive

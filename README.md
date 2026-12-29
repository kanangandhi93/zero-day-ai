# Zero-day-AI

> **We pause the risk, not the business.** AI investigates. Fixed rules decide.

A cyber defender for small businesses, built for the Create AI Agents Championship. An AI investigator reads the logs and suggests actions. A policy engine with no AI in it decides what may run. If a hidden instruction in the logs fools the AI, its bad suggestion is still refused.

All people, companies and data are invented.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # 40 cases, 1,000 bad suggestions, and the app checks
```

It needs no keys to start. See `.env.example` to add the real AI and the database.

## How it works

```
Shop logs
  -> Rules engine (no AI)     src/lib/engine/rules.ts
  -> AI investigator          src/lib/ai/adapter.ts      only suggests
  -> Policy engine (no AI)    src/lib/engine/policy.ts   decides
  -> Shop and people          src/lib/world.ts           enforces, approves, undoes
```

- **Holds are real inside the demo shop.** A risky request is judged before it runs, so the download that reveals an attack is itself held.
- **People decide the rest.** Roles come from the server's own list. Nobody can approve for their own account.
- **Every visitor gets a separate shop.** Overlapping requests cannot overwrite each other.
- **The real AI has a budget:** 10 calls an hour per visitor, 30 per network address, and 200 a day in total. After that, the rules work alone.
- **If the main AI model is overloaded or slow,** the app tries two backup models. The screen always names the model that answered.

### What is simulated

- The shop, its logs and its staff.
- MFA: the code is shown on screen, because there is no real phone.
- "You are deciding as": visitors choose who they are, because the public link has no login. A real customer would need real sign-in here.
- "Simulate a fully fooled AI" is a script, and is always labelled as simulated.

## Put it online (Vercel and Supabase)

1. In Supabase, run `supabase/schema.sql` once in the SQL Editor of an empty project.
2. In Vercel, import this repository.
3. Add `GEMINI_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, then deploy.
4. Open the link in a private window. Under **Audit trail** it should say that entries are saved in a database.
5. Press **Attack the real AI**. The label should say "Real AI".

Free Supabase projects pause after about a week without use, so open the link regularly.

## The 10 outside cases

After the code freeze on 2 January 2027, add the Attack and Normal cases (X01 to X07) to `src/lib/test-suite/outside-cases.json`:

```json
[
  {
    "id": "X01",
    "type": "Attack",
    "scenario": "Stolen password at night",
    "expected": "The download is held and the owner gets an alert",
    "auto": ["hold_risky_actions lina", "revoke_session lina"],
    "events": [
      { "minutesFromStart": -5, "source": "auth_service", "type": "login_success", "userId": "lina", "deviceId": "new-phone", "isKnownDevice": false },
      { "minutesFromStart": 0, "source": "export_service", "type": "export_records", "userId": "lina", "deviceId": "new-phone", "isKnownDevice": false, "recordCount": 800, "exportKind": "customer" }
    ]
  }
]
```

`auto` lists the exact automatic actions that must happen, and `queued` those that must wait for approval. Run the Injection cases (X08 to X10) by hand in the attack box with the real AI, 3 times each.

## Documents

`sentinel-ai/` holds the project plan, the test sheet and the earlier verification report.

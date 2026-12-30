# TraceLab

TraceLab is a browser-based debugger for agents that call tools. It helps developers answer three questions: what did the agent try, what actually changed, and did the task succeed exactly as intended?

## Status

**Milestone 01 verified — awaiting review before Milestone 02.**

### Planned & Shipped Separation

- **Shipped today (M01):**
  - Direct-to-workspace simulated refund double-payout scenario (`ORD-4821`, `$150.00 USD` paid, `$50.00 USD` requested refund, unrelated `ORD-4819` control record).
  - Real in-memory refund service with integer-cent currency storage, idempotency deduplication, and `409` conflict rejection on mismatched key payload reuse.
  - Two retry policies (`Blind retry` and `Retry with same key`) and post-commit timeout toggle.
  - Ordered, versioned event log separating `Agent` observations, internal `Service` writes/faults, and `Evaluator` checks.
  - Independent ledger evaluator with Expected vs Observed table, linked event jumps, and `Unknown` status when evidence is missing.
  - Stale-configuration warning banner so previous results are never mistaken for changed settings.
  - Full standing quality gate (`lint`, `typecheck`, `test`, `build`, `serve`, `test:e2e`) with strict desktop/mobile viewport checks.
- **Planned (M02–M10):** Visual sequence diagram and playback (M02), reproducible fault presets and policy comparison (M03), calendar scheduling scenario (M04), local JSON trace import/export (M05), IndexedDB history (M06), Web Worker batch runs (M07), optional PGlite SQL sandbox (M08), Python example and benchmarks (M09), portfolio release polish (M10).

## Prerequisites

- Node.js 20+ (developed with Node `v25.9.0`)
- npm 10+ (developed with npm `11.12.1`)

## Setup & Commands

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npm run serve
npm run test:e2e
```

## Quick Demo

1. Open the app directly into the simulated refund workspace (`ORD-4821`, `$150.00 USD` paid, `$50.00 USD` requested refund).
2. Keep **Lose first response after commit** enabled and **Blind retry** selected.
3. Click **Run scenario** to observe the `$100.00 refunded · $50.00 requested` double payout.
4. Inspect the ordered events to see the post-commit timeout and duplicate second write.
5. Switch to **Retry with same key**, click **Run scenario**, and verify `$50.00 refunded · $50.00 requested` (`2 requests · 1 refund`).
6. Click **Reset** to return to the clean ready state.

## Privacy & Limitations

- All data is synthetic and fictional; no real money is moved.
- All runtime execution happens locally in your browser with zero external API calls, accounts, keys, analytics, or backend servers.
- Programmed agents are labeled **Simulated**. No live model inference, real latency, or cost metrics are claimed.
- Current milestone runs purely in memory; refreshing the page resets state.

## Documentation

- [AGENTS.md](AGENTS.md) — rules, startup/shutdown routines, and document map
- [PLAN.md](PLAN.md) — product brief, demo contract, and M01–M10 milestones
- [HANDOFF.md](HANDOFF.md) — current session snapshot
- [docs/DECISIONS.md](docs/DECISIONS.md) — dated engineering decisions
- [docs/VERIFICATION.md](docs/VERIFICATION.md) — verification evidence log

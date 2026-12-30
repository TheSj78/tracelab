# TraceLab — Project Plan

## Product Brief

TraceLab is a browser-based debugger for agents that call tools. It helps developers answer three questions:
1. What did the agent try?
2. What actually changed?
3. Did the task succeed exactly as intended?

The first experience works for a non-technical reviewer in under a minute. The lasting value for developers is a reproducible way to explore failure cases, inspect their own exported runs, and test fixes. Open directly into a populated workspace—no marketing splash page, signup, API key, setup wizard, or mandatory upload.

The signature demo is a simulated $50 refund that accidentally pays out twice. Visitors cause the failure, inspect the evidence, switch retry policy, and prove the fix. Keep this demo easy to find as the product grows.

## Target Users

- **Recruiters / hiring reviewers (first-minute audience):** Need to understand the bug, see the financial impact, switch one control, and verify the fix with zero setup.
- **Software / agent engineers (lasting audience):** Need reproducible scenarios, clear separation between agent observations and internal state changes, independent evaluation, trace imports, and verifiable fixes.

## Demo Engineering Contract (Refund Double-Payout)

- Use an original fictional order with at least $100 refundable (e.g., `$150.00 USD` paid). The customer requested ONE `$50.00 USD` refund. Store money as integer cents with an explicit currency. Never move real money.
- Begin every run from the same clean fixture. A service commits a `$50.00` ledger entry. In the default scenario, the first response is lost AFTER that commit. The agent sees only a timeout. The debugger sees both sides. Keep agent observations separate from internal service events.
- The naive agent (`Blind retry`) retries once with a fresh request key. Both writes persist. Show `"$100 refunded · $50 requested"` (or formatted `$100.00 refunded · $50.00 requested`) and identify the second effect. A successful API response can still mean a failed task.
- The corrected agent (`Retry with same key`) reuses a stable idempotency key for the same logical operation. The service enforces deduplication and returns the original result. A retry is still visible. There is one `$50.00` effect. Reusing a key with different parameters must yield a conflict.
- Evaluate the final ledger independently of agent self-report. Verify target order, currency, amount, number of effects, and unchanged unrelated records. Show expected and observed values and link failures to supporting events. Missing evidence is `"Unknown"`, never a pass.
- Label programmed agents `"Simulated"`. Label external data `"Imported"`. Distinguish playback of recorded events from rerunning the simulation. Do not claim live AI inference, measured latency, cost, model quality, or real user adoption without evidence.

## Architecture & Budget Constraints

- **$0 recurring budget** on a personal Vercel Hobby static deployment. No metered services, model API calls, paid add-ons, hosted databases, required accounts, analytics, or secrets.
- No remote pushes, automatic deployment, account changes, or purchases without explicit user permission.
- **Stack:** Next.js App Router, strict TypeScript, React, static export (`output: 'export'`), `npm` package manager.
- **Runtime:** Pure browser execution. No server routes, external fonts, remote assets, or backend dependencies.
- **Modular separation:** Simulation engine, service state, agent policy, evaluator, trace format, storage, and presentation separated cleanly. Core logic free of React and browser globals.
- **Event log:** Versioned, ordered event log as the single source for timeline, graph, and replay. Derive results from actual state transitions. Record scenario configuration, seed, engine version, and deterministic sequence numbers. Separate virtual time from wall-clock measurements. Replay must never repeat a write.
- **Storage progression:** In-memory first; IndexedDB for saved runs (M06); evaluate PGlite in a worker for transactional SQL sandbox (M08) while retaining the in-memory reference.
- **Deferred / out of scope:** Python tooling (until M09), live model connections, arbitrary code execution, cloud sync, authentication, team features, distributed workers.

## Milestone Summary

Current active milestone: **M01 verified — awaiting review before M02**

Statuses: `TODO` | `IN PROGRESS` | `BLOCKED` | `VERIFIED`

| ID | Outcome | Status | Evidence | Next Action |
| --- | --- | --- | --- | --- |
| M01 | Make the double refund happen and fix it | VERIFIED | `docs/VERIFICATION.md` (M01), `docs/screenshots/m01/` | User review; start M02 only when authorized |
| M02 | Explain the failure visually | TODO | — | Wait for M01 review |
| M03 | Make experiments reproducible | TODO | — | After M02 |
| M04 | Prove the engine generalizes | TODO | — | After M03 |
| M05 | Let developers inspect their own traces | TODO | — | After M04 |
| M06 | Save and compare investigations locally | TODO | — | After M05 |
| M07 | Run controlled batches without freezing the UI | TODO | — | After M06 |
| M08 | Demonstrate transactional correctness | TODO | — | After M07 |
| M09 | Make the project credible to another developer | TODO | — | After M08 |
| M10 | Prepare the portfolio release | TODO | — | After M09 |

## Standing Quality Gate (M01 Onward)

- Scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run serve`, `npm run test:e2e`.
- Serve the static production export (`out/`) locally for browser tests. No dependence on a previously running server, hidden local files, or environment keys.
- Permanent browser regression for the `$100` failure → `$50` success → reset flow.
- Check `1440×900` desktop and `390×844` mobile viewports: no clipped amounts, no horizontal overflow, accessible controls, no blank graphs, no console errors, no failed or external application requests.
- Test the newest feature plus previous core flows. Report actual results, including skipped or blocked checks.

## Milestone Checklists

### M01 — Make the double refund happen and fix it
- [x] Durable project docs created (`AGENTS.md`, `PLAN.md`, `HANDOFF.md`, `README.md`, `docs/DECISIONS.md`, `docs/VERIFICATION.md`).
- [x] Minimal Next.js static export + strict TypeScript + Vitest + Playwright setup.
- [x] UI shows TraceLab, `"Simulated"` badge, selected order, `$50` requested, enabled post-commit timeout toggle, retry-policy selector (`"Blind retry"` default), prominent `"Run scenario"` button, `"Reset"` button, and honest ready state before a run.
- [x] In-memory service with integer-cent money + currency, idempotency deduplication, conflict rejection on mismatched payload, clean fixture reset, and unrelated record preservation.
- [x] Two retry policies: `"Blind retry"` (fresh key) and `"Retry with same key"` (stable key).
- [x] Ordered, versioned event log separating agent observations from internal service events and evaluator checks.
- [x] Independent ledger evaluator verifying target order, currency, amount, effect count, and unchanged unrelated records; missing evidence yields `"Unknown"`.
- [x] Plain-language verdict leading with financial outcome (`"$100 refunded · $50 requested"` on failure; `"$50 refunded · $50 requested"` and `"2 requests · 1 refund"` on safe retry), linked to supporting events.
- [x] Configuration change indicator so prior results cannot be mistaken for new settings.
- [x] Unit tests covering both policies with timeout on/off, conflicting key payloads, unchanged unrelated records, repeat runs, reset, and invalid/incomplete final ledger.
- [x] Standing quality gate passes (`lint`, `typecheck`, `test`, `build`, `test:e2e`) and desktop/mobile screenshots inspected.
- [x] No graph library, workers, SQL, imports, accounts, animation system, or second scenario yet.

### M02 — Explain the failure visually
- [ ] Interactive sequence diagram or execution graph with agent, service, and ledger lanes showing committed write, lost reply, retry, and final state.
- [ ] Selecting an event highlights matching details in both graph and accessible ordered list (single event source).
- [ ] Detail panel shows input, result, actor, attempt number, and state change.
- [ ] Step forward, step back, jump to failure, and replay controls; scrubbing never alters final ledger.
- [ ] Keyboard navigation, color-independent labels, reduced motion support, stacked mobile view.
- [ ] Standing quality gate passes.

### M03 — Make experiments reproducible
- [ ] Explicit fault presets: no fault, timeout before commit, timeout after commit, temporary rate limit.
- [ ] Bounded retry counts and seeded fault schedule.
- [ ] Separate simulated delay from measured runtime.
- [ ] Side-by-side policy comparison using identical starting state and fault schedule; explain first divergence.
- [ ] Share built-in scenarios via small validated configuration URL (no private trace data); graceful rejection of malformed settings.
- [ ] Verify pre-commit timeout writes nothing on attempt 1, post-commit persists write, retry cap terminates, same seed reproduces semantic events, no cross-run contamination.
- [ ] Standing quality gate passes.

### M04 — Prove the engine generalizes
- [ ] Second sandbox: calendar scheduling (one meeting at requested instant, exact attendees, preserve unrelated meetings, missing confirmation causes duplicate booking).
- [ ] Reuse runner, faults, event viewer, and comparison UI with scenario-specific state, tool contracts, policies, and independent assertions.
- [ ] Verify duplicate creation, wrong attendee, wrong time, correct retry, unchanged unrelated events, time-zone boundary, repeated scenario switching with no stale state.
- [ ] Rerun full refund suite and standing gate. Portfolio demo checkpoint.

### M05 — Let developers inspect their own traces
- [ ] Versioned JSON schema, import guide, and synthetic examples in `docs/`.
- [ ] Local file selection, validation, inspection, playback, and explicit JSON export.
- [ ] Generic traces get inspection/playback; only supported adapters with sufficient evidence get state-based verdicts.
- [ ] Untrusted data controls: documented size/event-count/nesting limits, text-only rendering, no code/SQL/HTML/URL execution, default secret masking, sensitive-payload warning, redacted export by default.
- [ ] Imported data stays in memory unless explicitly saved; never sent to analytics, logs, URLs, or network.
- [ ] Verify valid, malformed, unsupported version, duplicate IDs, oversize, script-like text, missing state, redacted export/reimport, invalid import leaves current run intact, network stays local.
- [ ] Standing quality gate passes.

### M06 — Save and compare investigations locally
- [ ] Opt-in IndexedDB local history: save, rename, reopen, compare, delete, clear (with confirmation).
- [ ] Explain local-only storage and browser data clearing behavior.
- [ ] Bounded history, schema migration or explicit recovery path, graceful in-memory fallback when storage denied.
- [ ] Verify reload persistence, isolation of unsaved imports, deletion, canceling clear, unavailable storage, quota failure, old-format handling, read-only replay.
- [ ] Standing quality gate passes.

### M07 — Run controlled batches without freezing the UI
- [ ] Web Worker batch execution (one worker, bounded queue; pool only if measurements justify).
- [ ] Seed range, progress, cancellation, limits, partial results, links to failing examples.
- [ ] Track task success, duplicate effects, attempts per run; separate measured throughput from simulated time.
- [ ] Verify worker vs reference parity, cancel, restart, worker failure, stale messages, zero completed runs, denominators, 100-run experiment, UI responsiveness, production worker loading.
- [ ] Standing quality gate passes.

### M08 — Demonstrate transactional correctness
- [ ] Bounded feasibility test for lazy-loaded PGlite inside a worker in static production build; document load cost, compatibility, transaction behavior.
- [ ] If viable: optional SQL-backed refund sandbox with uniqueness constraint on logical operation key, atomic ledger updates, parameterized statements, displayed rows, fallback if WASM fails, serialized vs parallel explanation.
- [ ] Verify mid-operation rollback, duplicate delivery, conflicting key reuse, run isolation, commit-before-lost-reply, parity with in-memory reference, cold start and fallback in exported site.
- [ ] If infeasible: document evidence, keep reference, ask user before deferring.
- [ ] Standing quality gate passes.

### M09 — Make the project credible to another developer
- [ ] Small local Python example (stdlib-preferred) recording an original tool workflow in supported trace format, plus generated fixture and browser import test.
- [ ] Architecture diagram, engineering write-up of the refund bug, repeatable benchmark command with documented hardware/browser/versions/workload/seed/repetitions/limits.
- [ ] Local and CI checks free of deployment credentials, paid runners, and auto-publish (ask before activating remote CI).
- [ ] Verify fresh trace generation, import, failure-to-evidence flow, redacted export, clean-install standing gate.

### M10 — Prepare the portfolio release
- [ ] Polish first minute, primary action, accessible event list, concise idempotency explanation, one-click reset.
- [ ] Link demo, example trace, source, and engineering notes where destinations exist.
- [ ] Check empty, loading, error, success states; add recruiter walkthrough and developer quick start.
- [ ] Document static Vercel Hobby deployment, rollback, and post-deploy checks (do not publish without permission).
- [ ] Verify clean browser profile, fresh build, direct URL refresh, back navigation, mobile/desktop, keyboard, reduced motion, 2 browser engines where available, network/bundle inspection, zero accounts/keys/paid APIs.
- [ ] Standing quality gate passes.

## Scope Exclusions & Deferred Work

- No live LLM/model calls or API keys.
- No arbitrary code execution or real financial transactions.
- No cloud sync, authentication, team collaboration, or analytics.
- No distributed backend workers or paid hosting.
- Python tooling deferred until M09; SQL/PGlite deferred until M08; Web Worker batches deferred until M07.

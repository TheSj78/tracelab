# HANDOFF.md

## Last verified behavior and milestone

- **M01 — Make the double refund happen and fix it** is **VERIFIED**.
- Working end-to-end flow on the static production export (`out/`): honest ready state → Blind retry + post-commit timeout produces `$100 refunded · $50 requested` (`2 requests · 2 refunds`, failed verdict, duplicate second write highlighted) → changing controls marks prior result stale → Retry with same key produces `$50 refunded · $50 requested` (`2 requests · 1 refund`, passed verdict, duplicate prevented) → timeout off produces `1 request · 1 refund` → Reset restores clean fixture and defaults.

## Current milestone and unchecked criteria

- No active unchecked criteria in M01.
- Awaiting user review before starting **M02 — Explain the failure visually**.

## Commands and environment

- OS: macOS (arm64)
- Node.js: `v25.9.0`, npm: `11.12.1`
- Next.js: `15.5.31` (static export to `out/`), React `19.1`, TypeScript `5.8`, Vitest `3.2.7`, Playwright `1.66.1`
- Commands:
  - `npm install`
  - `npm run dev`
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run serve` (serves `out/` at `http://127.0.0.1:4173`)
  - `npm run test:e2e`

## Files changed and why

- `package.json`, `package-lock.json`, `next.config.mjs`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `scripts/serve-out.mjs` — static export Next.js setup, strict TypeScript, ESLint, Vitest, Playwright, and dependency-free static server for `out/`.
- `src/lib/types.ts`, `src/lib/money.ts`, `src/lib/fixture.ts`, `src/lib/service.ts`, `src/lib/engine.ts`, `src/lib/evaluator.ts` — pure, React-free refund simulation, integer-cent money helpers, idempotency service with conflict rejection, ordered versioned event log, and independent ledger evaluator.
- `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/components/TraceLabWorkbench.tsx` — M01 developer workbench UI with system fonts, accessible controls, stale-config warning, evidence links, raw JSON disclosure, and responsive mobile layout.
- `tests/unit/refund.test.ts` — 12 unit tests covering both policies, timeout on/off, idempotency conflicts, balance checks, repeat-run isolation, missing evidence (`unknown`), wrong currency, and modified unrelated records.
- `tests/e2e/m01-refund.spec.ts` — desktop (`1440×900`) and mobile (`390×844`) Playwright regression covering ready → failure → stale → pass → timeout off → reset, keyboard focus, strict bounding-box overflow checks, zero console/page errors, zero failed or external requests.
- `docs/screenshots/m01/*.png` — 6 captured desktop and mobile screenshots (`ready`, `failure`, `pass`).
- `AGENTS.md`, `PLAN.md`, `HANDOFF.md`, `README.md`, `docs/DECISIONS.md`, `docs/VERIFICATION.md` — durable project documentation and evidence log.

## Checks run, failures and evidence paths

- `npm run lint` — passed (0 errors, 0 warnings).
- `npm run typecheck` — passed (0 errors).
- `npm test` — passed (12/12 unit tests, 549 ms).
- `npm run build` — passed (static export to `out/`, `/` route `10.2 kB`, First Load JS `113 kB`).
- `npm run test:e2e` — passed (2/2 projects: desktop `1440×900` and mobile `390×844`, 4.1 s).
- Earlier E2E run caught two real bugs and both were fixed:
  1. Invisible full-overlay `<input type="radio">` intercepted pointer clicks on the policy label text → replaced with visible aligned radio inputs inside `<label>`.
  2. Mobile `390×844` horizontal blowout inside `.panel` / `.checks-table` masked by `body { overflow-x: hidden }` → removed `overflow-x: hidden`, added `min-width: 0` / `overflow-wrap: anywhere`, stacked evaluation checks on narrow mobile screens, and upgraded the E2E overflow check to inspect every panel and event row bounding box.
- Evidence: `docs/VERIFICATION.md` and `docs/screenshots/m01/`.

## Decisions, known risks and user feedback

- No remote git push (user handles pushes for all milestones).
- No AI attribution or branding in commits/docs.
- `npm audit` noted 5 advisories inside transitive dev/framework packages (`eslint@9` deprecation warning too); not force-upgraded in M01 to avoid breaking changes.
- Only Chromium was tested in Playwright; multi-engine testing is planned for M10.

## Next single action and what to verify

- Stop for user review of M01. Once approved, start **M02 — Explain the failure visually** (interactive sequence diagram/graph with agent, service, and ledger lanes, shared selection with ordered list, step forward/back, jump to failure, and read-only replay).

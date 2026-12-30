# Engineering Decisions

## 2026-12-30 — Static Export Next.js App Router with npm and Strict TypeScript

- **Decision:** Use Next.js App Router configured with `output: 'export'`, React, strict TypeScript, and `npm` as the single package manager.
- **Rationale:** Matches the $0 recurring hosting goal on Vercel Hobby, keeps all execution in the browser with no server routes or backend dependencies, and provides standard scripts (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`).
- **Alternatives considered:** Vite SPA (smaller footprint, but master prompt specifies Next.js App Router for an empty repo); pnpm (available locally, but npm requires no extra tooling for reviewers).
- **Trade-offs:** Slightly heavier build/tooling than bare Vite, and static export requires disabling server-only Next.js features (image optimization server, API routes).
- **Trigger to revisit:** If static export limits future WASM/worker bundling in M07/M08 or build times become unacceptable.

## 2026-12-30 — Integer Cents + Explicit Currency for Monetary State

- **Decision:** Represent all monetary values as integer minor units (`amountCents: number`) paired with explicit ISO currency codes (`currency: 'USD'`), never floating-point dollars.
- **Rationale:** Eliminates IEEE-754 rounding bugs and makes ledger assertions exact across refunds, totals, and currency mismatch checks.
- **Alternatives considered:** Floating-point numbers with tolerance; BigInt/decimal library.
- **Trade-offs:** Requires formatting/conversion helpers at UI boundaries. Simple integer arithmetic is sufficient for fictional USD/single-currency demo amounts well below `Number.MAX_SAFE_INTEGER`.
- **Trigger to revisit:** Multi-currency sub-cent accounting or values approaching safe integer limits.

## 2026-12-30 — Separate Agent Observations from Internal Service Events in One Ordered Log

- **Decision:** Emit a single versioned, deterministically sequenced event log where every event explicitly carries its `lane` (`agent` | `service` | `evaluator`), `eventType`, virtual timestamp, attempt number, and payload.
- **Rationale:** Allows the debugger to show both sides of a post-commit timeout without leaking internal service state to the simulated agent, and sets up a single source of truth for M02's visual sequence diagram and M05's trace format.
- **Alternatives considered:** Separate arrays for agent and service logs merged at render time.
- **Trade-offs:** Requires careful filtering when constructing agent observations inside the runner so the agent cannot peek at internal commit records.
- **Trigger to revisit:** If M05 external trace imports require looser event schemas with optional lane mapping.

## 2026-12-30 — Zero External Fonts and Pure CSS Design System for M01

- **Decision:** Use system UI/monospace font stacks and a single semantic CSS stylesheet with custom properties instead of external web fonts or heavy UI component libraries.
- **Rationale:** Guarantees zero external network calls during runtime and build, keeps the bundle small, avoids offline/font-blocking issues, and keeps M01 minimal and maintainable.
- **Alternatives considered:** Google Fonts (`next/font/google`), Tailwind CSS, component libraries.
- **Trade-offs:** Slightly less visual distinctiveness than custom webfonts; manual CSS class management.
- **Trigger to revisit:** If later milestones benefit from locally bundled self-hosted fonts or utility classes.

## 2026-12-30 — Dependency-Free Static Server Script for E2E Tests

- **Decision:** Add `scripts/serve-out.mjs` using Node's built-in `node:http` and `node:fs` modules to serve the static `out/` export locally for both `npm run serve` and Playwright `webServer`.
- **Rationale:** Removes dependence on `npx serve`, external downloads, or previously running dev servers, and guarantees Playwright tests the actual static production export.
- **Alternatives considered:** Running Playwright against `next dev` (does not validate static export); installing `serve` dev dependency.
- **Trade-offs:** Minimal custom server handles only static file serving and MIME types needed by `out/`.
- **Trigger to revisit:** When M07/M08 introduce Web Workers/WASM requiring specific MIME types or cross-origin isolation headers (update `scripts/serve-out.mjs` accordingly).

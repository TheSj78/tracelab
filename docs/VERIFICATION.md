# Verification Log

Append compact milestone and repair entries below. Do not erase previous entries.

<!-- Entries appended per milestone -->

## 2026-12-30 — M01 (Make the double refund happen and fix it)

- **Environment:** macOS (arm64), Node `v25.9.0`, npm `11.12.1`, Next.js `15.5.31`, Vitest `3.2.7`, Playwright `1.66.1` (Chromium 161).
- **Commands & outcomes:**
  - `npm run lint` — PASS (0 errors, 0 warnings).
  - `npm run typecheck` — PASS (`tsc --noEmit`, 0 errors).
  - `npm test` — PASS (12/12 unit tests in `tests/unit/refund.test.ts`).
  - `npm run build` — PASS (static export to `out/`; route `/` `10.2 kB`, shared First Load JS `113 kB`).
  - `npm run test:e2e` — PASS (2/2 Playwright projects against `node scripts/serve-out.mjs --port 4173`: desktop `1440×900` and mobile `390×844`, 0 console/page errors, 0 failed or external requests, 0 bounding-box overflows).
- **Issues found & fixed during verification:**
  - Full-overlay invisible radio input intercepted pointer clicks on policy labels; replaced with visible aligned radio controls.
  - Mobile `390×844` failure view clipped right edge under `overflow-x: hidden`; removed body overflow masking, constrained flex/grid children (`min-width: 0`, `overflow-wrap: anywhere`), converted mobile evaluation table into stacked cards, and strengthened E2E overflow assertions.
  - Non-sticky top bar removed mid-page header overlap during scrolled jumps and full-page captures.
- **Evidence paths:**
  - `docs/screenshots/m01/desktop-01-ready.png`
  - `docs/screenshots/m01/desktop-02-failure.png`
  - `docs/screenshots/m01/desktop-03-pass.png`
  - `docs/screenshots/m01/mobile-01-ready.png`
  - `docs/screenshots/m01/mobile-02-failure.png`
  - `docs/screenshots/m01/mobile-03-pass.png`
- **Notes / limits:** Chromium only for M01; multi-engine check deferred to M10.

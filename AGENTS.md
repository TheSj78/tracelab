# AGENTS.md — Working Rules for TraceLab

These instructions apply to any AI Agent or contributor working in this repository. Keep instructions tool-independent.

## Mandatory Startup Routine

Before editing any code or docs:
1. Read `AGENTS.md`, `PLAN.md`, `HANDOFF.md`, `README.md`, and relevant entries in `docs/DECISIONS.md` and `docs/VERIFICATION.md`.
2. Inspect `git status`, recent `git log`, and any uncommitted changes. Preserve unrelated edits.
3. Confirm the single active milestone in `PLAN.md` and verify the last working state with a quick smoke check when appropriate.
4. If documentation disagrees with the code, reconcile it before building on it.

## Mandatory Shutdown Routine

Before finishing a session:
1. Run the full standing quality gate (lint, typecheck, unit tests, production build, browser E2E tests).
2. Inspect the final `git status` and `git diff`.
3. Update `PLAN.md`, `HANDOFF.md`, `README.md` (as needed), `docs/DECISIONS.md` (for meaningful decisions), and append a compact entry to `docs/VERIFICATION.md`.
4. Commit completed, tested changes using clear conventional commit messages (no AI attribution or AI-specific branding).
5. **Re-read `PLAN.md` and `HANDOFF.md` before giving the final response.**
6. In the final review message, always include exact copy-pasteable commands so the user can run and test the app themselves, alongside trade-offs, notes, and any remaining limitations.

## Core Rules

- **One milestone per session.** Complete only the single authorized milestone and stop at the review checkpoint. Never automatically start the next milestone.
- **Do NOT push to git.** Never push to a remote repository (e.g., `git push`). The user handles all remote pushes for all milestones.
- **No AI attribution or branding.** Do not include AI attribution, tool names, or AI-specific branding in commit messages or project documentation. Refer to the development assistant as "AI Agent" when needed.
- **$0 operating budget.** Target $0 recurring hosting/API costs on a personal Vercel Hobby static deployment. No metered services, model API calls, paid add-ons, hosted databases, required accounts, analytics, or secrets. No automatic deployment, account changes, or purchases.
- **Privacy & honesty.** Keep all runtime processing local in the browser. Never invent screenshots, passing checks, latency/cost claims, model quality claims, or usage metrics. Label programmed agents "Simulated" and external data "Imported".
- **Static export architecture.** Use Next.js App Router, strict TypeScript, React, static export (`output: 'export'`), and `npm`. Avoid server routes, external fonts, remote assets, and backend dependencies. Keep core simulation logic free of React and browser globals.
- **Quality gate integrity.** Never weaken tests, suppress errors, or silently skip coverage to achieve a green result.

## Standard Commands

```bash
npm install          # Install dependencies
npm run dev          # Start local dev server
npm run lint         # Run ESLint
npm run typecheck    # Run TypeScript compiler checks (no emit)
npm test             # Run Vitest unit tests (non-watch)
npm run build        # Build static production export to out/
npm run serve        # Serve static export (out/) locally
npm run test:e2e     # Run Playwright browser tests against out/
```

## Document Map

| File | Purpose |
| --- | --- |
| `AGENTS.md` | Mandatory startup/shutdown routines, rules, commands, doc map |
| `PLAN.md` | Authoritative product brief, demo contract, M01–M10 milestones & checklists |
| `HANDOFF.md` | Short current snapshot for fast resumption (replaced each session) |
| `README.md` | Shipped features, setup, test commands, quick demo, limits |
| `docs/DECISIONS.md` | Dated engineering decisions with rationale, trade-offs, revisit triggers |
| `docs/VERIFICATION.md` | Append-only milestone/repair verification log |

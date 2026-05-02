# Project State: Money Journey

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-01)

**Core value:** One place to see all your financial journeys, who's contributing what, and whether your nominee paperwork is in order — with no data ever leaving your device.
**Current focus:** Phase 1 — Foundation

## Phase Status

| Phase | Name | Status | Plans |
|-------|------|--------|-------|
| 1 | Foundation | COMPLETE | All 4 plans complete |
| 2 | Dashboard | ○ Pending | Not started |
| 3 | Planning | ○ Pending | Not started |
| 4 | Succession | ○ Pending | Not started |

## Current Phase

**Phase 1: Foundation — COMPLETE**

Goal: The app is usable — contributors can log in and enter all journey and component data.

**Progress:** All 4 plans complete

Phase 1 delivered:
- Plan 01: Monorepo scaffold (Docker, Express, Vite, React)
- Plan 02: SQLite DB layer (migration runner, 5-table schema)
- Plan 03: Express REST API (auth, setup, journeys, components)
- Plan 04: React SPA shell (Tailwind v4 theme, Shadcn/UI, AuthContext, router with 3 redirect gates)

## Decisions

- Use `node:22-alpine` (not 24) in Dockerfile — better-sqlite3 native binding reliability
- Express v5 catch-all uses `{*path}` syntax (not `'*'`) — breaking change in path-to-regexp
- `noEmit: true` in client/tsconfig.json — tsc is type-check only; Vite handles bundling
- `package-lock.json` committed for both packages — required for reproducible `npm ci` in Docker
- Hand-rolled migration runner — `better-sqlite3-migrations` package does not exist on npm (verified 404)
- `db.transaction()()` wraps exec+record atomically — if SQL fails, filename is not recorded and migration retries
- Shadcn init requires `@/*` path alias in tsconfig.json before it can detect Tailwind v4
- Module-level `authStore` separate from React Context — React Router loaders cannot access Context (P-09)
- `ignoreDeprecations: "6.0"` in tsconfig — TypeScript 6 deprecates `baseUrl` but paths alias still requires it

## Notes

- UI design is required before executing each phase (all phases have UI components)
- Sketches 001–003 approved (2026-05-02) — Calm & Trustworthy design, 4-screen flow locked
- Succession planning (Phase 4) intentionally last — it depends on all prior data being in place
- Phase 1 complete — Plans 05 and 06 (in Phase 2) build on the router + auth infrastructure

## Performance Metrics

| Phase | Plan | Duration | Tasks | Files |
|-------|------|----------|-------|-------|
| 01-foundation | 01 | 7min | 2 | 20 |
| 01-foundation | 02 | 4min | 2 | 6 |
| 01-foundation | 03 | ~13min | 2 | 10 |
| 01-foundation | 04 | 6min | 2 | 25 |

## Last Session

**Stopped at:** 2026-05-02
**Stopped at:** Completed 01-04-PLAN.md (React SPA shell — Tailwind v4 theme, Shadcn/UI, AuthContext, router with 3 redirect gates)
**Resume file:** None

---
*Initialized: 2026-05-01*
*Updated: 2026-05-02 — Phase 1 Plan 04 complete (React SPA shell: Tailwind v4, Shadcn/UI, AuthContext, React Router v7 with 3 redirect gates)*

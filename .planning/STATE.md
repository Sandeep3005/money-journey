# Project State: Money Journey

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-01)

**Core value:** One place to see all your financial journeys, who's contributing what, and whether your nominee paperwork is in order — with no data ever leaving your device.
**Current focus:** Phase 1 — Foundation

## Phase Status

| Phase | Name | Status | Plans |
|-------|------|--------|-------|
| 1 | Foundation | ◑ In Progress | Plans 01–02 complete |
| 2 | Dashboard | ○ Pending | Not started |
| 3 | Planning | ○ Pending | Not started |
| 4 | Succession | ○ Pending | Not started |

## Current Phase

**Phase 1: Foundation**

Goal: The app is usable — contributors can log in and enter all journey and component data.

**Progress:** Plans 01–02 of N complete

Next plan: Plan 03 — Auth, contributors, journeys, and components REST API routes

## Decisions

- Use `node:22-alpine` (not 24) in Dockerfile — better-sqlite3 native binding reliability
- Express v5 catch-all uses `{*path}` syntax (not `'*'`) — breaking change in path-to-regexp
- `noEmit: true` in client/tsconfig.json — tsc is type-check only; Vite handles bundling
- `package-lock.json` committed for both packages — required for reproducible `npm ci` in Docker
- Hand-rolled migration runner — `better-sqlite3-migrations` package does not exist on npm (verified 404)
- `db.transaction()()` wraps exec+record atomically — if SQL fails, filename is not recorded and migration retries

## Notes

- UI design is required before executing each phase (all phases have UI components)
- Sketches 001–003 approved (2026-05-02) — Calm & Trustworthy design, 4-screen flow locked
- Succession planning (Phase 4) intentionally last — it depends on all prior data being in place

## Performance Metrics

| Phase | Plan | Duration | Tasks | Files |
|-------|------|----------|-------|-------|
| 01-foundation | 01 | 7min | 2 | 20 |
| 01-foundation | 02 | 4min | 2 | 6 |

## Last Session

**Stopped at:** 2026-05-02T06:18:27Z
**Stopped at:** Completed 01-02-PLAN.md
**Resume file:** None

---
*Initialized: 2026-05-01*
*Updated: 2026-05-02 — Phase 1 Plan 02 complete (SQLite DB layer + migration runner)*

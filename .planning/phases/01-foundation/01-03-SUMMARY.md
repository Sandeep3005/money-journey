---
phase: 01-foundation
plan: 03
subsystem: api
tags: [express, auth, bcrypt, rate-limit, zod, middleware, rest-api]

# Dependency graph
requires:
  - phase: 01-01
    provides: Express server entrypoint and monorepo scaffold
  - phase: 01-02
    provides: SQLite DB singleton, 5-table schema, TypeScript DB types
provides:
  - requireAuth middleware (x-session-user-id header → req.sessionUser)
  - requireAdmin middleware (role=admin check, 403 otherwise)
  - POST /api/setup/contributors (Zod validated, D-19 admin check, 409 replay guard)
  - GET /api/setup/status (setupComplete + hasJourneys)
  - POST /api/auth/login (bcrypt verify, rate limited 10/15min, 401 on wrong PIN)
  - POST /api/auth/logout (stateless, client clears session)
  - GET /api/contributors (id+name+role only, never pin_hash)
  - Full CRUD /api/journeys (GET scoped by role, POST/PATCH/DELETE admin-only)
  - Full CRUD /api/components (GET scoped by membership, PATCH enforces ownership)
  - suggestPin, hashPin (bcrypt 12 rounds), verifyPin, validatePinFormat utilities
affects: [04-ui, 05-forms, 06-dashboard]

# Tech tracking
tech-stack:
  added:
    - zod@4.4.2 (installed — was declared in client but missing from server dependencies)
  patterns:
    - All SQL uses db.prepare().get/run/all() — never string interpolation with user data
    - requireAuth + requireAdmin chained middleware pattern for protected routes
    - Zod safeParse on every request body — returns 400 with structured error details
    - bcrypt 12 rounds for PIN hashing (hashPin), bcrypt.compare for verification (verifyPin)
    - Rate limiting on POST /api/auth/login (express-rate-limit, 10 attempts per 15 min)
    - Role-scoped GET: admin sees all, contributor sees only their own (journey/component queries)

key-files:
  created:
    - server/src/lib/pinUtils.ts (suggestPin, hashPin, verifyPin, validatePinFormat)
    - server/src/middleware/requireAuth.ts (validates x-session-user-id, attaches req.sessionUser)
    - server/src/middleware/requireAdmin.ts (checks role=admin, returns 403)
    - server/src/routes/setup.ts (GET /status, POST /contributors with D-19 admin check)
    - server/src/routes/auth.ts (POST /login with bcrypt + rate limit, POST /logout)
    - server/src/routes/contributors.ts (GET /, GET /:id/journeys)
    - server/src/routes/journeys.ts (full CRUD with role enforcement)
    - server/src/routes/components.ts (full CRUD with ownership enforcement on PATCH)
  modified:
    - server/src/index.ts (mounted all 5 routers under /api/* before static serving)
    - server/package.json + package-lock.json (added zod dependency)

key-decisions:
  - "Installed zod on server (was missing from dependencies despite being used in routes)"
  - "PIN charset excludes confusable characters 0/O and 1/I for readability (D-16)"
  - "POST /api/setup/contributors returns 409 on replay — setup can only run once"
  - "GET /api/contributors never returns pin_hash — only id, name, role (T-01-04)"
  - "Component PATCH checks contributor_id === sessionUser.id server-side, not just client-side"

patterns-established:
  - "SQL injection prevention: all queries use parameterized prepared statements"
  - "User enumeration prevention: wrong PIN and non-existent user return identical 401 response"
  - "D-19 enforcement: at least one admin required before setup_complete is set to true"
  - "AUTH-08 ownership: server validates component ownership on every PATCH, not relying on client"

requirements-completed:
  - AUTH-01
  - AUTH-02
  - AUTH-03
  - AUTH-04
  - AUTH-05
  - AUTH-06
  - AUTH-07
  - AUTH-08
  - WIZ-01
  - WIZ-02
  - WIZ-07
  - WIZ-08
  - JRNY-01
  - JRNY-02
  - COMP-01
  - COMP-02
  - COMP-03
  - COMP-04
  - COMP-05
  - COMP-06
  - COMP-07

# Metrics
duration: ~13min
completed: 2026-05-02
---

# Phase 1 Plan 03: Express REST API — Auth, Contributors, Journeys, Components

**Complete Express REST API: PIN auth with bcrypt + rate limiting, role-based middleware, and full CRUD for journeys and components with server-enforced ownership**

## Performance

- **Duration:** ~13 min (includes stream timeout recovery)
- **Started:** 2026-05-02T06:18:00Z
- **Completed:** 2026-05-02T06:31:00Z
- **Tasks:** 2
- **Files modified:** 10

## Accomplishments
- Full authentication stack: bcrypt PIN hashing (12 rounds), rate-limited login (10/15min), stateless x-session-user-id session
- Role enforcement middleware: requireAuth (DB-validated header), requireAdmin (403 on contributor)
- Setup flow: POST /api/setup/contributors saves all contributors atomically, marks setup_complete=true, 409 on replay
- Journey CRUD: GET scoped by role (admin sees all, contributor sees theirs via JOIN), POST/PATCH/DELETE admin-only
- Component CRUD: PATCH enforces contributor_id ownership server-side (AUTH-08)
- All SQL uses parameterized prepared statements — no string interpolation with user data

## Task Commits

Each task was committed atomically:

1. **Task 1: PIN utilities, auth middleware, setup and auth routes** - `d5fe65e` (feat)
2. **Task 2: Contributors, journeys, components routes + wire index.ts** - `06e7a8b` (feat)

## Files Created/Modified
- `server/src/lib/pinUtils.ts` - suggestPin, hashPin (bcrypt 12 rounds), verifyPin, validatePinFormat
- `server/src/middleware/requireAuth.ts` - validates x-session-user-id, attaches req.sessionUser from DB
- `server/src/middleware/requireAdmin.ts` - checks role=admin, returns 403 for contributors
- `server/src/routes/setup.ts` - GET /status, POST /contributors (Zod validated, D-19, 409 replay guard)
- `server/src/routes/auth.ts` - POST /login (bcrypt verify + rate limit), POST /logout
- `server/src/routes/contributors.ts` - GET / (id+name+role, no pin_hash), GET /:id/journeys
- `server/src/routes/journeys.ts` - full CRUD, role-scoped GET, admin-only mutations
- `server/src/routes/components.ts` - full CRUD, membership-scoped GET, ownership-enforced PATCH
- `server/src/index.ts` - added 5 router mounts under /api/* before static serving block
- `server/package.json` + `server/package-lock.json` - added missing zod dependency

## Decisions Made
- Zod installed on server (was missing from server/package.json despite all routes needing it)
- Wrong-PIN and non-existent-user both return 401 with same message — prevents user enumeration
- Rate limit uses `express-rate-limit` (already in dependencies from Plan 01)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Installed missing zod server dependency**
- **Found during:** Task 1 (setup route creation)
- **Issue:** `zod` was in client/package.json but not server/package.json; all server routes use Zod for input validation
- **Fix:** Ran `npm install zod` in server/ directory
- **Files modified:** server/package.json, server/package-lock.json
- **Committed in:** d5fe65e

---

**Total deviations:** 1 auto-fixed (1 blocking dependency)
**Impact on plan:** Fix was essential for server to run. No scope creep.

## Issues Encountered
- Stream idle timeout caused agent to terminate before creating SUMMARY.md — code was fully committed (both task commits present in git log). SUMMARY.md created by orchestrator from git log data.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All REST API endpoints ready for Plan 04 (React client) to call
- AUTH, WIZ, JRNY, and COMP backend requirements fully implemented
- Plan 04 (React SPA shell + routing) can proceed

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| server/src/lib/pinUtils.ts | FOUND |
| server/src/middleware/requireAuth.ts | FOUND |
| server/src/middleware/requireAdmin.ts | FOUND |
| server/src/routes/setup.ts | FOUND |
| server/src/routes/auth.ts | FOUND |
| server/src/routes/contributors.ts | FOUND |
| server/src/routes/journeys.ts | FOUND |
| server/src/routes/components.ts | FOUND |
| Commit d5fe65e (Task 1) | FOUND |
| Commit 06e7a8b (Task 2) | FOUND |

---
*Phase: 01-foundation*
*Completed: 2026-05-02*

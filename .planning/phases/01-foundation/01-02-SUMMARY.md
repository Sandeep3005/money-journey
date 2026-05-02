---
phase: 01-foundation
plan: 02
subsystem: database
tags: [sqlite, better-sqlite3, migrations, schema, typescript, express]

# Dependency graph
requires:
  - 01-01 (monorepo scaffold — server/src/index.ts entrypoint exists)
provides:
  - better-sqlite3 singleton with WAL mode and foreign_keys ON (server/src/db/index.ts)
  - Hand-rolled idempotent migration runner using _migrations tracking table
  - 5-table SQLite schema: contributors, journeys, journey_contributors, components, app_settings
  - TypeScript interfaces for all DB tables + SessionUser + Express Request augmentation
affects:
  - 01-03 (auth routes — need contributors table + SessionUser type)
  - 01-04 (journey/component routes — need all 5 tables + DbComponent/DbJourney types)
  - 01-05 (wizard — needs app_settings.setup_complete seed row)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "ESM import.meta.dirname for SQL file path resolution in migration runner"
    - "db.transaction()() wrapper for atomic migration application (exec + record in one txn)"
    - "SET approach: _migrations tracking table with UNIQUE filename constraint for idempotency"
    - "NNN_ prefix file naming guarantees alphabetical = chronological migration order"

key-files:
  created:
    - server/src/db/index.ts (better-sqlite3 singleton with WAL + foreign_keys pragmas)
    - server/src/db/migrate.ts (hand-rolled migration runner, exports runMigrations())
    - server/src/db/migrations/001_initial_schema.sql (5-table schema + app_settings seed)
    - server/src/types/db.ts (TS interfaces: DbContributor, DbJourney, DbJourneyContributor, DbComponent, DbAppSetting, SessionUser + Express Request module augmentation)
  modified:
    - server/src/index.ts (replaced TODO stub with real runMigrations() import and call)
    - .gitignore (added server/data/ to prevent committing local dev DB files)

key-decisions:
  - "Hand-rolled migration runner chosen — better-sqlite3-migrations package does not exist on npm (verified 404)"
  - "db.transaction()() pattern wraps exec+record atomically — if SQL fails, filename is not recorded and migration retries on next startup"
  - "import.meta.dirname (ESM) used for migrations/ path resolution — not __dirname (CJS)"
  - "server/data/ added to .gitignore — local dev runs create DB in server/ CWD, not project root"

# Metrics
duration: 4min
completed: 2026-05-02
---

# Phase 1 Plan 02: Database Schema and Migration Runner Summary

**SQLite database layer complete: better-sqlite3 singleton with WAL mode, hand-rolled idempotent migration runner, 5-table schema with CHECK constraints and FK cascades, and TypeScript interfaces for all tables**

## Performance

- **Duration:** 4 min
- **Started:** 2026-05-02T06:14:49Z
- **Completed:** 2026-05-02T06:18:27Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments

- `server/src/db/index.ts`: Exports a better-sqlite3 `db` singleton. On first import, opens (or creates) the DB file at `DB_PATH`, applies `journal_mode = WAL` and `foreign_keys = ON` pragmas, and ensures the data directory exists.
- `server/src/db/migrate.ts`: Exports `runMigrations()` — reads `*.sql` files from `migrations/` sorted alphabetically, tracks applied files in `_migrations`, wraps each in a `db.transaction()` for atomicity. Idempotent: restarts produce no errors.
- `server/src/db/migrations/001_initial_schema.sql`: 5 tables — contributors (with role CHECK), journeys (journey_type CHECK, target_amount > 0), journey_contributors (composite PK + both FK ON DELETE CASCADE), components (nominee_applicable CHECK 0|1, nominee_status CHECK 3-way enum), app_settings (seeded with setup_complete=false, setup_version=1).
- `server/src/types/db.ts`: TypeScript interfaces for all 5 tables plus `SessionUser` and `declare module 'express-serve-static-core'` augmentation so `req.sessionUser` is typed in route handlers.
- `server/src/index.ts`: TODO stub replaced with real `runMigrations()` import and call — migrations run before any request is handled.

## Task Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create better-sqlite3 singleton and migration runner | `453bc77` | server/src/db/index.ts, server/src/db/migrate.ts, server/src/index.ts |
| 2 | Write initial schema migration SQL and TypeScript DB types | `836cc9f` | server/src/db/migrations/001_initial_schema.sql, server/src/types/db.ts |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing gitignore] Added server/data/ to .gitignore**
- **Found during:** Post-commit untracked file check after Task 2
- **Issue:** Running the server locally from within the `server/` directory creates `server/data/money-journey.db` (because `process.cwd()` is `server/`). The existing `.gitignore` only covered `data/` at the repo root.
- **Fix:** Added `server/data/` to `.gitignore` to prevent accidentally committing local dev DB files.
- **Files modified:** `.gitignore`
- **Committed in:** final metadata commit

## Known Stubs

None — this plan creates infrastructure only (DB layer, types). No UI or data-display logic.

## Threat Flags

No new threat surface introduced beyond what is documented in the plan's threat model. All SQL writes in `migrate.ts` operate on committed build artifacts (`.sql` files), not user input. `db.exec()` is used only for migration SQL files. Plan 03 route handlers must use `db.prepare().run(params)` for all user-supplied data (T-02-01 mitigation deferred to Plan 03).

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| server/src/db/index.ts | FOUND |
| server/src/db/migrate.ts | FOUND |
| server/src/db/migrations/001_initial_schema.sql | FOUND |
| server/src/types/db.ts | FOUND |
| server/src/index.ts (runMigrations call) | FOUND |
| Commit 453bc77 | FOUND |
| Commit 836cc9f | FOUND |
| TypeScript compiles without errors | PASSED |
| Server starts and applies migration on first run | PASSED |

---
*Phase: 01-foundation*
*Completed: 2026-05-02*

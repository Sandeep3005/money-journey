-- Migration 001: Initial schema for Money Journey
-- Tables: contributors, journeys, journey_contributors, components, app_settings
--
-- Requirements covered:
--   AUTH-01, AUTH-02, AUTH-04, AUTH-05, AUTH-07, AUTH-08 → contributors table + journey_contributors
--   JRNY-01 → journeys table (journey_type, journey_subtype)
--   COMP-01 → instrument_name, instrument_type, current_amount, start_date, maturity_date
--   COMP-02 → instrument_id (FD account number, folio number, etc.)
--   COMP-03 → nominee_status enum (done / not_done / not_applicable)
--   COMP-05 → nominee_name, nominee_relationship (revealed when nominee_status = 'done')
--   COMP-06 → nominee_applicable flag (nominee red flag only when applicable=1 AND status=not_done)

-- ── Contributors ──────────────────────────────────────────────────────────────
-- Stores all contributors including the mandatory admin (D-19, AUTH-01).
-- D-17: PIN stored as bcrypt hash — direct .db inspection shows only hashes.
-- role CHECK ensures only two valid values at the DB level (T-02-05 defence-in-depth).
CREATE TABLE contributors (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  role       TEXT    NOT NULL CHECK(role IN ('admin', 'contributor')),
  pin_hash   TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── Journeys ──────────────────────────────────────────────────────────────────
-- JRNY-01: journey_type distinguishes long-term (Retirement, Education) from
-- short-term (Buy PC, Buy Mobile) goals. journey_subtype is free-text for
-- sub-categorisation (e.g. 'Retirement' within 'long').
-- target_amount > 0 CHECK prevents zero or negative goals.
CREATE TABLE journeys (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  journey_type    TEXT    NOT NULL CHECK(journey_type IN ('long', 'short')),
  journey_subtype TEXT,
  target_amount   REAL    NOT NULL CHECK(target_amount > 0),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── Journey Contributors (many-to-many) ───────────────────────────────────────
-- AUTH-07: tracks which contributors are part of which journeys so non-admin
-- contributors can only access data entry pages for journeys they are part of.
-- Composite PK prevents duplicate assignments.
-- ON DELETE CASCADE: removing a journey or contributor cleans up this join table.
CREATE TABLE journey_contributors (
  journey_id     INTEGER NOT NULL REFERENCES journeys(id)     ON DELETE CASCADE,
  contributor_id INTEGER NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  PRIMARY KEY (journey_id, contributor_id)
);

-- ── Components ────────────────────────────────────────────────────────────────
-- Each component is a single investment instrument within a journey owned by
-- exactly one contributor (COMP-07, AUTH-08).
--
-- COMP-01: instrument_name, instrument_type, current_amount, start_date, maturity_date
-- COMP-02: instrument_id (FD account number, MF folio, etc.) — optional TEXT
-- COMP-03: nominee_status enum — one of done / not_done / not_applicable
-- COMP-05: nominee_name, nominee_relationship — captured when nominee_status = 'done'
-- COMP-06: nominee_applicable — when 0, the nominee red flag is never shown even if
--          nominee_status = 'not_done'. Allows per-instrument-type opt-out.
--
-- Security (T-02-01): All writes to this table in Plan 03 MUST use
-- db.prepare().run(params) — never db.exec() with user-supplied strings.
CREATE TABLE components (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  journey_id           INTEGER NOT NULL REFERENCES journeys(id)     ON DELETE CASCADE,
  contributor_id       INTEGER NOT NULL REFERENCES contributors(id),
  instrument_name      TEXT    NOT NULL,
  instrument_type      TEXT    NOT NULL,
  instrument_id        TEXT,
  current_amount       REAL    NOT NULL DEFAULT 0 CHECK(current_amount >= 0),
  start_date           TEXT,
  maturity_date        TEXT,
  nominee_applicable   INTEGER NOT NULL DEFAULT 1 CHECK(nominee_applicable IN (0, 1)),
  nominee_status       TEXT    NOT NULL DEFAULT 'not_done'
                                 CHECK(nominee_status IN ('done', 'not_done', 'not_applicable')),
  nominee_name         TEXT,
  nominee_relationship TEXT,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── App Settings ──────────────────────────────────────────────────────────────
-- Key-value store for application-wide flags and configuration.
-- WIZ-01: setup_complete gates dashboard access — checked by GET /api/setup/status.
-- setup_version tracks the wizard version for future migration of settings structure.
CREATE TABLE app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Seed default settings — must be present immediately after schema creation.
-- setup_complete = 'false' → app will redirect to /setup on first open (WIZ-01, D-20, D-21).
INSERT INTO app_settings (key, value) VALUES ('setup_complete', 'false');
INSERT INTO app_settings (key, value) VALUES ('setup_version', '1');

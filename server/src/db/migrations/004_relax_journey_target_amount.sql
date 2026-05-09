-- Migration 004: Relax journeys.target_amount constraint from > 0 to >= 0
--
-- Auto-linked journeys (Provident Fund, Employee Stock) created by the income
-- save route have no user-defined target, so they are inserted with target_amount = 0.
-- The original CHECK(target_amount > 0) blocks those inserts.
-- SQLite cannot DROP a CHECK constraint directly — table must be recreated.

PRAGMA foreign_keys = OFF;

CREATE TABLE journeys_new (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  journey_type    TEXT    NOT NULL CHECK(journey_type IN ('long', 'short')),
  journey_subtype TEXT,
  target_amount   REAL    NOT NULL CHECK(target_amount >= 0),
  target_date     TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO journeys_new SELECT * FROM journeys;

DROP TABLE journeys;
ALTER TABLE journeys_new RENAME TO journeys;

PRAGMA foreign_keys = ON;

-- Migration 007: Create ef_components table for multi-component Emergency Fund
-- The emergency_fund singleton row is kept for target config (target_months, monthly_expenses, target_amount).
-- current_amount on the singleton is deprecated; the API now computes it as SUM(ef_components.current_amount).
CREATE TABLE ef_components (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  contributor_id       INTEGER NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  instrument_type      TEXT    NOT NULL CHECK(instrument_type IN ('savings_account', 'fd', 'liquid_mf', 'other')),
  current_amount       REAL    NOT NULL DEFAULT 0 CHECK(current_amount >= 0),
  institution_name     TEXT,
  maturity_date        TEXT,
  nominee_applicable   INTEGER NOT NULL DEFAULT 0 CHECK(nominee_applicable IN (0, 1)),
  nominee_name         TEXT,
  nominee_relationship TEXT,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

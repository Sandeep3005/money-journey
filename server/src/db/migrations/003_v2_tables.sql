-- Migration 003: v2 schema additions for Money Journey v2
-- New sections: Income, Loans, Wishes, Emergency Fund, Life Insurance, Health Insurance
--
-- Two data tiers:
--   Household: loans, emergency_fund, health_insurance (shared across all contributors)
--   Individual: income, life_insurance (per contributor)
--
-- The existing contributors, journeys, journey_contributors, components tables (001/002)
-- remain and represent the Investments section (long-term / short-term tabs).

-- ── Income ────────────────────────────────────────────────────────────────────
-- Constant monthly figures entered once per contributor.
-- pf_contribution and barclays_stock_amount are used by the auto-link feature:
-- when non-zero, the server auto-creates/syncs matching component rows in the
-- journeys/components tables (Investment section) on each income save.
-- One row per contributor (UNIQUE on contributor_id).
CREATE TABLE income (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  contributor_id        INTEGER NOT NULL UNIQUE REFERENCES contributors(id) ON DELETE CASCADE,
  net_take_home         REAL    NOT NULL DEFAULT 0 CHECK(net_take_home >= 0),
  income_tax_tds        REAL    NOT NULL DEFAULT 0 CHECK(income_tax_tds >= 0),
  pf_contribution       REAL    NOT NULL DEFAULT 0 CHECK(pf_contribution >= 0),
  barclays_stock_amount REAL    NOT NULL DEFAULT 0 CHECK(barclays_stock_amount >= 0),
  created_at            TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── Loans ─────────────────────────────────────────────────────────────────────
-- Household debts. contributor_id is the primary borrower/account holder.
-- loan_type CHECK covers common Indian household loan categories.
-- outstanding_amount decreases over time; emi_amount is the fixed monthly payment.
CREATE TABLE loans (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  name               TEXT    NOT NULL,
  loan_type          TEXT    NOT NULL CHECK(loan_type IN (
                       'home_loan', 'personal_loan', 'car_loan',
                       'education_loan', 'gold_loan', 'other'
                     )),
  lender             TEXT,
  principal_amount   REAL    NOT NULL DEFAULT 0 CHECK(principal_amount >= 0),
  outstanding_amount REAL    NOT NULL DEFAULT 0 CHECK(outstanding_amount >= 0),
  emi_amount         REAL    NOT NULL DEFAULT 0 CHECK(emi_amount >= 0),
  start_date         TEXT,
  end_date           TEXT,
  contributor_id     INTEGER NOT NULL REFERENCES contributors(id),
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── Wishes ────────────────────────────────────────────────────────────────────
-- Save-to-spend goals (phone, TV, trip). NOT investments — money is saved then spent.
-- monthly_saving is the target monthly contribution; feeds into Plan as monthly outflow.
-- current_amount tracks how much has been set aside so far.
-- sort_order controls display priority in the Wishes screen.
CREATE TABLE wishes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  target_amount   REAL    NOT NULL CHECK(target_amount > 0),
  monthly_saving  REAL    NOT NULL DEFAULT 0 CHECK(monthly_saving >= 0),
  current_amount  REAL    NOT NULL DEFAULT 0 CHECK(current_amount >= 0),
  target_date     TEXT,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  check_on_track  INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── Emergency Fund ────────────────────────────────────────────────────────────
-- Household singleton — at most one row. Enforced by the CHECK on id = 1.
-- target_months: how many months of expenses the fund should cover (e.g. 6).
-- monthly_expenses: baseline household monthly spend used to compute the target amount.
-- target_amount (computed): monthly_expenses × target_months — stored for query convenience.
CREATE TABLE emergency_fund (
  id                INTEGER PRIMARY KEY CHECK(id = 1),
  target_months     INTEGER NOT NULL DEFAULT 6 CHECK(target_months > 0),
  monthly_expenses  REAL    NOT NULL DEFAULT 0 CHECK(monthly_expenses >= 0),
  target_amount     REAL    NOT NULL DEFAULT 0 CHECK(target_amount >= 0),
  current_amount    REAL    NOT NULL DEFAULT 0 CHECK(current_amount >= 0),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Seed the singleton row so routes can always UPDATE rather than INSERT OR REPLACE.
INSERT INTO emergency_fund (id, target_months, monthly_expenses, target_amount, current_amount)
VALUES (1, 6, 0, 0, 0);

-- ── Life Insurance ────────────────────────────────────────────────────────────
-- Per contributor — one policy per row (a contributor may have multiple policies).
-- premium_frequency CHECK matches common Indian policy billing cycles.
-- nominee fields are nullable: captured once the policy details are known.
CREATE TABLE life_insurance (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  contributor_id       INTEGER NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  policy_name          TEXT    NOT NULL,
  insurer              TEXT,
  sum_assured          REAL    NOT NULL DEFAULT 0 CHECK(sum_assured >= 0),
  annual_premium       REAL    NOT NULL DEFAULT 0 CHECK(annual_premium >= 0),
  premium_frequency    TEXT    NOT NULL DEFAULT 'annually'
                                 CHECK(premium_frequency IN ('monthly', 'quarterly', 'half_yearly', 'annually')),
  start_date           TEXT,
  maturity_date        TEXT,
  nominee_name         TEXT,
  nominee_relationship TEXT,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ── Health Insurance ──────────────────────────────────────────────────────────
-- Household family floater — one active policy at a time (singleton enforced by id = 1).
-- members_json: JSON array of member names covered under the floater (e.g. '["Sandeep","Priya"]').
-- Use CHECK(id = 1) to prevent accidental second-row inserts.
CREATE TABLE health_insurance (
  id             INTEGER PRIMARY KEY CHECK(id = 1),
  policy_name    TEXT,
  insurer        TEXT,
  sum_assured    REAL    NOT NULL DEFAULT 0 CHECK(sum_assured >= 0),
  annual_premium REAL    NOT NULL DEFAULT 0 CHECK(annual_premium >= 0),
  renewal_date   TEXT,
  members_json   TEXT    NOT NULL DEFAULT '[]',
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Seed the singleton row.
INSERT INTO health_insurance (id, sum_assured, annual_premium, members_json)
VALUES (1, 0, 0, '[]');

-- ── Update app_settings for v2 ────────────────────────────────────────────────
UPDATE app_settings SET value = '2' WHERE key = 'setup_version';

-- Migration 012: Add 'credit_card' loan type
-- Recreates the loans table with the updated CHECK constraint.
-- Uses explicit column list to avoid column-order mismatches.
-- PRAGMA:foreign_keys_off

CREATE TABLE IF NOT EXISTS loans_new (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  name               TEXT    NOT NULL,
  loan_type          TEXT    NOT NULL CHECK(loan_type IN (
                       'home_loan', 'personal_loan', 'car_loan',
                       'education_loan', 'gold_loan', 'credit_card', 'other'
                     )),
  lender             TEXT,
  principal_amount   REAL    NOT NULL DEFAULT 0 CHECK(principal_amount >= 0),
  outstanding_amount REAL    NOT NULL DEFAULT 0 CHECK(outstanding_amount >= 0),
  emi_amount         REAL    NOT NULL DEFAULT 0 CHECK(emi_amount >= 0),
  interest_rate      REAL,
  months_remaining   INTEGER,
  start_date         TEXT,
  end_date           TEXT,
  contributor_id     INTEGER NOT NULL REFERENCES contributors(id),
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Copy data with explicit column mapping (safe regardless of source column order)
INSERT OR IGNORE INTO loans_new (id, name, loan_type, lender, principal_amount, outstanding_amount,
  emi_amount, interest_rate, months_remaining, start_date, end_date, contributor_id, created_at, updated_at)
SELECT id, name, loan_type, lender, principal_amount, outstanding_amount,
  emi_amount, interest_rate, months_remaining, start_date, end_date, contributor_id, created_at, updated_at
FROM loans;

DROP TABLE IF EXISTS loans;
ALTER TABLE loans_new RENAME TO loans;

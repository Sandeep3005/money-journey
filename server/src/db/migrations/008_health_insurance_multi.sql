-- Migration 008: Create health_insurance_policies table (multi-policy, per contributor).
-- Replaces the singleton health_insurance table which is kept but no longer used by the app.
CREATE TABLE health_insurance_policies (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  contributor_id INTEGER NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  policy_name    TEXT,
  insurer        TEXT,
  sum_assured    REAL    NOT NULL DEFAULT 0 CHECK(sum_assured >= 0),
  annual_premium REAL    NOT NULL DEFAULT 0 CHECK(annual_premium >= 0),
  renewal_date   TEXT,
  members_json   TEXT    NOT NULL DEFAULT '[]',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Migrate existing singleton data (if any) to the new table, assigned to the admin contributor.
INSERT INTO health_insurance_policies (contributor_id, policy_name, insurer, sum_assured, annual_premium, renewal_date, members_json)
SELECT
  (SELECT id FROM contributors WHERE role = 'admin' LIMIT 1),
  policy_name, insurer, sum_assured, annual_premium, renewal_date, members_json
FROM health_insurance
WHERE (sum_assured > 0 OR policy_name IS NOT NULL)
  AND (SELECT id FROM contributors WHERE role = 'admin' LIMIT 1) IS NOT NULL;

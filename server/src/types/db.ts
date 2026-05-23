/**
 * server/src/types/db.ts — TypeScript interfaces for better-sqlite3 query results
 *
 * Each interface mirrors a database table exactly.
 * better-sqlite3 returns column values as: string | number | null | Buffer
 * (per @types/better-sqlite3 docs — INTEGER → number, TEXT → string, REAL → number, BLOB → Buffer)
 *
 * Used by route handlers (Plan 03) for type-safe DB query result casting:
 *   const row = db.prepare('SELECT * FROM contributors WHERE id = ?').get(id) as DbContributor;
 *
 * INTEGER booleans (nominee_applicable): SQLite has no boolean type — stored as 0 or 1.
 * TypeScript represents this as the literal union `0 | 1` for compile-time safety.
 */

// ── Contributors ──────────────────────────────────────────────────────────────
// Mirrors the `contributors` table (AUTH-01–08, D-17).
// pin_hash is a bcrypt hash — never expose it in API responses.
export interface DbContributor {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
  pin_hash: string;
  created_at: string;
}

// ── Journeys ──────────────────────────────────────────────────────────────────
// Mirrors the `journeys` table (JRNY-01).
// journey_subtype is optional (nullable) — maps to string | null.
export interface DbJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  journey_subtype: string | null;
  target_amount: number;
  target_date: string | null;
  created_at: string;
  updated_at: string;
}

// ── Dashboard Journey (API response) ─────────────────────────────────────────
// Extends DbJourney with aggregated fields computed by the dashboard SQL query.
// current_total:   SUM(components.current_amount) — 0 when journey has no components.
// component_count: COUNT of component rows for this journey.
// flag_count:      count of components where nominee_applicable = 1 AND nominee_status = 'not_done'.
// contributors:    comma-separated contributor names (GROUP_CONCAT) for the meta line.
// All four fields are NUMBER / STRING from better-sqlite3 synchronous aggregates.
export interface DashboardJourney extends DbJourney {
  current_total: number;
  component_count: number;
  flag_count: number;
  contributors: string | null;
}

// ── Report types (GET /api/journeys/report) ───────────────────────────────────
export interface ReportComponent {
  instrument_name: string;
  instrument_type: string;
  current_amount: number;
  instrument_id: string | null;
  start_date: string | null;
  maturity_date: string | null;
  nominee_applicable: 0 | 1;
  nominee_status: 'done' | 'not_done' | 'not_applicable';
  nominee_name: string | null;
  nominee_relationship: string | null;
  contributor_name: string;
}

export interface ReportJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  target_amount: number;
  target_date: string | null;
  current_total: number;
  components: ReportComponent[];
}

// ── Journey Contributors ───────────────────────────────────────────────────────
// Mirrors the `journey_contributors` join table (AUTH-07).
// Both columns are foreign keys forming a composite primary key.
export interface DbJourneyContributor {
  journey_id: number;
  contributor_id: number;
}

// ── Components ────────────────────────────────────────────────────────────────
// Mirrors the `components` table (COMP-01–07).
// Optional TEXT columns are nullable: instrument_id, start_date, maturity_date,
// nominee_name, nominee_relationship.
// nominee_applicable: SQLite INTEGER 0 | 1 (not a JS boolean).
// nominee_status: constrained enum matching the DB CHECK constraint.
export interface DbComponent {
  id: number;
  journey_id: number;
  contributor_id: number;
  instrument_name: string;
  instrument_type: string;
  instrument_id: string | null;
  current_amount: number;
  monthly_sip: number;
  start_date: string | null;
  maturity_date: string | null;
  nominee_applicable: 0 | 1;
  nominee_status: 'done' | 'not_done' | 'not_applicable';
  nominee_name: string | null;
  nominee_relationship: string | null;
  created_at: string;
  updated_at: string;
}

// ── App Settings ──────────────────────────────────────────────────────────────
// Mirrors the `app_settings` key-value table (WIZ-01).
// Key-value pairs: both columns are TEXT (value is always a string).
export interface DbAppSetting {
  key: string;
  value: string;
}

// ── Session User ──────────────────────────────────────────────────────────────
// Subset of DbContributor attached to requests after requireAuth middleware validates
// the x-session-user-id header (RESEARCH.md pattern 10, AUTH-04).
// Intentionally excludes pin_hash — never expose credential material in session state.
export interface SessionUser {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

// ── Income ────────────────────────────────────────────────────────────────────
// Mirrors the `income` table — one row per contributor, constant monthly figures.
export interface DbIncome {
  id: number;
  contributor_id: number;
  net_take_home: number;
  income_tax_tds: number;
  pf_contribution: number;
  barclays_stock_amount: number;
  created_at: string;
  updated_at: string;
}

// ── Loans ─────────────────────────────────────────────────────────────────────
// Mirrors the `loans` table — household debts, one row per loan.
export interface DbLoan {
  id: number;
  name: string;
  loan_type: 'home_loan' | 'personal_loan' | 'car_loan' | 'education_loan' | 'gold_loan' | 'credit_card' | 'other';
  lender: string | null;
  principal_amount: number;
  outstanding_amount: number;
  emi_amount: number;
  interest_rate: number | null;
  months_remaining: number | null;
  emi_date: number | null;
  last_emi_applied_month: string | null;
  start_date: string | null;
  end_date: string | null;
  contributor_id: number;
  created_at: string;
  updated_at: string;
}

// ── EF Components ─────────────────────────────────────────────────────────────
// Mirrors the `ef_components` table — per-instrument emergency fund holdings.
export interface DbEFComponent {
  id: number;
  contributor_id: number;
  instrument_type: 'savings_account' | 'fd' | 'liquid_mf' | 'other';
  institution_name: string | null;
  current_amount: number;
  maturity_amount: number | null;
  maturity_date: string | null;
  nominee_applicable: 0 | 1;
  nominee_name: string | null;
  nominee_relationship: string | null;
  created_at: string;
  updated_at: string;
}

// ── Health Insurance Policies ─────────────────────────────────────────────────
// Mirrors the `health_insurance_policies` table — multi-policy, per contributor.
export interface DbHealthPolicy {
  id: number;
  contributor_id: number;
  policy_name: string | null;
  insurer: string | null;
  sum_assured: number;
  annual_premium: number;
  renewal_date: string | null;
  members_json: string;
  created_at: string;
  updated_at: string;
}

// ── Wishes ────────────────────────────────────────────────────────────────────
// Mirrors the `wishes` table — save-to-spend goals, not investments.
export interface DbWish {
  id: number;
  name: string;
  target_amount: number;
  monthly_saving: number;
  current_amount: number;
  target_date: string | null;
  interest_rate: number | null;
  monthly_debit_date: number | null;
  check_on_track: 0 | 1;
  sort_order: number;
  contributor_id: number | null;
  created_at: string;
  updated_at: string;
}

// ── Emergency Fund ────────────────────────────────────────────────────────────
// Mirrors the `emergency_fund` table — household singleton (id always 1).
export interface DbEmergencyFund {
  id: 1;
  target_months: number;
  monthly_expenses: number;
  target_amount: number;
  current_amount: number;
  updated_at: string;
}

// ── Life Insurance ────────────────────────────────────────────────────────────
// Mirrors the `life_insurance` table — per contributor, one row per policy.
export interface DbLifeInsurance {
  id: number;
  contributor_id: number;
  policy_name: string;
  insurer: string | null;
  sum_assured: number;
  annual_premium: number;
  premium_frequency: 'monthly' | 'quarterly' | 'half_yearly' | 'annually';
  start_date: string | null;
  maturity_date: string | null;
  nominee_name: string | null;
  nominee_relationship: string | null;
  created_at: string;
  updated_at: string;
}

// ── Health Insurance ──────────────────────────────────────────────────────────
// Mirrors the `health_insurance` table — household singleton (id always 1).
// members_json is a JSON-serialised string[] stored as TEXT.
export interface DbHealthInsurance {
  id: 1;
  policy_name: string | null;
  insurer: string | null;
  sum_assured: number;
  annual_premium: number;
  renewal_date: string | null;
  members_json: string;
  updated_at: string;
}

// ── SIP Records ───────────────────────────────────────────────────────────────
// Mirrors the `sip_records` table — one row per component per month when invested.
export interface DbSipRecord {
  id: number;
  component_id: number;
  month: string;        // 'YYYY-MM'
  invested_at: string;
}

// ── Telegram Messages ─────────────────────────────────────────────────────────
// Mirrors the `telegram_messages` table — log of all incoming bot messages.
export interface DbTelegramMessage {
  id: number;
  received_at: string;
  raw_text: string;
  status: 'processed' | 'failed';
  reason: string | null;
  component_id: number | null;
  month: string | null;   // 'YYYY-MM'
  action: 'mark' | 'undo' | null;
  dismissed: 0 | 1;
}

// ── Express Request Augmentation ──────────────────────────────────────────────
// Extends the Express Request type to carry `sessionUser` after requireAuth runs.
// Route handlers can access `req.sessionUser` with full type safety (Plan 03).
// Uses `declare module` to merge with the existing express-serve-static-core types
// (the canonical extension point per Express + TypeScript docs).
declare module 'express-serve-static-core' {
  interface Request {
    sessionUser?: SessionUser;
  }
}

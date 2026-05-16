import { Router } from 'express';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import type { DashboardJourney, DbWish } from '../types/db.js';

const router = Router();
router.use(requireAuth);

// GET /api/dashboard — v2 summary: net worth, monthly surplus, wishes on track, section health, alerts
router.get('/', (req, res) => {
  const isAdmin = req.sessionUser!.role === 'admin';

  // ── Investments (journeys enriched with component totals and nominee flags) ──
  const SQL_JOURNEYS_ADMIN = `
    SELECT j.*,
      COALESCE(SUM(c.current_amount), 0)                                          AS current_total,
      COUNT(c.id)                                                                  AS component_count,
      COUNT(CASE WHEN c.nominee_applicable = 1
                  AND c.nominee_status = 'not_done' THEN 1 END)                  AS flag_count,
      GROUP_CONCAT(DISTINCT contrib.name)                                          AS contributors
    FROM journeys j
    LEFT JOIN components c    ON c.journey_id     = j.id
    LEFT JOIN contributors contrib ON contrib.id  = c.contributor_id
    GROUP BY j.id
    ORDER BY j.name ASC
  `;
  const SQL_JOURNEYS_CONTRIBUTOR = `
    SELECT j.*,
      COALESCE(SUM(c.current_amount), 0)                                          AS current_total,
      COUNT(c.id)                                                                  AS component_count,
      COUNT(CASE WHEN c.nominee_applicable = 1
                  AND c.nominee_status = 'not_done' THEN 1 END)                  AS flag_count,
      GROUP_CONCAT(DISTINCT contrib.name)                                          AS contributors
    FROM journeys j
    INNER JOIN journey_contributors jc ON jc.journey_id = j.id
    LEFT JOIN components c             ON c.journey_id   = j.id
    LEFT JOIN contributors contrib     ON contrib.id     = c.contributor_id
    WHERE jc.contributor_id = ?
    GROUP BY j.id
    ORDER BY j.name ASC
  `;
  const journeys = (isAdmin
    ? db.prepare(SQL_JOURNEYS_ADMIN).all()
    : db.prepare(SQL_JOURNEYS_CONTRIBUTOR).all(req.sessionUser!.id)
  ) as DashboardJourney[];

  const totalInvestments = journeys.reduce((s, j) => s + j.current_total, 0);

  // ── Emergency fund ────────────────────────────────────────────────────────────
  const efRow = db.prepare('SELECT target_amount FROM emergency_fund WHERE id = 1').get() as {
    target_amount: number;
  };
  const { ef_current } = db.prepare(
    'SELECT COALESCE(SUM(current_amount), 0) AS ef_current FROM ef_components'
  ).get() as { ef_current: number };
  const ef = { target_amount: efRow.target_amount, current_amount: ef_current };

  // ── Loans ────────────────────────────────────────────────────────────────────
  const { total_outstanding, total_emi, loan_count } = db.prepare(`
    SELECT
      COALESCE(SUM(outstanding_amount), 0) AS total_outstanding,
      COALESCE(SUM(emi_amount), 0)         AS total_emi,
      COUNT(*)                              AS loan_count
    FROM loans
  `).get() as { total_outstanding: number; total_emi: number; loan_count: number };

  // ── Net worth = investments + emergency fund − loan liabilities ──────────────
  const net_worth = totalInvestments + ef.current_amount - total_outstanding;

  // ── Monthly surplus = total income − loan EMIs − wish savings ────────────────
  const { total_income } = db.prepare(
    'SELECT COALESCE(SUM(net_take_home), 0) AS total_income FROM income'
  ).get() as { total_income: number };

  const { total_wish_savings } = db.prepare(
    'SELECT COALESCE(SUM(monthly_saving), 0) AS total_wish_savings FROM wishes'
  ).get() as { total_wish_savings: number };

  const { total_monthly_sip } = db.prepare(
    'SELECT COALESCE(SUM(monthly_sip), 0) AS total_monthly_sip FROM components'
  ).get() as { total_monthly_sip: number };

  const monthly_surplus = total_income - total_emi - total_wish_savings - total_monthly_sip;

  // ── Wishes on track ──────────────────────────────────────────────────────────
  // A wish is on-track if: projected amount (current + months_left × monthly_saving) >= target.
  // Wishes with no target_date are on-track when monthly_saving > 0 (direction is positive).
  const wishes = db.prepare('SELECT * FROM wishes ORDER BY sort_order ASC, id ASC').all() as DbWish[];
  const today = new Date();
  let wishes_on_track = 0;
  for (const w of wishes) {
    if (w.check_on_track === 0) {
      wishes_on_track++;
      continue;
    }
    
    if (!w.target_date) {
      if (w.monthly_saving > 0) wishes_on_track++;
      continue;
    }
    const target = new Date(w.target_date);
    const monthsLeft = Math.max(
      0,
      (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth())
    );
    if (w.current_amount + w.monthly_saving * monthsLeft >= w.target_amount) wishes_on_track++;
  }

  // ── Section health ───────────────────────────────────────────────────────────
  // Emergency fund
  let ef_health: 'healthy' | 'incomplete' | 'missing';
  if (ef.target_amount > 0 && ef.current_amount >= ef.target_amount) ef_health = 'healthy';
  else if (ef.current_amount > 0) ef_health = 'incomplete';
  else ef_health = 'missing';

  // Life insurance — compare contributors with at least one policy vs total contributors
  const { total_contributors } = db.prepare(
    'SELECT COUNT(*) AS total_contributors FROM contributors'
  ).get() as { total_contributors: number };
  const { covered_contributors } = db.prepare(
    'SELECT COUNT(DISTINCT contributor_id) AS covered_contributors FROM life_insurance'
  ).get() as { covered_contributors: number };
  let li_health: 'healthy' | 'incomplete' | 'missing';
  if (covered_contributors === 0) li_health = 'missing';
  else if (covered_contributors < total_contributors) li_health = 'incomplete';
  else li_health = 'healthy';

  // Health insurance — healthy if sum_assured > 0
  const { hi_sum } = db.prepare(
    'SELECT sum_assured AS hi_sum FROM health_insurance WHERE id = 1'
  ).get() as { hi_sum: number };
  const hi_health: 'healthy' | 'missing' = hi_sum > 0 ? 'healthy' : 'missing';

  // Investments — healthy if every journey has at least one component
  const journeyCount = journeys.length;
  const journeysWithComponents = journeys.filter(j => j.component_count > 0).length;
  let inv_health: 'healthy' | 'incomplete' | 'missing';
  if (journeyCount === 0) inv_health = 'missing';
  else if (journeysWithComponents < journeyCount) inv_health = 'incomplete';
  else inv_health = 'healthy';

  // ── Alerts ───────────────────────────────────────────────────────────────────
  const alerts: string[] = [];
  const totalFlags = journeys.reduce((s, j) => s + j.flag_count, 0);
  if (totalFlags > 0) {
    alerts.push(`${totalFlags} investment component${totalFlags > 1 ? 's are' : ' is'} missing a nominee`);
  }
  if (ef_health === 'missing') alerts.push('Emergency fund not set up');
  else if (ef_health === 'incomplete') alerts.push('Emergency fund is below target');
  if (li_health === 'missing') alerts.push('No life insurance policies recorded');
  else if (li_health === 'incomplete') alerts.push('Some contributors have no life insurance');
  if (hi_health === 'missing') alerts.push('Health insurance not set up');
  if (monthly_surplus < 0) alerts.push('Monthly outflows exceed total income — review loans and wish savings');

  res.json({
    net_worth,
    monthly_surplus,
    total_income,
    total_emi,
    total_wish_savings,
    total_outstanding,
    loan_count,
    wishes_on_track,
    wishes_total: wishes.length,
    section_health: {
      emergency_fund: ef_health,
      life_insurance: li_health,
      health_insurance: hi_health,
      investments: inv_health,
    },
    alerts,
    journeys,
  });
});

export default router;

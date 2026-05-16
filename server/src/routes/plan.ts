import { Router } from 'express';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();
router.use(requireAuth);

interface PlanJourneyRow {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  target_amount: number;
  target_date: string | null;
  current_total: number;
}

interface PlanComponentRow {
  id: number;
  journey_id: number;
  contributor_id: number;
  contributor_name: string;
  instrument_name: string;
  instrument_type: string;
  monthly_sip: number;
  current_amount: number;
}

// GET /api/plan — SIP components grouped by journey, with household-level surplus totals
router.get('/', (req, res) => {
  const isAdmin = req.sessionUser!.role === 'admin';
  const userId = req.sessionUser!.id;

  // Journeys that have at least one SIP component visible to this user
  // current_total = sum of ALL components in the journey (for progress calculation)
  const journeyRows = (isAdmin
    ? db.prepare(`
        SELECT j.id, j.name, j.journey_type, j.target_amount, j.target_date,
               COALESCE(SUM(c.current_amount), 0) AS current_total
        FROM journeys j
        LEFT JOIN components c ON c.journey_id = j.id
        WHERE j.id IN (SELECT DISTINCT journey_id FROM components WHERE monthly_sip > 0)
        GROUP BY j.id ORDER BY j.name ASC
      `).all()
    : db.prepare(`
        SELECT j.id, j.name, j.journey_type, j.target_amount, j.target_date,
               COALESCE(SUM(c.current_amount), 0) AS current_total
        FROM journeys j
        LEFT JOIN components c ON c.journey_id = j.id
        WHERE j.id IN (
          SELECT DISTINCT journey_id FROM components WHERE monthly_sip > 0 AND contributor_id = ?
        )
        GROUP BY j.id ORDER BY j.name ASC
      `).all(userId)
  ) as PlanJourneyRow[];

  const getSipComps = isAdmin
    ? db.prepare(`
        SELECT c.id, c.journey_id, c.contributor_id, c.instrument_name, c.instrument_type,
               c.monthly_sip, c.current_amount, contrib.name AS contributor_name
        FROM components c
        JOIN contributors contrib ON contrib.id = c.contributor_id
        WHERE c.journey_id = ? AND c.monthly_sip > 0
        ORDER BY c.id ASC
      `)
    : db.prepare(`
        SELECT c.id, c.journey_id, c.contributor_id, c.instrument_name, c.instrument_type,
               c.monthly_sip, c.current_amount, contrib.name AS contributor_name
        FROM components c
        JOIN contributors contrib ON contrib.id = c.contributor_id
        WHERE c.journey_id = ? AND c.monthly_sip > 0 AND c.contributor_id = ?
        ORDER BY c.id ASC
      `);

  const journeys = journeyRows.map(j => {
    const components = (isAdmin
      ? getSipComps.all(j.id)
      : getSipComps.all(j.id, userId)
    ) as PlanComponentRow[];
    return {
      ...j,
      total_monthly_sip: components.reduce((s, c) => s + c.monthly_sip, 0),
      components,
    };
  });

  // Household-level totals (same formula as dashboard — always all contributors)
  const { total_income } = db.prepare(
    'SELECT COALESCE(SUM(net_take_home), 0) AS total_income FROM income'
  ).get() as { total_income: number };

  const { total_emi } = db.prepare(
    'SELECT COALESCE(SUM(emi_amount), 0) AS total_emi FROM loans'
  ).get() as { total_emi: number };

  const { total_wish_savings } = db.prepare(
    'SELECT COALESCE(SUM(monthly_saving), 0) AS total_wish_savings FROM wishes'
  ).get() as { total_wish_savings: number };

  const { total_monthly_sip } = db.prepare(
    'SELECT COALESCE(SUM(monthly_sip), 0) AS total_monthly_sip FROM components'
  ).get() as { total_monthly_sip: number };

  res.json({
    journeys,
    total_income,
    total_emi,
    total_wish_savings,
    total_monthly_sip,
    monthly_surplus: total_income - total_emi - total_wish_savings - total_monthly_sip,
  });
});

// POST /api/plan/journeys/:id/reset-cycle
// Resets all component current_amounts to 0 and sets journey target_date +3 months from today
router.post('/journeys/:id/reset-cycle', (req, res) => {
  const isAdmin = req.sessionUser!.role === 'admin';
  const userId = req.sessionUser!.id;
  const journeyId = Number(req.params.id);

  const journey = db.prepare('SELECT id FROM journeys WHERE id = ?').get(journeyId);
  if (!journey) {
    res.status(404).json({ error: 'Journey not found' });
    return;
  }

  if (!isAdmin) {
    const membership = db.prepare(
      'SELECT 1 FROM journey_contributors WHERE journey_id = ? AND contributor_id = ?'
    ).get(journeyId, userId);
    if (!membership) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
  }

  const now = new Date();
  now.setMonth(now.getMonth() + 3);
  const newTargetDate = now.toISOString().slice(0, 10);

  db.transaction(() => {
    db.prepare(
      "UPDATE components SET current_amount = 0, updated_at = datetime('now') WHERE journey_id = ?"
    ).run(journeyId);
    db.prepare(
      "UPDATE journeys SET target_date = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(newTargetDate, journeyId);
  })();

  res.json({ success: true, new_target_date: newTargetDate });
});

export default router;

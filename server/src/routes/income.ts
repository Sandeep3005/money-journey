import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import type { DbIncome } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const IncomeSchema = z.object({
  net_take_home: z.number().min(0),
  income_tax_tds: z.number().min(0),
  pf_contribution: z.number().min(0),
  barclays_stock_amount: z.number().min(0),
});

// GET /api/income — admin sees all contributors' income; contributor sees only their own
router.get('/', (req, res) => {
  if (req.sessionUser!.role === 'admin') {
    const rows = db.prepare(`
      SELECT i.*, c.name AS contributor_name
      FROM income i
      JOIN contributors c ON c.id = i.contributor_id
      ORDER BY c.name ASC
    `).all();
    res.json(rows);
  } else {
    const row = db.prepare('SELECT * FROM income WHERE contributor_id = ?').get(req.sessionUser!.id) as DbIncome | undefined;
    res.json(row ?? null);
  }
});

// GET /api/income/:contributorId — admin or self
router.get('/:contributorId', (req, res) => {
  const cid = parseInt(req.params.contributorId, 10);
  if (req.sessionUser!.role !== 'admin' && req.sessionUser!.id !== cid) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const row = db.prepare('SELECT * FROM income WHERE contributor_id = ?').get(cid) as DbIncome | undefined;
  if (!row) {
    res.status(404).json({ error: 'Income not found for this contributor' });
    return;
  }
  res.json(row);
});

// PUT /api/income/:contributorId — upsert; admin or self only
router.put('/:contributorId', (req, res) => {
  const cid = parseInt(req.params.contributorId, 10);
  if (req.sessionUser!.role !== 'admin' && req.sessionUser!.id !== cid) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const contributor = db.prepare('SELECT id FROM contributors WHERE id = ?').get(cid);
  if (!contributor) {
    res.status(404).json({ error: 'Contributor not found' });
    return;
  }
  const parseResult = IncomeSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const { net_take_home, income_tax_tds, pf_contribution, barclays_stock_amount } = parseResult.data;

  db.transaction(() => {
    db.prepare(`
      INSERT INTO income (contributor_id, net_take_home, income_tax_tds, pf_contribution, barclays_stock_amount)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(contributor_id) DO UPDATE SET
        net_take_home         = excluded.net_take_home,
        income_tax_tds        = excluded.income_tax_tds,
        pf_contribution       = excluded.pf_contribution,
        barclays_stock_amount = excluded.barclays_stock_amount,
        updated_at            = datetime('now')
    `).run(cid, net_take_home, income_tax_tds, pf_contribution, barclays_stock_amount);

    // Auto-link: non-zero PF → ensure a "Provident Fund" journey + component exists for this contributor
    if (pf_contribution > 0) {
      ensureAutoLinkedComponent(cid, 'Provident Fund', 'PF');
    }
    // Auto-link: non-zero Barclays stock → ensure an "Employee Stock" journey + component exists
    if (barclays_stock_amount > 0) {
      ensureAutoLinkedComponent(cid, 'Employee Stock', 'Stock');
    }
  })();

  const updated = db.prepare('SELECT * FROM income WHERE contributor_id = ?').get(cid) as DbIncome;
  res.json(updated);
});

function ensureAutoLinkedComponent(contributorId: number, journeyName: string, instrumentType: string) {
  let journey = db.prepare(
    "SELECT id FROM journeys WHERE name = ? AND journey_type = 'long'"
  ).get(journeyName) as { id: number } | undefined;

  if (!journey) {
    const r = db.prepare(
      "INSERT INTO journeys (name, journey_type, target_amount) VALUES (?, 'long', 0)"
    ).run(journeyName);
    journey = { id: r.lastInsertRowid as number };
  }

  // Ensure contributor is linked to the journey
  db.prepare(
    'INSERT OR IGNORE INTO journey_contributors (journey_id, contributor_id) VALUES (?, ?)'
  ).run(journey.id, contributorId);

  // Ensure a component exists for this contributor in this journey
  const existing = db.prepare(
    'SELECT id FROM components WHERE journey_id = ? AND contributor_id = ? AND instrument_type = ?'
  ).get(journey.id, contributorId, instrumentType);

  if (!existing) {
    db.prepare(`
      INSERT INTO components
        (journey_id, contributor_id, instrument_name, instrument_type,
         current_amount, nominee_applicable, nominee_status)
      VALUES (?, ?, ?, ?, 0, 1, 'not_done')
    `).run(journey.id, contributorId, journeyName, instrumentType);
  }
}

export default router;

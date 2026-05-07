import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import type { DbLifeInsurance } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const LifeInsuranceSchema = z.object({
  contributor_id: z.number().int().positive(),
  policy_name: z.string().min(1).max(200),
  insurer: z.string().max(200).optional(),
  sum_assured: z.number().min(0),
  annual_premium: z.number().min(0),
  premium_frequency: z.enum(['monthly', 'quarterly', 'half_yearly', 'annually']),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  maturity_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nominee_name: z.string().max(200).optional(),
  nominee_relationship: z.string().max(100).optional(),
});

// GET /api/life-insurance — admin sees all with contributor names; contributor sees only their own
router.get('/', (req, res) => {
  if (req.sessionUser!.role === 'admin') {
    const rows = db.prepare(`
      SELECT li.*, c.name AS contributor_name
      FROM life_insurance li
      JOIN contributors c ON c.id = li.contributor_id
      ORDER BY c.name ASC, li.policy_name ASC
    `).all();
    res.json(rows);
  } else {
    const rows = db.prepare(
      'SELECT * FROM life_insurance WHERE contributor_id = ? ORDER BY policy_name ASC'
    ).all(req.sessionUser!.id) as DbLifeInsurance[];
    res.json(rows);
  }
});

// GET /api/life-insurance/:id — admin or policy owner
router.get('/:id', (req, res) => {
  const policy = db.prepare('SELECT * FROM life_insurance WHERE id = ?').get(req.params.id) as DbLifeInsurance | undefined;
  if (!policy) {
    res.status(404).json({ error: 'Policy not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && policy.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  res.json(policy);
});

// POST /api/life-insurance — contributor can add their own; admin can add for anyone
router.post('/', (req, res) => {
  const parseResult = LifeInsuranceSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  if (req.sessionUser!.role !== 'admin' && data.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'You can only add policies for yourself' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO life_insurance
      (contributor_id, policy_name, insurer, sum_assured, annual_premium,
       premium_frequency, start_date, maturity_date, nominee_name, nominee_relationship)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.contributor_id, data.policy_name, data.insurer ?? null,
    data.sum_assured, data.annual_premium, data.premium_frequency,
    data.start_date ?? null, data.maturity_date ?? null,
    data.nominee_name ?? null, data.nominee_relationship ?? null
  );
  const newPolicy = db.prepare('SELECT * FROM life_insurance WHERE id = ?').get(result.lastInsertRowid) as DbLifeInsurance;
  res.status(201).json(newPolicy);
});

// PATCH /api/life-insurance/:id — admin or policy owner
router.patch('/:id', (req, res) => {
  const policy = db.prepare('SELECT * FROM life_insurance WHERE id = ?').get(req.params.id) as DbLifeInsurance | undefined;
  if (!policy) {
    res.status(404).json({ error: 'Policy not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && policy.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const UpdateSchema = LifeInsuranceSchema.partial().omit({ contributor_id: true });
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  db.prepare(`
    UPDATE life_insurance SET
      policy_name          = COALESCE(?, policy_name),
      insurer              = COALESCE(?, insurer),
      sum_assured          = COALESCE(?, sum_assured),
      annual_premium       = COALESCE(?, annual_premium),
      premium_frequency    = COALESCE(?, premium_frequency),
      start_date           = COALESCE(?, start_date),
      maturity_date        = COALESCE(?, maturity_date),
      nominee_name         = COALESCE(?, nominee_name),
      nominee_relationship = COALESCE(?, nominee_relationship),
      updated_at           = datetime('now')
    WHERE id = ?
  `).run(
    data.policy_name ?? null, data.insurer ?? null, data.sum_assured ?? null,
    data.annual_premium ?? null, data.premium_frequency ?? null,
    data.start_date ?? null, data.maturity_date ?? null,
    data.nominee_name ?? null, data.nominee_relationship ?? null,
    policy.id
  );
  const updated = db.prepare('SELECT * FROM life_insurance WHERE id = ?').get(policy.id) as DbLifeInsurance;
  res.json(updated);
});

// DELETE /api/life-insurance/:id — admin or policy owner
router.delete('/:id', (req, res) => {
  const policy = db.prepare('SELECT * FROM life_insurance WHERE id = ?').get(req.params.id) as DbLifeInsurance | undefined;
  if (!policy) {
    res.status(404).json({ error: 'Policy not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && policy.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare('DELETE FROM life_insurance WHERE id = ?').run(policy.id);
  res.status(204).send();
});

export default router;

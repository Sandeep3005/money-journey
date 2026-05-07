import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbHealthInsurance } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const HealthInsuranceSchema = z.object({
  policy_name: z.string().max(200).optional(),
  insurer: z.string().max(200).optional(),
  sum_assured: z.number().min(0),
  annual_premium: z.number().min(0),
  renewal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  members: z.array(z.string().min(1).max(100)),
});

// GET /api/health-insurance — singleton, readable by all authenticated users
router.get('/', (_req, res) => {
  const row = db.prepare('SELECT * FROM health_insurance WHERE id = 1').get() as DbHealthInsurance;
  res.json({ ...row, members: JSON.parse(row.members_json) });
});

// PUT /api/health-insurance — admin only; members array stored as JSON string
router.put('/', requireAdmin, (req, res) => {
  const parseResult = HealthInsuranceSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const { policy_name, insurer, sum_assured, annual_premium, renewal_date, members } = parseResult.data;

  db.prepare(`
    UPDATE health_insurance SET
      policy_name    = ?,
      insurer        = ?,
      sum_assured    = ?,
      annual_premium = ?,
      renewal_date   = ?,
      members_json   = ?,
      updated_at     = datetime('now')
    WHERE id = 1
  `).run(
    policy_name ?? null, insurer ?? null, sum_assured, annual_premium,
    renewal_date ?? null, JSON.stringify(members)
  );

  const updated = db.prepare('SELECT * FROM health_insurance WHERE id = 1').get() as DbHealthInsurance;
  res.json({ ...updated, members: JSON.parse(updated.members_json) });
});

export default router;

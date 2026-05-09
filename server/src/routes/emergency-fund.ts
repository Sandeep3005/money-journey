import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbEmergencyFund } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const EFTargetSchema = z.object({
  target_months: z.number().int().positive(),
  monthly_expenses: z.number().min(0),
});

// GET /api/emergency-fund — returns target config + current_amount computed from ef_components
router.get('/', (_req, res) => {
  const row = db.prepare('SELECT * FROM emergency_fund WHERE id = 1').get() as DbEmergencyFund;
  const computed = db.prepare('SELECT COALESCE(SUM(current_amount), 0) AS total FROM ef_components').get() as { total: number };
  res.json({ ...row, current_amount: computed.total });
});

// PUT /api/emergency-fund — admin only; updates target config only
router.put('/', requireAdmin, (req, res) => {
  const parseResult = EFTargetSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const { target_months, monthly_expenses } = parseResult.data;
  const target_amount = target_months * monthly_expenses;

  db.prepare(`
    UPDATE emergency_fund SET
      target_months    = ?,
      monthly_expenses = ?,
      target_amount    = ?,
      updated_at       = datetime('now')
    WHERE id = 1
  `).run(target_months, monthly_expenses, target_amount);

  const updated = db.prepare('SELECT * FROM emergency_fund WHERE id = 1').get() as DbEmergencyFund;
  const computed = db.prepare('SELECT COALESCE(SUM(current_amount), 0) AS total FROM ef_components').get() as { total: number };
  res.json({ ...updated, current_amount: computed.total });
});

export default router;

import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbEmergencyFund } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const EmergencyFundSchema = z.object({
  target_months: z.number().int().positive(),
  monthly_expenses: z.number().min(0),
  current_amount: z.number().min(0),
});

// GET /api/emergency-fund — singleton, readable by all authenticated users
router.get('/', (_req, res) => {
  const row = db.prepare('SELECT * FROM emergency_fund WHERE id = 1').get() as DbEmergencyFund;
  res.json(row);
});

// PUT /api/emergency-fund — admin only; target_amount computed from target_months × monthly_expenses
router.put('/', requireAdmin, (req, res) => {
  const parseResult = EmergencyFundSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const { target_months, monthly_expenses, current_amount } = parseResult.data;
  const target_amount = target_months * monthly_expenses;

  db.prepare(`
    UPDATE emergency_fund SET
      target_months    = ?,
      monthly_expenses = ?,
      target_amount    = ?,
      current_amount   = ?,
      updated_at       = datetime('now')
    WHERE id = 1
  `).run(target_months, monthly_expenses, target_amount, current_amount);

  const updated = db.prepare('SELECT * FROM emergency_fund WHERE id = 1').get() as DbEmergencyFund;
  res.json(updated);
});

export default router;

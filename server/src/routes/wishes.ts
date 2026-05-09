import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbWish } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const WishSchema = z.object({
  name: z.string().min(1).max(200),
  target_amount: z.number().positive(),
  monthly_saving: z.number().min(0),
  current_amount: z.number().min(0),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  interest_rate: z.number().min(0).max(100).optional(),
  monthly_debit_date: z.number().int().min(1).max(31).optional(),
  sort_order: z.number().int().min(0).optional(),
});

const ReorderSchema = z.object({
  wishes: z.array(z.object({
    id: z.number().int().positive(),
    sort_order: z.number().int().min(0),
  })).min(1),
});

// GET /api/wishes — all wishes, shared household view
router.get('/', (_req, res) => {
  const wishes = db.prepare('SELECT * FROM wishes ORDER BY sort_order ASC, id ASC').all() as DbWish[];
  res.json(wishes);
});

// PUT /api/wishes/reorder — MUST be declared before /:id to prevent path capture
router.put('/reorder', (req, res) => {
  const parseResult = ReorderSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const updateStmt = db.prepare('UPDATE wishes SET sort_order = ? WHERE id = ?');
  db.transaction(() => {
    for (const { id, sort_order } of parseResult.data.wishes) {
      updateStmt.run(sort_order, id);
    }
  })();
  const updated = db.prepare('SELECT * FROM wishes ORDER BY sort_order ASC, id ASC').all() as DbWish[];
  res.json(updated);
});

// GET /api/wishes/:id
router.get('/:id', (req, res) => {
  const wish = db.prepare('SELECT * FROM wishes WHERE id = ?').get(req.params.id) as DbWish | undefined;
  if (!wish) {
    res.status(404).json({ error: 'Wish not found' });
    return;
  }
  res.json(wish);
});

// POST /api/wishes — any authenticated user (wishes are household-shared)
router.post('/', (req, res) => {
  const parseResult = WishSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  // Default sort_order: append at end
  const maxRow = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM wishes').get() as { m: number };
  const sort_order = data.sort_order ?? maxRow.m + 1;

  const result = db.prepare(`
    INSERT INTO wishes (name, target_amount, monthly_saving, current_amount, target_date, interest_rate, monthly_debit_date, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.name, data.target_amount, data.monthly_saving,
    data.current_amount, data.target_date ?? null,
    data.interest_rate ?? null, data.monthly_debit_date ?? null, sort_order
  );
  const newWish = db.prepare('SELECT * FROM wishes WHERE id = ?').get(result.lastInsertRowid) as DbWish;
  res.status(201).json(newWish);
});

// PATCH /api/wishes/:id — any authenticated user
router.patch('/:id', (req, res) => {
  const wish = db.prepare('SELECT * FROM wishes WHERE id = ?').get(req.params.id) as DbWish | undefined;
  if (!wish) {
    res.status(404).json({ error: 'Wish not found' });
    return;
  }
  const UpdateSchema = WishSchema.partial();
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  db.prepare(`
    UPDATE wishes SET
      name               = COALESCE(?, name),
      target_amount      = COALESCE(?, target_amount),
      monthly_saving     = COALESCE(?, monthly_saving),
      current_amount     = COALESCE(?, current_amount),
      target_date        = COALESCE(?, target_date),
      interest_rate      = COALESCE(?, interest_rate),
      monthly_debit_date = COALESCE(?, monthly_debit_date),
      sort_order         = COALESCE(?, sort_order),
      updated_at         = datetime('now')
    WHERE id = ?
  `).run(
    data.name ?? null, data.target_amount ?? null, data.monthly_saving ?? null,
    data.current_amount ?? null, data.target_date ?? null,
    data.interest_rate ?? null, data.monthly_debit_date ?? null, data.sort_order ?? null,
    wish.id
  );
  const updated = db.prepare('SELECT * FROM wishes WHERE id = ?').get(wish.id) as DbWish;
  res.json(updated);
});

// DELETE /api/wishes/:id — admin only
router.delete('/:id', requireAdmin, (req, res) => {
  const wish = db.prepare('SELECT id FROM wishes WHERE id = ?').get(req.params.id);
  if (!wish) {
    res.status(404).json({ error: 'Wish not found' });
    return;
  }
  db.prepare('DELETE FROM wishes WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

export default router;

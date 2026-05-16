import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import type { DbEFComponent } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const EFComponentSchema = z.object({
  contributor_id: z.number().int().positive(),
  instrument_type: z.enum(['savings_account', 'fd', 'liquid_mf', 'other']),
  institution_name: z.string().max(200).optional(),
  current_amount: z.number().min(0),
  maturity_amount: z.number().min(0).optional(),
  maturity_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nominee_applicable: z.boolean(),
  nominee_name: z.string().max(200).optional(),
  nominee_relationship: z.string().max(100).optional(),
});

const WITH_CONTRIBUTOR = `
  SELECT ec.*, c.name AS contributor_name
  FROM ef_components ec
  JOIN contributors c ON c.id = ec.contributor_id
`;

// GET /api/ef-components — all authenticated users can view
router.get('/', (_req, res) => {
  const rows = db.prepare(`${WITH_CONTRIBUTOR} ORDER BY ec.created_at ASC`).all();
  res.json(rows);
});

// POST /api/ef-components — admin or self
router.post('/', (req, res) => {
  const parseResult = EFComponentSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  if (req.sessionUser!.role !== 'admin' && data.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'You can only create components for yourself' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO ef_components
      (contributor_id, instrument_type, institution_name, current_amount, maturity_amount, maturity_date,
       nominee_applicable, nominee_name, nominee_relationship)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.contributor_id, data.instrument_type, data.institution_name ?? null, data.current_amount,
    data.maturity_amount ?? null, data.maturity_date ?? null, data.nominee_applicable ? 1 : 0,
    data.nominee_name ?? null, data.nominee_relationship ?? null
  );
  const newRow = db.prepare(`${WITH_CONTRIBUTOR} WHERE ec.id = ?`).get(result.lastInsertRowid);
  res.status(201).json(newRow);
});

// PATCH /api/ef-components/:id — admin or owner
router.patch('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM ef_components WHERE id = ?').get(req.params.id) as DbEFComponent | undefined;
  if (!row) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && row.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const UpdateSchema = EFComponentSchema.partial().omit({ contributor_id: true });
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  db.prepare(`
    UPDATE ef_components SET
      instrument_type      = COALESCE(?, instrument_type),
      institution_name     = COALESCE(?, institution_name),
      current_amount       = COALESCE(?, current_amount),
      maturity_amount      = COALESCE(?, maturity_amount),
      maturity_date        = COALESCE(?, maturity_date),
      nominee_applicable   = COALESCE(?, nominee_applicable),
      nominee_name         = COALESCE(?, nominee_name),
      nominee_relationship = COALESCE(?, nominee_relationship),
      updated_at           = datetime('now')
    WHERE id = ?
  `).run(
    data.instrument_type ?? null, data.institution_name ?? null, data.current_amount ?? null,
    data.maturity_amount ?? null, data.maturity_date ?? null,
    data.nominee_applicable !== undefined ? (data.nominee_applicable ? 1 : 0) : null,
    data.nominee_name ?? null, data.nominee_relationship ?? null,
    row.id
  );
  const updated = db.prepare(`${WITH_CONTRIBUTOR} WHERE ec.id = ?`).get(row.id);
  res.json(updated);
});

// DELETE /api/ef-components/:id — admin or owner
router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM ef_components WHERE id = ?').get(req.params.id) as DbEFComponent | undefined;
  if (!row) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && row.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare('DELETE FROM ef_components WHERE id = ?').run(row.id);
  res.status(204).send();
});

export default router;

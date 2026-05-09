import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import type { DbHealthPolicy } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const HealthPolicySchema = z.object({
  contributor_id: z.number().int().positive(),
  policy_name: z.string().max(200).optional(),
  insurer: z.string().max(200).optional(),
  sum_assured: z.number().min(0),
  annual_premium: z.number().min(0),
  renewal_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  members: z.array(z.string().min(1).max(100)),
});

const WITH_CONTRIBUTOR = `
  SELECT hp.*, c.name AS contributor_name
  FROM health_insurance_policies hp
  JOIN contributors c ON c.id = hp.contributor_id
`;

// GET /api/health-insurance — all authenticated users can view
router.get('/', (_req, res) => {
  const rows = db.prepare(`${WITH_CONTRIBUTOR} ORDER BY hp.created_at ASC`).all() as (DbHealthPolicy & { contributor_name: string })[];
  res.json(rows.map(r => ({ ...r, members: JSON.parse(r.members_json) })));
});

// POST /api/health-insurance — admin or self
router.post('/', (req, res) => {
  const parseResult = HealthPolicySchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  if (req.sessionUser!.role !== 'admin' && data.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'You can only create policies for yourself' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO health_insurance_policies
      (contributor_id, policy_name, insurer, sum_assured, annual_premium, renewal_date, members_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.contributor_id, data.policy_name ?? null, data.insurer ?? null,
    data.sum_assured, data.annual_premium, data.renewal_date ?? null,
    JSON.stringify(data.members)
  );
  const newRow = db.prepare(`${WITH_CONTRIBUTOR} WHERE hp.id = ?`).get(result.lastInsertRowid) as (DbHealthPolicy & { contributor_name: string });
  res.status(201).json({ ...newRow, members: JSON.parse(newRow.members_json) });
});

// PATCH /api/health-insurance/:id — admin or owner
router.patch('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM health_insurance_policies WHERE id = ?').get(req.params.id) as DbHealthPolicy | undefined;
  if (!row) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && row.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const UpdateSchema = HealthPolicySchema.partial().omit({ contributor_id: true });
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  db.prepare(`
    UPDATE health_insurance_policies SET
      policy_name    = COALESCE(?, policy_name),
      insurer        = COALESCE(?, insurer),
      sum_assured    = COALESCE(?, sum_assured),
      annual_premium = COALESCE(?, annual_premium),
      renewal_date   = COALESCE(?, renewal_date),
      members_json   = COALESCE(?, members_json),
      updated_at     = datetime('now')
    WHERE id = ?
  `).run(
    data.policy_name ?? null, data.insurer ?? null,
    data.sum_assured ?? null, data.annual_premium ?? null,
    data.renewal_date ?? null,
    data.members !== undefined ? JSON.stringify(data.members) : null,
    row.id
  );
  const updated = db.prepare(`${WITH_CONTRIBUTOR} WHERE hp.id = ?`).get(row.id) as (DbHealthPolicy & { contributor_name: string });
  res.json({ ...updated, members: JSON.parse(updated.members_json) });
});

// DELETE /api/health-insurance/:id — admin or owner
router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM health_insurance_policies WHERE id = ?').get(req.params.id) as DbHealthPolicy | undefined;
  if (!row) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && row.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare('DELETE FROM health_insurance_policies WHERE id = ?').run(row.id);
  res.status(204).send();
});

export default router;

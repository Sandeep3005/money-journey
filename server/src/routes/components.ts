import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbComponent } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const ComponentSchema = z.object({
  journey_id: z.number().int().positive(),
  contributor_id: z.number().int().positive(),
  instrument_name: z.string().min(1).max(200),
  instrument_type: z.string().min(1).max(100),
  instrument_id: z.string().max(200).optional(),
  current_amount: z.number().min(0),
  monthly_sip: z.number().min(0).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  maturity_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  nominee_applicable: z.boolean(),
  nominee_status: z.enum(['done', 'not_done', 'not_applicable']),
  nominee_name: z.string().max(200).optional(),
  nominee_relationship: z.string().max(100).optional(),
});

// GET /api/components/instrument-types — get all distinct instrument types saved in DB
router.get('/instrument-types', (_req, res) => {
  const rows = db.prepare(
    'SELECT DISTINCT instrument_type FROM components ORDER BY instrument_type ASC'
  ).all() as { instrument_type: string }[];
  res.json(rows.map(r => r.instrument_type));
});

// GET /api/components?journey_id=N — get components for a journey
router.get('/', (req, res) => {
  const journeyId = req.query.journey_id;
  if (!journeyId) {
    res.status(400).json({ error: 'journey_id query parameter required' });
    return;
  }
  // AUTH-07: non-admin only sees components for journeys they belong to
  if (req.sessionUser!.role !== 'admin') {
    const membership = db.prepare(
      'SELECT 1 FROM journey_contributors WHERE journey_id = ? AND contributor_id = ?'
    ).get(journeyId, req.sessionUser!.id);
    if (!membership) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
  }
  const components = db.prepare(
    'SELECT * FROM components WHERE journey_id = ? ORDER BY id ASC'
  ).all(journeyId) as DbComponent[];
  res.json(components);
});

// POST /api/components — admin or self (contributor can only create for themselves within their journeys)
router.post('/', (req, res) => {
  const parseResult = ComponentSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  if (req.sessionUser!.role !== 'admin') {
    if (data.contributor_id !== req.sessionUser!.id) {
      res.status(403).json({ error: 'You can only create components for yourself' });
      return;
    }
    const membership = db.prepare(
      'SELECT 1 FROM journey_contributors WHERE journey_id = ? AND contributor_id = ?'
    ).get(data.journey_id, req.sessionUser!.id);
    if (!membership) {
      res.status(403).json({ error: 'You are not a contributor of this journey' });
      return;
    }
  }
  const result = db.prepare(`
    INSERT INTO components
      (journey_id, contributor_id, instrument_name, instrument_type, instrument_id,
       current_amount, monthly_sip, start_date, maturity_date,
       nominee_applicable, nominee_status, nominee_name, nominee_relationship)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.journey_id, data.contributor_id, data.instrument_name, data.instrument_type,
    data.instrument_id ?? null, data.current_amount, data.monthly_sip ?? 0,
    data.start_date ?? null, data.maturity_date ?? null, data.nominee_applicable ? 1 : 0,
    data.nominee_status, data.nominee_name ?? null, data.nominee_relationship ?? null
  );
  const newComponent = db.prepare('SELECT * FROM components WHERE id = ?').get(result.lastInsertRowid) as DbComponent;
  res.status(201).json(newComponent);
});

// PATCH /api/components/:id — AUTH-08, D-22: contributor can only edit their own; admin can edit all
router.patch('/:id', (req, res) => {
  const component = db.prepare('SELECT * FROM components WHERE id = ?').get(req.params.id) as DbComponent | undefined;
  if (!component) {
    res.status(404).json({ error: 'Component not found' });
    return;
  }
  // Ownership check: user must own the component OR be admin
  const isAdmin = req.sessionUser!.role === 'admin';
  const isOwner = component.contributor_id === req.sessionUser!.id;
  if (!isAdmin && !isOwner) {
    res.status(403).json({ error: 'You can only edit components you own' });
    return;
  }
  const UpdateSchema = ComponentSchema.partial().omit({ journey_id: true });
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  // Only admin can reassign a component to a different contributor
  if (data.contributor_id !== undefined && data.contributor_id !== component.contributor_id && !isAdmin) {
    res.status(403).json({ error: 'Only admin can reassign component ownership' });
    return;
  }
  db.prepare(`
    UPDATE components SET
      contributor_id = COALESCE(?, contributor_id),
      instrument_name = COALESCE(?, instrument_name),
      instrument_type = COALESCE(?, instrument_type),
      instrument_id = COALESCE(?, instrument_id),
      current_amount = COALESCE(?, current_amount),
      monthly_sip = COALESCE(?, monthly_sip),
      start_date = COALESCE(?, start_date),
      maturity_date = COALESCE(?, maturity_date),
      nominee_applicable = COALESCE(?, nominee_applicable),
      nominee_status = COALESCE(?, nominee_status),
      nominee_name = COALESCE(?, nominee_name),
      nominee_relationship = COALESCE(?, nominee_relationship),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    data.contributor_id ?? null,
    data.instrument_name ?? null, data.instrument_type ?? null, data.instrument_id ?? null,
    data.current_amount ?? null, data.monthly_sip ?? null, data.start_date ?? null,
    data.maturity_date ?? null,
    data.nominee_applicable !== undefined ? (data.nominee_applicable ? 1 : 0) : null,
    data.nominee_status ?? null, data.nominee_name ?? null, data.nominee_relationship ?? null,
    component.id
  );
  const updated = db.prepare('SELECT * FROM components WHERE id = ?').get(component.id) as DbComponent;
  res.json(updated);
});

// DELETE /api/components/:id — admin or component owner
router.delete('/:id', (req, res) => {
  const component = db.prepare('SELECT * FROM components WHERE id = ?').get(req.params.id) as DbComponent | undefined;
  if (!component) {
    res.status(404).json({ error: 'Component not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && component.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'You can only delete components you own' });
    return;
  }
  db.prepare('DELETE FROM components WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

export default router;

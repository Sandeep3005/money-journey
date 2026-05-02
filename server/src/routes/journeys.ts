import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { DbJourney } from '../types/db.js';

const router = Router();

// All journey routes require authentication
router.use(requireAuth);

const JourneySchema = z.object({
  name: z.string().min(1, 'Journey name is required').max(200),
  journey_type: z.enum(['long', 'short']),
  journey_subtype: z.string().max(100).optional(),
  target_amount: z.number().positive('Target amount must be positive'),
  contributor_ids: z.array(z.number().int().positive()).min(1, 'At least one contributor required'),
});

// GET /api/journeys — AUTH-05/AUTH-07: admin sees all, contributor sees only theirs
router.get('/', (req, res) => {
  let journeys: DbJourney[];
  if (req.sessionUser!.role === 'admin') {
    journeys = db.prepare('SELECT * FROM journeys ORDER BY name ASC').all() as DbJourney[];
  } else {
    journeys = db.prepare(`
      SELECT j.* FROM journeys j
      INNER JOIN journey_contributors jc ON jc.journey_id = j.id
      WHERE jc.contributor_id = ?
      ORDER BY j.name ASC
    `).all(req.sessionUser!.id) as DbJourney[];
  }
  res.json(journeys);
});

// GET /api/journeys/:id — get single journey with contributors
router.get('/:id', (req, res) => {
  const journey = db.prepare('SELECT * FROM journeys WHERE id = ?').get(req.params.id) as DbJourney | undefined;
  if (!journey) {
    res.status(404).json({ error: 'Journey not found' });
    return;
  }
  // AUTH-07: non-admin can only view journeys they are part of
  if (req.sessionUser!.role !== 'admin') {
    const membership = db.prepare(
      'SELECT 1 FROM journey_contributors WHERE journey_id = ? AND contributor_id = ?'
    ).get(journey.id, req.sessionUser!.id);
    if (!membership) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
  }
  const contributors = db.prepare(`
    SELECT c.id, c.name, c.role FROM contributors c
    INNER JOIN journey_contributors jc ON jc.contributor_id = c.id
    WHERE jc.journey_id = ?
  `).all(journey.id);
  res.json({ ...journey, contributors });
});

// POST /api/journeys — JRNY-02: admin only
router.post('/', requireAdmin, (req, res) => {
  const parseResult = JourneySchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const { name, journey_type, journey_subtype, target_amount, contributor_ids } = parseResult.data;

  const result = db.transaction(() => {
    const journeyResult = db.prepare(
      'INSERT INTO journeys (name, journey_type, journey_subtype, target_amount) VALUES (?, ?, ?, ?)'
    ).run(name, journey_type, journey_subtype ?? null, target_amount);

    const journeyId = journeyResult.lastInsertRowid as number;
    const insertJC = db.prepare(
      'INSERT INTO journey_contributors (journey_id, contributor_id) VALUES (?, ?)'
    );
    for (const cid of contributor_ids) {
      insertJC.run(journeyId, cid);
    }
    return journeyId;
  })();

  const newJourney = db.prepare('SELECT * FROM journeys WHERE id = ?').get(result) as DbJourney;
  res.status(201).json(newJourney);
});

// PATCH /api/journeys/:id — JRNY-02: admin only
router.patch('/:id', requireAdmin, (req, res) => {
  const journey = db.prepare('SELECT * FROM journeys WHERE id = ?').get(req.params.id) as DbJourney | undefined;
  if (!journey) {
    res.status(404).json({ error: 'Journey not found' });
    return;
  }
  const UpdateSchema = JourneySchema.partial();
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  db.transaction(() => {
    if (data.name !== undefined || data.journey_type !== undefined || data.target_amount !== undefined) {
      db.prepare(`
        UPDATE journeys SET
          name = COALESCE(?, name),
          journey_type = COALESCE(?, journey_type),
          journey_subtype = COALESCE(?, journey_subtype),
          target_amount = COALESCE(?, target_amount),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(data.name ?? null, data.journey_type ?? null, data.journey_subtype ?? null, data.target_amount ?? null, journey.id);
    }
    if (data.contributor_ids) {
      db.prepare('DELETE FROM journey_contributors WHERE journey_id = ?').run(journey.id);
      const insertJC = db.prepare('INSERT INTO journey_contributors (journey_id, contributor_id) VALUES (?, ?)');
      for (const cid of data.contributor_ids) {
        insertJC.run(journey.id, cid);
      }
    }
  })();
  const updated = db.prepare('SELECT * FROM journeys WHERE id = ?').get(journey.id) as DbJourney;
  res.json(updated);
});

// DELETE /api/journeys/:id — JRNY-02: admin only. CASCADE deletes components and journey_contributors.
router.delete('/:id', requireAdmin, (req, res) => {
  const journey = db.prepare('SELECT id FROM journeys WHERE id = ?').get(req.params.id);
  if (!journey) {
    res.status(404).json({ error: 'Journey not found' });
    return;
  }
  db.prepare('DELETE FROM journeys WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

export default router;

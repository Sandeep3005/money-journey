import { Router } from 'express';
import db from '../db/index.js';
import type { DbContributor } from '../types/db.js';

const router = Router();

// GET /api/contributors — AUTH-03: populate login dropdown with names
// Returns: id, name, role only. NEVER returns pin_hash.
router.get('/', (_req, res) => {
  const contributors = db.prepare(
    'SELECT id, name, role FROM contributors ORDER BY name ASC'
  ).all() as Array<Pick<DbContributor, 'id' | 'name' | 'role'>>;
  res.json(contributors);
});

// GET /api/contributors/:id/journeys — AUTH-07: contributor sees only their journeys
// Used by React to filter journey list for non-admin users
router.get('/:id/journeys', (req, res) => {
  const { id } = req.params;
  const journeys = db.prepare(`
    SELECT j.* FROM journeys j
    INNER JOIN journey_contributors jc ON jc.journey_id = j.id
    WHERE jc.contributor_id = ?
    ORDER BY j.name ASC
  `).all(id);
  res.json(journeys);
});

export default router;

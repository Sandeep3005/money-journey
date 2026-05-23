/**
 * server/src/routes/tracker.ts — Monthly Investment Tracker API
 *
 * Endpoints:
 *   GET  /api/tracker/summary?month=YYYY-MM   — all SIP components with done/pending status
 *   POST /api/tracker/mark                    — mark component done { component_id, month }
 *   DELETE /api/tracker/mark                  — unmark component { component_id, month }
 *   GET  /api/tracker/telegram-log            — recent bot messages (undismissed + last 30 days)
 *   DELETE /api/tracker/telegram-log/:id      — dismiss a single log entry
 */
import { Router } from 'express';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();
router.use(requireAuth);

// ── Types ─────────────────────────────────────────────────────────────────────

interface OrderedComponent {
  id: number;
  instrument_name: string;
  instrument_type: string;
  monthly_sip: number;
  contributor_id: number;
  contributor_name: string;
  journey_id: number;
  journey_name: string;
}

interface TrackerComponent extends OrderedComponent {
  done: boolean;
  invested_at: string | null;
}

interface TrackerContributor {
  contributor_id: number;
  contributor_name: string;
  components: TrackerComponent[];
}

interface TrackerJourney {
  journey_id: number;
  journey_name: string;
  contributors: TrackerContributor[];
}

// ── Shared query: fixed ordered list (canonical position numbers) ──────────────
// Order: journey name ASC → contributor name ASC → instrument name ASC
// This ordering is stable — bot and UI use the same positions.
const ORDERED_LIST_QUERY = `
  SELECT c.id, c.instrument_name, c.instrument_type, c.monthly_sip,
         c.contributor_id, contrib.name AS contributor_name,
         j.id AS journey_id, j.name AS journey_name
  FROM components c
  JOIN contributors contrib ON contrib.id = c.contributor_id
  JOIN journeys j ON j.id = c.journey_id
  WHERE c.monthly_sip > 0
  ORDER BY j.name ASC, contrib.name ASC, c.instrument_name ASC
`;

// ── GET /api/tracker/ordered-list?month=YYYY-MM ───────────────────────────────
// Returns the numbered list in canonical order with done status.
// Used internally by the bot and can be used by the frontend.
router.get('/ordered-list', (req, res) => {
  const month = (req.query.month as string) || currentMonth();
  const components = db.prepare(ORDERED_LIST_QUERY).all() as OrderedComponent[];

  const result = components.map((c, i) => {
    const record = db.prepare(
      'SELECT invested_at FROM sip_records WHERE component_id = ? AND month = ?'
    ).get(c.id, month) as { invested_at: string } | undefined;

    return {
      position: i + 1,
      ...c,
      done: !!record,
      invested_at: record?.invested_at ?? null,
    };
  });

  res.json({ month, components: result });
});

// ── GET /api/tracker/summary?month=YYYY-MM ────────────────────────────────────
// Returns SIP components grouped by journey → contributor, with done status for the given month.
// Admin sees all; contributor sees only their own.
router.get('/summary', (req, res) => {
  const isAdmin = req.sessionUser!.role === 'admin';
  const userId = req.sessionUser!.id;
  const month = (req.query.month as string) || currentMonth();

  const components = (
    isAdmin
      ? db.prepare(ORDERED_LIST_QUERY).all()
      : db.prepare(ORDERED_LIST_QUERY.replace(
          'WHERE c.monthly_sip > 0',
          'WHERE c.monthly_sip > 0 AND c.contributor_id = ?'
        )).all(userId)
  ) as OrderedComponent[];

  // Attach done status
  const withStatus: TrackerComponent[] = components.map(c => {
    const record = db.prepare(
      'SELECT invested_at FROM sip_records WHERE component_id = ? AND month = ?'
    ).get(c.id, month) as { invested_at: string } | undefined;
    return { ...c, done: !!record, invested_at: record?.invested_at ?? null };
  });

  // Group: journey → contributor
  const journeyMap = new Map<number, TrackerJourney>();
  for (const comp of withStatus) {
    if (!journeyMap.has(comp.journey_id)) {
      journeyMap.set(comp.journey_id, {
        journey_id: comp.journey_id,
        journey_name: comp.journey_name,
        contributors: [],
      });
    }
    const journey = journeyMap.get(comp.journey_id)!;
    let contributor = journey.contributors.find(c => c.contributor_id === comp.contributor_id);
    if (!contributor) {
      contributor = { contributor_id: comp.contributor_id, contributor_name: comp.contributor_name, components: [] };
      journey.contributors.push(contributor);
    }
    contributor.components.push(comp);
  }

  res.json({ month, journeys: Array.from(journeyMap.values()) });
});

// ── POST /api/tracker/mark ────────────────────────────────────────────────────
// Marks a component as done for a given month. INSERT OR IGNORE — safe to call twice.
router.post('/mark', (req, res) => {
  const { component_id, month } = req.body as { component_id: number; month: string };
  if (!component_id || !month) {
    res.status(400).json({ error: 'component_id and month are required' });
    return;
  }
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: 'month must be YYYY-MM' });
    return;
  }

  const comp = db.prepare('SELECT id FROM components WHERE id = ?').get(component_id);
  if (!comp) {
    res.status(404).json({ error: 'Component not found' });
    return;
  }

  db.prepare(
    'INSERT OR IGNORE INTO sip_records (component_id, month) VALUES (?, ?)'
  ).run(component_id, month);

  res.json({ success: true });
});

// ── DELETE /api/tracker/mark ──────────────────────────────────────────────────
// Unmarks a component for a given month (undo).
router.delete('/mark', (req, res) => {
  const { component_id, month } = req.body as { component_id: number; month: string };
  if (!component_id || !month) {
    res.status(400).json({ error: 'component_id and month are required' });
    return;
  }

  db.prepare(
    'DELETE FROM sip_records WHERE component_id = ? AND month = ?'
  ).run(component_id, month);

  res.json({ success: true });
});

// ── GET /api/tracker/telegram-log ─────────────────────────────────────────────
// Returns all undismissed messages + any dismissed ones from the last 30 days.
router.get('/telegram-log', (_req, res) => {
  const rows = db.prepare(`
    SELECT tm.*, c.instrument_name, c.instrument_type, contrib.name AS contributor_name
    FROM telegram_messages tm
    LEFT JOIN components c ON c.id = tm.component_id
    LEFT JOIN contributors contrib ON contrib.id = (
      SELECT contributor_id FROM components WHERE id = tm.component_id
    )
    WHERE tm.dismissed = 0
       OR (tm.dismissed = 1 AND tm.received_at >= datetime('now', '-30 days'))
    ORDER BY tm.received_at DESC
    LIMIT 100
  `).all();

  res.json(rows);
});

// ── DELETE /api/tracker/telegram-log/:id ──────────────────────────────────────
// Dismisses a single telegram log entry.
router.delete('/telegram-log/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE telegram_messages SET dismissed = 1 WHERE id = ?').run(id);
  res.json({ success: true });
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7); // 'YYYY-MM'
}

export default router;

// ── Export for bot use ────────────────────────────────────────────────────────
// The bot imports these so it can reuse the same DB logic without HTTP overhead.
export { ORDERED_LIST_QUERY, currentMonth };
export type { OrderedComponent };

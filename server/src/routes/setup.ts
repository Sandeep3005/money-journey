import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { hashPin } from '../lib/pinUtils.js';
import type { DbContributor } from '../types/db.js';

const router = Router();

// GET /api/setup/status — used by React Router loaders for redirect gates (WIZ-01, D-20, D-21)
router.get('/status', (_req, res) => {
  const settingRow = db.prepare("SELECT value FROM app_settings WHERE key = 'setup_complete'").get() as { value: string } | undefined;
  const setupComplete = settingRow?.value === 'true';

  const journeyCount = (db.prepare('SELECT COUNT(*) as count FROM journeys').get() as { count: number }).count;
  const hasJourneys = journeyCount > 0;

  res.json({ setupComplete, hasJourneys });
});

// GET /api/setup/contributors — returns contributors (name and role only — PINs never returned, T-01-04)
router.get('/contributors', (_req, res) => {
  const contributors = db.prepare(
    'SELECT id, name, role, created_at FROM contributors ORDER BY role DESC, name ASC'
  ).all() as Array<Omit<DbContributor, 'pin_hash'>>;
  res.json(contributors);
});

// POST /api/setup/contributors — initial setup: save all contributors with hashed PINs
// D-19: At least one admin required before setup_complete is set to true
const ContributorInputSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  role: z.enum(['admin', 'contributor']),
  pin: z.string().length(6).regex(/^[A-Za-z0-9]{6}$/, 'PIN must be 6 alphanumeric characters'),
});

const SetupPayloadSchema = z.object({
  contributors: z.array(ContributorInputSchema).min(1, 'At least one contributor required'),
});

router.post('/contributors', async (req, res) => {
  // Validate request body with Zod
  const parseResult = SetupPayloadSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }

  const { contributors } = parseResult.data;

  // D-19: Must have at least one admin
  const adminCount = contributors.filter(c => c.role === 'admin').length;
  if (adminCount === 0) {
    res.status(400).json({ error: 'At least one contributor must be designated as Admin' });
    return;
  }

  // Check if setup is already complete
  const existing = db.prepare("SELECT value FROM app_settings WHERE key = 'setup_complete'").get() as { value: string } | undefined;
  if (existing?.value === 'true') {
    res.status(409).json({ error: 'Setup already complete' });
    return;
  }

  // Hash all PINs concurrently (D-17: bcrypt with SALT_ROUNDS = 12)
  const hashed = await Promise.all(
    contributors.map(async (c) => ({
      name: c.name,
      role: c.role,
      pin_hash: await hashPin(c.pin),
    }))
  );

  // Insert all contributors in a transaction
  const insertContributor = db.prepare(
    'INSERT INTO contributors (name, role, pin_hash) VALUES (?, ?, ?)'
  );

  db.transaction(() => {
    for (const c of hashed) {
      insertContributor.run(c.name, c.role, c.pin_hash);
    }
    db.prepare("UPDATE app_settings SET value = 'true' WHERE key = 'setup_complete'").run();
  })();

  res.status(201).json({ message: 'Setup complete', contributorCount: contributors.length });
});

export default router;

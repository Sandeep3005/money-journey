import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import db from '../db/index.js';
import { verifyPin } from '../lib/pinUtils.js';
import type { DbContributor } from '../types/db.js';

const router = Router();

// Rate limit: max 10 login attempts per 15 minutes per IP (RESEARCH.md ASVS V2)
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const LoginSchema = z.object({
  contributorId: z.number().int().positive(),
  pin: z.string().length(6).regex(/^[A-Za-z0-9]{6}$/, 'PIN must be 6 alphanumeric characters'),
});

// POST /api/auth/login — AUTH-03: name dropdown + PIN entry
router.post('/login', loginRateLimit, async (req, res) => {
  const parseResult = LoginSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }

  const { contributorId, pin } = parseResult.data;

  const contributor = db.prepare(
    'SELECT id, name, role, pin_hash FROM contributors WHERE id = ?'
  ).get(contributorId) as DbContributor | undefined;

  if (!contributor) {
    // Return same error as wrong PIN to prevent user enumeration
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const pinMatches = await verifyPin(pin, contributor.pin_hash);
  if (!pinMatches) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  // D-18: Session is in-memory only — just return user identity, no token stored
  res.json({
    id: contributor.id,
    name: contributor.name,
    role: contributor.role,
  });
});

// POST /api/auth/logout — no server-side state to clear, but client calls this to confirm
router.post('/logout', (_req, res) => {
  res.json({ message: 'Logged out' });
});

export default router;

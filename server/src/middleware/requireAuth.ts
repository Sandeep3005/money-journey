import { Request, Response, NextFunction } from 'express';
import db from '../db/index.js';
import type { SessionUser } from '../types/db.js';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const userId = req.headers['x-session-user-id'];
  if (!userId || typeof userId !== 'string') {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }

  const user = db.prepare(
    'SELECT id, name, role FROM contributors WHERE id = ?'
  ).get(userId) as SessionUser | undefined;

  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }

  req.sessionUser = user;
  next();
}

import { Router } from 'express';
import { z } from 'zod';
import db from '../db/index.js';
import { requireAuth } from '../middleware/requireAuth.js';
import type { DbLoan } from '../types/db.js';

const router = Router();
router.use(requireAuth);

const LoanSchema = z.object({
  name: z.string().min(1).max(200),
  loan_type: z.enum(['home_loan', 'personal_loan', 'car_loan', 'education_loan', 'gold_loan', 'other']),
  lender: z.string().max(200).optional(),
  principal_amount: z.number().min(0),
  outstanding_amount: z.number().min(0),
  emi_amount: z.number().min(0),
  interest_rate: z.number().min(0).max(100).optional(),
  months_remaining: z.number().int().min(0).optional(),
  contributor_id: z.number().int().positive(),
});

// GET /api/loans — household data, all authenticated users can view all loans
router.get('/', (_req, res) => {
  const loans = db.prepare(`
    SELECT l.*, c.name AS contributor_name
    FROM loans l
    JOIN contributors c ON c.id = l.contributor_id
    ORDER BY l.created_at DESC
  `).all();
  res.json(loans);
});

// GET /api/loans/:id
router.get('/:id', (req, res) => {
  const loan = db.prepare(`
    SELECT l.*, c.name AS contributor_name
    FROM loans l
    JOIN contributors c ON c.id = l.contributor_id
    WHERE l.id = ?
  `).get(req.params.id) as (DbLoan & { contributor_name: string }) | undefined;
  if (!loan) {
    res.status(404).json({ error: 'Loan not found' });
    return;
  }
  res.json(loan);
});

// POST /api/loans — any authenticated user can create a loan; non-admin may only assign to themselves
router.post('/', (req, res) => {
  const parseResult = LoanSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  if (req.sessionUser!.role !== 'admin' && data.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'You can only create loans for yourself' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO loans
      (name, loan_type, lender, principal_amount, outstanding_amount, emi_amount,
       interest_rate, months_remaining, contributor_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.name, data.loan_type, data.lender ?? null,
    data.principal_amount, data.outstanding_amount, data.emi_amount,
    data.interest_rate ?? null, data.months_remaining ?? null, data.contributor_id
  );
  const newLoan = db.prepare('SELECT * FROM loans WHERE id = ?').get(result.lastInsertRowid) as DbLoan;
  res.status(201).json(newLoan);
});

// PATCH /api/loans/:id — admin or the loan's primary borrower
router.patch('/:id', (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id) as DbLoan | undefined;
  if (!loan) {
    res.status(404).json({ error: 'Loan not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && loan.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const UpdateSchema = LoanSchema.partial().omit({ contributor_id: true });
  const parseResult = UpdateSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({ error: 'Invalid input', details: parseResult.error.issues });
    return;
  }
  const data = parseResult.data;
  db.prepare(`
    UPDATE loans SET
      name               = COALESCE(?, name),
      loan_type          = COALESCE(?, loan_type),
      lender             = COALESCE(?, lender),
      principal_amount   = COALESCE(?, principal_amount),
      outstanding_amount = COALESCE(?, outstanding_amount),
      emi_amount         = COALESCE(?, emi_amount),
      interest_rate      = COALESCE(?, interest_rate),
      months_remaining   = COALESCE(?, months_remaining),
      updated_at         = datetime('now')
    WHERE id = ?
  `).run(
    data.name ?? null, data.loan_type ?? null, data.lender ?? null,
    data.principal_amount ?? null, data.outstanding_amount ?? null, data.emi_amount ?? null,
    data.interest_rate ?? null, data.months_remaining ?? null,
    loan.id
  );
  const updated = db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id) as DbLoan;
  res.json(updated);
});

// DELETE /api/loans/:id — admin or the loan's primary borrower
router.delete('/:id', (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id) as DbLoan | undefined;
  if (!loan) {
    res.status(404).json({ error: 'Loan not found' });
    return;
  }
  if (req.sessionUser!.role !== 'admin' && loan.contributor_id !== req.sessionUser!.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  db.prepare('DELETE FROM loans WHERE id = ?').run(loan.id);
  res.status(204).send();
});

export default router;

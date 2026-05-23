/**
 * Money Journey — Express server entrypoint
 *
 * Architecture (D-07, D-08, D-09):
 *   - REST API at /api/* served by Express
 *   - React SPA served statically from ./public (built client)
 *   - Single port (3000) handles both API and SPA (D-09)
 *   - Vite dev server proxies /api to this server during local development (D-10)
 */
import 'dotenv/config'; // must be first — loads server/.env before any other import reads process.env
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { runMigrations } from './db/migrate.js';
import setupRouter from './routes/setup.js';
import authRouter from './routes/auth.js';
import contributorsRouter from './routes/contributors.js';
import journeysRouter from './routes/journeys.js';
import componentsRouter from './routes/components.js';
import incomeRouter from './routes/income.js';
import loansRouter from './routes/loans.js';
import wishesRouter from './routes/wishes.js';
import emergencyFundRouter from './routes/emergency-fund.js';
import efComponentsRouter from './routes/ef-components.js';
import lifeInsuranceRouter from './routes/life-insurance.js';
import healthInsuranceRouter from './routes/health-insurance.js';
import dashboardRouter from './routes/dashboard.js';
import planRouter from './routes/plan.js';
import trackerRouter from './routes/tracker.js';
import { startBot } from './bot.js';

const app = express();
const PORT = process.env.PORT ?? 3000;

// Run DB migrations on startup — creates all tables if they don't exist (Plan 02).
// Idempotent: safe to call on every restart; skips already-applied migrations.
// Must run BEFORE any route handler can receive a request.
runMigrations();

// ── Security middleware ────────────────────────────────────────────────────────
// CSP is disabled for SPA development — re-enable with strict policy in production (D-09)
app.use(helmet({ contentSecurityPolicy: false }));

// CORS: Allow only localhost origins to prevent cross-origin abuse (T-01-04)
// Accepts both Docker (port 3000) and Vite dev server (port 5173)
app.use(cors({ origin: ['http://localhost:3000', 'http://localhost:5173'] }));

app.use(express.json());
app.use(morgan('dev'));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/setup', setupRouter);
app.use('/api/auth', authRouter);
app.use('/api/contributors', contributorsRouter);
app.use('/api/journeys', journeysRouter);
app.use('/api/components', componentsRouter);
app.use('/api/income', incomeRouter);
app.use('/api/loans', loansRouter);
app.use('/api/wishes', wishesRouter);
app.use('/api/emergency-fund', emergencyFundRouter);
app.use('/api/ef-components', efComponentsRouter);
app.use('/api/life-insurance', lifeInsuranceRouter);
app.use('/api/health-insurance', healthInsuranceRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/plan', planRouter);
app.use('/api/tracker', trackerRouter);

// ── Serve React SPA ───────────────────────────────────────────────────────────
// Static files from ./public (Express serves Vite build output, D-09)
// MUST come AFTER all /api routes so API endpoints are not intercepted
const PUBLIC_DIR = path.join(import.meta.dirname, '..', 'public');
app.use(express.static(PUBLIC_DIR));

// Catch-all: return index.html for any non-API route so React Router handles
// client-side navigation (SPA routing, D-09, D-11)
// NOTE: Express v5 (P-03) requires {*path} instead of the wildcard '*' pattern
app.get('{*path}', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// ── Start server ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Money Journey running at http://localhost:${PORT}`);
  // Start Telegram bot after server is up — only if env vars are configured
  startBot();
});

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';

const app = express();
const PORT = process.env.PORT ?? 3000;

// TODO: runMigrations() — implemented in Plan 02

// Security middleware
app.use(helmet({ contentSecurityPolicy: false })); // CSP off for SPA development (D-09)
app.use(cors({ origin: ['http://localhost:3000', 'http://localhost:5173'] })); // Allow both prod and Vite dev ports (T-01-04)
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Serve React SPA — must come AFTER all API routes (D-09)
const PUBLIC_DIR = path.join(import.meta.dirname, '..', 'public');
app.use(express.static(PUBLIC_DIR));

// Catch-all: return index.html for SPA client-side routing (D-09)
app.get('*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Money Journey running at http://localhost:${PORT}`);
});

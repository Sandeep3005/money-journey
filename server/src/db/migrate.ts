/**
 * server/src/db/migrate.ts — hand-rolled migration runner
 *
 * Why hand-rolled: `better-sqlite3-migrations` package does not exist on npm (404 verified).
 * This 40-line runner covers all needs: idempotent, atomic, alphabetically ordered.
 *
 * Pattern:
 *   1. Create `_migrations` tracking table if it does not exist (idempotent)
 *   2. Read all *.sql files from the migrations/ subdirectory, sorted alphabetically
 *      — NNN_ prefix (001_, 002_, ...) guarantees chronological application order
 *   3. Skip files already recorded in `_migrations` (idempotency — T-02-03)
 *   4. Apply each new migration file inside a transaction: exec SQL + record filename
 *      — if SQL fails, the transaction rolls back and the filename is NOT recorded
 *
 * Called from server/src/index.ts before any middleware or routes are registered,
 * so every request is guaranteed to see a fully migrated schema.
 *
 * Security note (T-02-01): The SQL files are committed source artifacts, not user input.
 * db.exec() is safe here — never call db.exec() on user-supplied strings elsewhere.
 */
import db from './index.js';
import fs from 'fs';
import path from 'path';

export function runMigrations(): void {
  // ── Step 1: Bootstrap the migrations tracking table ───────────────────────
  // CREATE TABLE IF NOT EXISTS is idempotent — safe to run on every startup.
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      filename    TEXT    NOT NULL UNIQUE,
      applied_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // ── Step 2: Discover migration files ──────────────────────────────────────
  // import.meta.dirname is the ESM equivalent of __dirname (P-05).
  // migrations/ lives beside this file in server/src/db/.
  const migrationsDir = path.join(import.meta.dirname, 'migrations');

  // Read all .sql files sorted alphabetically — NNN_ prefix ensures chronological order.
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f: string) => f.endsWith('.sql'))
    .sort();

  // ── Step 3: Load already-applied migrations ────────────────────────────────
  // Build a Set for O(1) lookup when deciding whether to skip a file.
  const applied = new Set(
    (db.prepare('SELECT filename FROM _migrations').all() as Array<{ filename: string }>).map(
      (r) => r.filename,
    ),
  );

  // ── Step 4: Apply pending migrations ──────────────────────────────────────
  for (const file of files) {
    if (!applied.has(file)) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      // Wrap in a transaction: if db.exec(sql) throws, the filename is NOT inserted
      // and the migration will be retried on next startup (T-02-03 idempotency).
      db.transaction(() => {
        db.exec(sql);
        db.prepare('INSERT INTO _migrations (filename) VALUES (?)').run(file);
      })();

      console.log(`[migrate] Applied: ${file}`);
    }
  }

  const totalApplied = applied.size + files.filter((f) => !applied.has(f)).length;
  console.log(`[migrate] All migrations up to date (${totalApplied} total)`);
}

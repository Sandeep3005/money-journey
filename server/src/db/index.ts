/**
 * server/src/db/index.ts — better-sqlite3 database singleton
 *
 * Architecture (D-04, D-05):
 *   - Single SQLite .db file managed by better-sqlite3 (native binding, synchronous API)
 *   - Node.js module caching guarantees one instance per process (singleton pattern)
 *   - DB_PATH from environment variable (D-03): Docker sets DB_PATH=/app/data/money-journey-v2.db
 *     via docker-compose.yml; local dev defaults to ./data/money-journey-v2.db
 *
 * Pragmas applied on connection (D-05 data integrity):
 *   - WAL mode: concurrent read safety — readers do not block writers (P-08)
 *   - foreign_keys ON: referential integrity enforced at the DB level
 */
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// D-03: DB_PATH resolved from environment or default local path
// Uses import.meta.dirname (server/src/db/ in dev, server/dist/db/ in prod) so that
// going up 3 levels always lands at the project root regardless of cwd.
// Docker overrides this with DB_PATH=/app/data/money-journey-v2.db via docker-compose.yml.
const DB_PATH = process.env.DB_PATH ?? path.join(import.meta.dirname, '..', '..', '..', 'data', 'money-journey-v2.db');

// Ensure the data directory exists — important for local dev without Docker volume
// Docker volume mount creates the directory; local dev may not have ./data/ yet
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Singleton — Node.js module caching ensures one Database instance per process.
// All code that imports this file receives the same `db` reference.
const db = new Database(DB_PATH);

// WAL mode: Write-Ahead Logging allows concurrent reads during writes.
// Creates auxiliary -wal and -shm files alongside the .db file (P-08).
// Docker volume mounts the entire ./data/ directory to capture these files.
db.pragma('journal_mode = WAL');

// Enforce foreign key constraints at the SQLite engine level (D-05).
// Without this pragma, SQLite silently ignores foreign key violations.
db.pragma('foreign_keys = ON');

export default db;

-- Migration 017: sip_records — monthly investment tracking
-- One row per component per month when the user marks that investment as done.
-- UNIQUE(component_id, month) prevents double-marking; INSERT OR IGNORE is safe to call multiple times.
-- ON DELETE CASCADE: if a component is deleted, its history goes with it.
CREATE TABLE IF NOT EXISTS sip_records (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  component_id  INTEGER NOT NULL REFERENCES components(id) ON DELETE CASCADE,
  month         TEXT    NOT NULL,                          -- 'YYYY-MM'
  invested_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE(component_id, month)
);

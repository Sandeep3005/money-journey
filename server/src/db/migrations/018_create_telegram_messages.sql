-- Migration 018: telegram_messages — log of all bot messages received
-- Tracks both processed (success) and failed (parse error / unknown) messages.
-- Dismissed messages are hidden in the UI but kept for audit purposes.
CREATE TABLE IF NOT EXISTS telegram_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  raw_text     TEXT    NOT NULL,
  status       TEXT    NOT NULL CHECK(status IN ('processed', 'failed')),
  reason       TEXT,            -- null if processed; failure reason if failed
  component_id INTEGER,         -- which component was affected (null if failed)
  month        TEXT,            -- 'YYYY-MM' that was marked/unmarked (null if failed)
  action       TEXT,            -- 'mark' | 'undo' | null
  dismissed    INTEGER NOT NULL DEFAULT 0
);

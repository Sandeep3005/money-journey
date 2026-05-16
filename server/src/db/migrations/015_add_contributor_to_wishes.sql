-- Migration 015: Add optional contributor_id to wishes
-- NULL = household-level wish (shared); set = individual wish owned by that contributor.
ALTER TABLE wishes ADD COLUMN contributor_id INTEGER REFERENCES contributors(id);

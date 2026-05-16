-- Migration 014: Track last month EMI was auto-applied
-- Stored as 'YYYY-MM' (e.g. '2026-05'). NULL = never applied.
-- Prevents double-applying EMI if the user opens the app multiple times in the same month.
ALTER TABLE loans ADD COLUMN last_emi_applied_month TEXT;

-- Migration 013: Add emi_date to loans
-- emi_date stores the day of month (1–31) on which the EMI is debited.
ALTER TABLE loans ADD COLUMN emi_date INTEGER CHECK(emi_date IS NULL OR (emi_date >= 1 AND emi_date <= 31));

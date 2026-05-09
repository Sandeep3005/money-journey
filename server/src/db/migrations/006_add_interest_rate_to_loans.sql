-- Migration 006: Add interest_rate column to loans table
ALTER TABLE loans ADD COLUMN interest_rate REAL;

-- Migration 005: Add months_remaining column to loans table
ALTER TABLE loans ADD COLUMN months_remaining INTEGER;

-- Migration 011: Add maturity_amount to ef_components for FD instruments
ALTER TABLE ef_components ADD COLUMN maturity_amount REAL;

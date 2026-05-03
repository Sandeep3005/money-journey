/**
 * Helper to generate a random 6-digit numeric PIN.
 */
export function generatePin(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

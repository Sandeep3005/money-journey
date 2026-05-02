import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12; // ~300ms on modern hardware — good for local app (RESEARCH.md)

// Charset excludes confusable characters: 0/O, 1/I
const PIN_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function suggestPin(): string {
  return Array.from({ length: 6 }, () =>
    PIN_CHARSET[Math.floor(Math.random() * PIN_CHARSET.length)]
  ).join('');
}

export async function hashPin(pin: string): Promise<string> {
  // Normalize to uppercase before hashing (RESEARCH.md)
  return bcrypt.hash(pin.toUpperCase(), SALT_ROUNDS);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin.toUpperCase(), hash);
}

export function validatePinFormat(pin: string): boolean {
  return /^[A-Z0-9]{6}$/.test(pin.toUpperCase());
}

import crypto from 'crypto';

const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijkmnpqrstuvwxyz';
const NUMBERS = '23456789';
const SYMBOLS = '!@#$%^&*()_-+=';
const ALL_CHARS = UPPERCASE + LOWERCASE + NUMBERS + SYMBOLS;

/**
 * Generate a cryptographically secure temporary password.
 * Guaranteed to contain at least 1 uppercase, 1 lowercase, 1 digit, and 1 symbol.
 * Default length is 10 characters.
 */
export function generateTemporaryPassword(length: number = 10): string {
  if (length < 8) {
    length = 8;
  }

  // Ensure at least one of each required character type
  const chars: string[] = [
    UPPERCASE[crypto.randomInt(0, UPPERCASE.length)],
    LOWERCASE[crypto.randomInt(0, LOWERCASE.length)],
    NUMBERS[crypto.randomInt(0, NUMBERS.length)],
    SYMBOLS[crypto.randomInt(0, SYMBOLS.length)]
  ];

  // Fill remaining characters
  for (let i = chars.length; i < length; i++) {
    chars.push(ALL_CHARS[crypto.randomInt(0, ALL_CHARS.length)]);
  }

  // Shuffle using Fisher-Yates with crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

/**
 * Validates password strength according to the policy:
 * - Minimum 8 characters
 * - At least 1 number
 * - At least 1 symbol / special character
 */
export function validatePasswordStrength(password: string): { isValid: boolean; message?: string } {
  if (!password || typeof password !== 'string') {
    return { isValid: false, message: 'Password wajib diisi' };
  }

  if (password.length < 8) {
    return { isValid: false, message: 'Password minimal terdiri dari 8 karakter' };
  }

  const hasNumber = /[0-9]/.test(password);
  if (!hasNumber) {
    return { isValid: false, message: 'Password harus mengandung minimal 1 angka' };
  }

  const hasSymbol = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password);
  if (!hasSymbol) {
    return { isValid: false, message: 'Password harus mengandung minimal 1 simbol atau karakter khusus' };
  }

  return { isValid: true };
}


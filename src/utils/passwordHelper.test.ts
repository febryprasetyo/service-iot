import { generateTemporaryPassword, validatePasswordStrength } from './passwordHelper';

describe('passwordHelper', () => {
  describe('generateTemporaryPassword', () => {
    it('generates a password of default length 10', () => {
      const pwd = generateTemporaryPassword();
      expect(pwd.length).toBe(10);
    });

    it('generates a password of specified length >= 8', () => {
      const pwd = generateTemporaryPassword(14);
      expect(pwd.length).toBe(14);
    });

    it('ensures generated passwords always pass validation strength', () => {
      for (let i = 0; i < 50; i++) {
        const pwd = generateTemporaryPassword();
        const validation = validatePasswordStrength(pwd);
        expect(validation.isValid).toBe(true);
        expect(validation.message).toBeUndefined();
      }
    });
  });

  describe('validatePasswordStrength', () => {
    it('rejects empty or null passwords', () => {
      expect(validatePasswordStrength('')).toEqual({
        isValid: false,
        message: 'Password wajib diisi'
      });
      expect(validatePasswordStrength(null as any)).toEqual({
        isValid: false,
        message: 'Password wajib diisi'
      });
    });

    it('rejects passwords shorter than 8 characters', () => {
      expect(validatePasswordStrength('Ab1!')).toEqual({
        isValid: false,
        message: 'Password minimal terdiri dari 8 karakter'
      });
    });

    it('rejects passwords without numbers', () => {
      expect(validatePasswordStrength('Password!@#')).toEqual({
        isValid: false,
        message: 'Password harus mengandung minimal 1 angka'
      });
    });

    it('rejects passwords without symbols', () => {
      expect(validatePasswordStrength('Password1234')).toEqual({
        isValid: false,
        message: 'Password harus mengandung minimal 1 simbol atau karakter khusus'
      });
    });

    it('accepts valid strong passwords', () => {
      expect(validatePasswordStrength('Secret#123')).toEqual({ isValid: true });
      expect(validatePasswordStrength('MyP@ssw0rd!')).toEqual({ isValid: true });
      expect(validatePasswordStrength('Fastpec_2026')).toEqual({ isValid: true });
    });
  });
});


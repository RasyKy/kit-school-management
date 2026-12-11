import { describe, expect, it } from 'vitest';
import { TEMPORARY_PASSWORD_LENGTH, generateTemporaryPassword } from '@/lib/passwords';

describe('generateTemporaryPassword (PRT-05)', () => {
  it('PRT-05 is 12 characters', () => {
    expect(TEMPORARY_PASSWORD_LENGTH).toBe(12);
    expect(generateTemporaryPassword()).toHaveLength(12);
  });

  it('PRT-05 always has a lower-case letter, an upper-case letter and a digit', () => {
    for (let i = 0; i < 300; i++) {
      const password = generateTemporaryPassword();
      expect(password, password).toMatch(/[a-z]/);
      expect(password, password).toMatch(/[A-Z]/);
      expect(password, password).toMatch(/[0-9]/);
    }
  });

  it('PRT-05 never uses look-alike characters (0 O 1 l I) or symbols', () => {
    for (let i = 0; i < 300; i++) {
      expect(generateTemporaryPassword()).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{12}$/);
    }
  });

  it('PRT-05 does not repeat (1,000 passwords are all different)', () => {
    const seen = new Set(Array.from({ length: 1000 }, generateTemporaryPassword));
    expect(seen.size).toBe(1000);
  });

  it('PRT-05 does not put the guaranteed characters in a fixed place', () => {
    const firstIsLower = Array.from({ length: 400 }, generateTemporaryPassword).filter((p) =>
      /^[a-z]/.test(p),
    ).length;
    // About 1/3 of letters in the alphabet are lower-case; a fixed first character would give 0 or 400.
    expect(firstIsLower).toBeGreaterThan(40);
    expect(firstIsLower).toBeLessThan(360);
  });
});

import { randomInt } from 'node:crypto';

// Temporary passwords for accounts an admin creates or resets (docs/auth.md: 12 random characters,
// shown once). The alphabet leaves out look-alikes (0 O 1 l I) so a password read off a screen or
// a printout is not mistyped. Uses the OS random source, never Math.random.

const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALPHABET = LOWER + UPPER + DIGITS;

export const TEMPORARY_PASSWORD_LENGTH = 12;

function pick(chars: string): string {
  return chars[randomInt(chars.length)]!;
}

/** 12 random characters with at least one lower-case letter, one upper-case letter and one digit. */
export function generateTemporaryPassword(): string {
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS)];
  while (chars.length < TEMPORARY_PASSWORD_LENGTH) chars.push(pick(ALPHABET));
  // Fisher-Yates, so the three required characters are not always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}

// Password rules (DECISIONS.md, Stage 2): at least 10 characters, with letters and numbers.
// The sign-in service enforces the same rule; this copy explains it before saving.

export const MIN_PASSWORD_LENGTH = 10;

export function checkPassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (!/[a-z]/i.test(password) || !/\d/.test(password)) {
    return "Use both letters and numbers.";
  }
  return null;
}

// No look-alike characters (0/O, 1/l/I), so a password read aloud or written down is typed correctly.
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";

/** A temporary password like "kfmt-8xqa-26ph": easy to read out, always letters and numbers. */
export function temporaryPassword(): string {
  const pick = (alphabet: string) => {
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    return alphabet[bytes[0] % alphabet.length];
  };
  const group = () => Array.from({ length: 4 }, () => pick(LETTERS + DIGITS)).join("");
  // Always include at least two digits and two letters, wherever they fall.
  const tail = pick(DIGITS) + pick(DIGITS) + pick(LETTERS) + pick(LETTERS);
  return `${group()}-${group()}-${tail}`;
}

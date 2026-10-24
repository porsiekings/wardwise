// Staff sign in with an email address or a Nigerian phone number.
//
// Phone numbers: text messages stay switched off until Stage 7 (CLAUDE.md rule 5),
// so a phone number is turned into a private sign-in name that can never receive
// email (".invalid" is reserved for exactly this), and the password does the rest.

export const PHONE_SIGN_IN_DOMAIN = "phone.wardwise.invalid";

export type LoginId =
  | { kind: "email"; email: string }
  | { kind: "phone"; phone: string; signInEmail: string };

/** "0803 123 4567", "+234 803 123 4567" or "2348031234567" becomes "+2348031234567". */
export function normalisePhone(value: string): string | null {
  const digits = value.replace(/[\s\-().]/g, "");
  let national: string | null = null;
  if (/^0\d{10}$/.test(digits)) national = digits.slice(1);
  else if (/^\+234\d{10}$/.test(digits)) national = digits.slice(4);
  else if (/^234\d{10}$/.test(digits)) national = digits.slice(3);
  return national ? `+234${national}` : null;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** The sign-in name used behind the scenes for a phone number. */
export function phoneSignInEmail(phone: string): string {
  return `${phone.replace(/^\+/, "")}@${PHONE_SIGN_IN_DOMAIN}`;
}

export function parseLoginId(value: string): LoginId | null {
  const v = value.trim();
  if (isEmail(v)) return { kind: "email", email: v.toLowerCase() };
  const phone = normalisePhone(v);
  return phone ? { kind: "phone", phone, signInEmail: phoneSignInEmail(phone) } : null;
}

/** "+2348031234567" shown as "0803 123 4567". */
export function formatPhone(phone: string): string {
  const national = `0${phone.replace(/^\+234/, "")}`;
  return `${national.slice(0, 4)} ${national.slice(4, 7)} ${national.slice(7)}`;
}

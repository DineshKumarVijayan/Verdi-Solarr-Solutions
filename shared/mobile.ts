// Phone-number helpers with no dependencies, so public pages can use them without loading zod.

/** Normalise an Indian mobile number to 12 digits (91XXXXXXXXXX). Returns null if invalid. */
export function normaliseMobile(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = "91" + d;
  if (!/^91[6-9]\d{9}$/.test(d)) return null;
  return d;
}

/**
 * For numbers people type into a form: a valid Indian mobile that is not an obvious placeholder
 * (one digit repeated, e.g. 9999999999). Returns the normalised 91XXXXXXXXXX or null.
 * Lookups (sign-in) keep using normaliseMobile so existing accounts are never locked out.
 */
export function validMobileInput(input: string): string | null {
  const n = normaliseMobile(input);
  if (!n || /^(\d)\1{9}$/.test(n.slice(2))) return null;
  return n;
}

export const MOBILE_ERROR = "Enter a valid 10-digit Indian mobile number";

/** 919876543210 -> "+91 98765 43210" */
export function formatMobile(n: string): string {
  return /^91\d{10}$/.test(n) ? `+91 ${n.slice(2, 7)} ${n.slice(7)}` : n;
}

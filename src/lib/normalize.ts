/**
 * Postel's law: accept what people actually type, then store one clean form.
 * Bangla keyboards produce ০১২৩৪৫৬৭৮৯ (and some Arabic-script keyboards ٠١٢...), which a plain
 * \d check silently throws away. Everything numeric goes through these helpers first.
 */
const BN = "০১২৩৪৫৬৭৮৯";
const AR = "٠١٢٣٤٥٦٧٨٩";
const FA = "۰۱۲۳۴۵۶۷۸۹";

/** "০১৭১২" → "01712". Other characters are kept. */
export const toAsciiDigits = (s: string) =>
  s.replace(/[০-৯٠-٩۰-۹]/g, (c) => String(Math.max(BN.indexOf(c), AR.indexOf(c), FA.indexOf(c))));

/** Only the digits, whichever script they were typed in (for codes and PINs). */
export const digitsOnly = (s: string) => toAsciiDigits(s).replace(/\D/g, "");

/**
 * A Bangladeshi mobile number in any common shape becomes +8801XXXXXXXXX:
 * "01712-345678", "1712 345678", "8801712345678", "+880 1712 345678", "০১৭১২৩৪৫৬৭৮".
 * Anything else (a foreign number) is returned trimmed, with digits made ASCII.
 */
export function normalisePhone(raw: string): string {
  const ascii = toAsciiDigits(raw).trim();
  const d = ascii.replace(/\D/g, "");
  if (/^(?:880)?0?1[3-9]\d{8}$/.test(d)) return `+880${d.replace(/^(?:880)?0?/, "")}`;
  return ascii.replace(/[^\d+ -]/g, "");
}

/** Search text: ASCII digits, single spaces, no leading or trailing space. */
export const normaliseQuery = (s: string) => toAsciiDigits(s).replace(/\s+/g, " ").trim();

/**
 * Sign-up checks shared by the app and the website. The database repeats the email check
 * (public.email_is_acceptable), so scripts that skip the app are stopped too.
 */

const EMAIL = /^[a-z0-9._%+'-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

/** Throwaway inboxes: accounts made with them can't be reached or held to account. */
export const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "sharklasers.com", "grr.la", "10minutemail.com",
  "tempmail.com", "temp-mail.org", "temp-mail.io", "tempmail.net", "tempail.com", "yopmail.com", "yopmail.net",
  "trashmail.com", "getnada.com", "nada.email", "dispostable.com", "maildrop.cc", "throwawaymail.com",
  "fakeinbox.com", "mintemail.com", "emailondeck.com", "mohmal.com", "burnermail.io", "moakt.com",
  "mailnesia.com", "mytemp.email", "tmpmail.org", "tmail.ws", "spamgourmet.com", "mailcatch.com",
  "inboxkitten.com", "emailfake.com", "fakemail.net", "luxusmail.org", "minuteinbox.com", "tempinbox.com",
  "example.com", "example.org", "example.net", "test.com",
]);

/** Common typos of big providers, offered as a correction. */
const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "gamil.com": "gmail.com", "gmail.con": "gmail.com",
  "gnail.com": "gmail.com", "yahooo.com": "yahoo.com", "yaho.com": "yahoo.com", "hotmial.com": "hotmail.com", "outlok.com": "outlook.com",
};

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** Returns a translation key describing the problem, or null when the address looks real. */
export function emailProblem(email: string): "auth.err.email" | "auth.err.emailDisposable" | null {
  const e = normaliseEmail(email);
  if (!EMAIL.test(e) || e.includes("..")) return "auth.err.email";
  if (DISPOSABLE_DOMAINS.has(e.split("@")[1])) return "auth.err.emailDisposable";
  return null;
}

/** "rafiq@gmial.com" → "rafiq@gmail.com", else null. */
export function emailSuggestion(email: string): string | null {
  const e = normaliseEmail(email);
  const [local, domain] = e.split("@");
  return local && domain && TYPOS[domain] ? `${local}@${TYPOS[domain]}` : null;
}

const COMMON = new Set([
  "12345678", "123456789", "1234567890", "password", "password1", "password123", "qwerty123", "11111111", "00000000",
  "abcd1234", "iloveyou", "football", "cricket1", "bangladesh", "bangladesh1", "dhaka123", "cholokheli", "letmein1",
  "abc12345", "qwertyui", "1q2w3e4r", "admin123", "welcome1", "passw0rd",
]);

/** Returns a translation key, or null when the password is acceptable. */
export function passwordProblem(password: string, email = ""): "auth.err.password" | "auth.err.passwordWeak" | null {
  if (password.length < 8) return "auth.err.password";
  if (password.length > 72) return "auth.err.password";
  const lower = password.toLowerCase();
  const local = normaliseEmail(email).split("@")[0];
  if (!/[a-z]/i.test(password) || !/\d/.test(password)) return "auth.err.passwordWeak";
  if (COMMON.has(lower) || (local.length >= 4 && lower.includes(local))) return "auth.err.passwordWeak";
  if (/^(.)\1+$/.test(password)) return "auth.err.passwordWeak";
  return null;
}

/** 0 to 3, for the strength bar. */
export function passwordScore(password: string): number {
  if (!password) return 0;
  let s = 0;
  if (password.length >= 8) s++;
  if (/[a-z]/i.test(password) && /\d/.test(password)) s++;
  if (password.length >= 12 || /[^a-z0-9]/i.test(password)) s++;
  return passwordProblem(password) ? Math.min(s, 1) : s;
}

// ── Usernames ──

/** Names people could use to pose as the platform or staff. The database refuses these too. */
export const RESERVED_USERNAMES = new Set([
  "admin", "admins", "administrator", "cholokheli", "cholo_kheli", "cholokhelibd", "official", "support", "help",
  "helpdesk", "moderator", "mod", "mods", "staff", "team", "system", "root", "security", "scout", "scouts",
  "player", "players", "verified", "bff", "bcb", "ministry", "null", "undefined", "anonymous", "me", "you",
]);

/** Returns a translation key, or null when the username is acceptable (availability is checked separately). */
export function usernameProblem(u: string): "auth.err.username" | "auth.err.usernameLetter" | "auth.err.usernameReserved" | null {
  if (!/^[a-z0-9_]{3,24}$/.test(u)) return "auth.err.username";
  if (!/[a-z]/.test(u) || /^_|_$/.test(u) || u.includes("__")) return "auth.err.usernameLetter";
  if (RESERVED_USERNAMES.has(u) || /^(cholo_?kheli|admin|support|official)/.test(u)) return "auth.err.usernameReserved";
  return null;
}

/** Up to six free-form candidates built from the wanted username and the person's name. */
export function usernameCandidates(wanted: string, fullName = ""): string[] {
  const base = (wanted || fullName).toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^_+|_+$/g, "").slice(0, 18) || "player";
  const first = fullName.toLowerCase().split(/\s+/)[0]?.replace(/[^a-z0-9]/g, "").slice(0, 14) ?? "";
  const n = () => String(Math.floor(10 + Math.random() * 89));
  const list = [`${base}_bd`, `${base}${n()}`, `${base}_${n()}`, first && first !== base ? `${first}_${base}`.slice(0, 24) : "", `the_${base}`.slice(0, 24), `${base}_play`.slice(0, 24)];
  return Array.from(new Set(list.filter((c) => c && !usernameProblem(c)))).slice(0, 6);
}

// ── Names, phones, organisations ──

/** A person's or guardian's name: 2 to 100 characters, has a letter (any script), no digits or links. */
export function nameProblem(name: string): "auth.err.name" | "auth.err.nameChars" | null {
  const n = name.trim();
  if (n.length < 2 || n.length > 100) return "auth.err.name";
  if (!/\p{L}/u.test(n) || /[\d<>@/\\{}[\]=_|#$%^*+~`]/.test(n) || /https?:|www\./i.test(n)) return "auth.err.nameChars";
  return null;
}

/** Organisation or club name: 2 to 120 characters with at least one letter. */
export const organisationProblem = (o: string) => {
  const v = o.trim();
  return v.length < 2 || v.length > 120 || !/\p{L}/u.test(v) || /https?:|<|>/i.test(v) ? "auth.err.organization" : null;
};

/**
 * Phone after normalisePhone(): a Bangladeshi mobile must be +8801[3-9] followed by 8 digits;
 * anything else must be an international number of 8 to 15 digits that starts with +.
 */
export function phoneProblem(normalised: string): "auth.err.phone" | "auth.err.phoneBd" | null {
  const d = normalised.replace(/\D/g, "");
  if (/^\+8801[3-9]\d{8}$/.test(normalised)) return null;
  const looksBd = normalised.startsWith("+880") || (!normalised.startsWith("+") && /^0?1/.test(d));
  if (looksBd) return "auth.err.phoneBd";
  if (/^\+\d[\d -]{6,18}$/.test(normalised) && d.length >= 8 && d.length <= 15) return null;
  return "auth.err.phone";
}

/** "+8801712345678" → "+880 1712-345678" for display. */
export const formatBdPhone = (p: string) => (/^\+8801\d{9}$/.test(p) ? `+880 ${p.slice(4, 8)}-${p.slice(8)}` : p);

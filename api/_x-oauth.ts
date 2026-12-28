import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isKnownSpeakerSlug } from "./_speaker-claims.js";

export const PILOT_SLUG = "neil-jacobs";
export const PILOT_HANDLE = "neiljacobs";
export const PILOT_PATH = "/speakers/neil-jacobs";
export const OAUTH_COOKIE = "poc_x_oauth";
export const SESSION_COOKIE = "poc_x_session";
export const MISMATCH_COOKIE = "poc_x_mismatch";
export const SESSION_TTL_SEC = 60 * 60 * 24;
export const OAUTH_TTL_SEC = 60 * 10;
export const MAGIC_EDIT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAGIC_LINK_ORIGIN = "https://www.proofofconference.com";
export const DEFAULT_REDIRECT_URI = "https://www.proofofconference.com/api/x-oauth-callback";
export const MAGIC_REQUEST_COOKIE = "poc_magic_cooldown";
export const MAGIC_REQUEST_COOLDOWN_SEC = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MAGIC_EDIT_PROFILES: Record<string, { username: string; name: string; path: string; claimed?: boolean }> = {
  "sharon-dow": {
    username: "Sharon21M",
    name: "Sharon Dow",
    path: "/speakers/sharon-dow",
    claimed: true,
  },
  "vince-hodlflorida": {
    username: "hodlflorida",
    name: "Vince (HODLFlorida)",
    path: "/speakers/vince-hodlflorida",
    claimed: true,
  },
  "jeff-fischbach": {
    username: "FischTech",
    name: "Jeff Fischbach",
    path: "/speakers/jeff-fischbach",
    claimed: true,
  },
  "neil-jacobs": {
    username: "NeilJacobs",
    name: "Neil Jacobs",
    path: "/speakers/neil-jacobs",
    claimed: true,
  },
};

type CookiePayload = Record<string, unknown>;

export function xOauthClientId() {
  return (process.env.X_OAUTH_CLIENT_ID || "").trim();
}

export function xOauthClientSecret() {
  return (process.env.X_OAUTH_CLIENT_SECRET || "").trim();
}

export function xOauthRedirectUri() {
  return (process.env.X_OAUTH_REDIRECT_URI || "").trim();
}

export function sessionSecret() {
  return (
    (process.env.X_OAUTH_SESSION_SECRET || "").trim()
    || process.env.POC_WEBHOOK_SECRET
    || "poc-x-oauth-dev-fallback"
  );
}

export function magicLinkSecret() {
  return (process.env.X_OAUTH_SESSION_SECRET || "").trim();
}

export function magicEditProfile(slug: string) {
  return MAGIC_EDIT_PROFILES[slug] || null;
}

export function claimedMagicEditProfile(slug: string) {
  const profile = magicEditProfile(slug);
  if (!profile?.claimed) return null;
  return profile;
}

export function normalizeEmail(value: unknown) {
  const email = String(value ?? "").trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return "";
  return email;
}

type SpeakerEmailRecord = {
  accountEmail: string;
  bookingEmail: string;
};

function emptySpeakerEmailRecord(): SpeakerEmailRecord {
  return { accountEmail: "", bookingEmail: "" };
}

function parsePrivateEmailMap(value: string | undefined): Record<string, unknown> | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

// The original Vercel secret cannot be read back. Additional private entries
// live in a separate secret so existing speakers' sign-in emails are preserved.
function parseSpeakerEmailsJson(): Record<string, unknown> | null {
  const primary = parsePrivateEmailMap(process.env.SPEAKER_EMAILS_JSON);
  const additional = parsePrivateEmailMap(process.env.SPEAKER_ADDITIONAL_EMAILS_JSON);
  if (!additional) return primary;
  return { ...additional, ...(primary || {}) };
}

function parseSpeakerEmailValue(value: unknown): SpeakerEmailRecord {
  if (typeof value === "string") {
    return { accountEmail: normalizeEmail(value), bookingEmail: "" };
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseSpeakerEmailValue(item);
      if (parsed.accountEmail || parsed.bookingEmail) return parsed;
    }
    return emptySpeakerEmailRecord();
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const accountEmail = normalizeEmail(record.accountEmail);
    const bookingEmail = normalizeEmail(record.bookingEmail);
    return {
      accountEmail: accountEmail || bookingEmail,
      bookingEmail,
    };
  }
  return emptySpeakerEmailRecord();
}

/** Private addresses live only in SPEAKER_EMAILS_JSON and SPEAKER_ADDITIONAL_EMAILS_JSON. Never commit them. */
export function speakerEmailRecord(slug: string): SpeakerEmailRecord {
  const parsed = parseSpeakerEmailsJson();
  if (!parsed) return emptySpeakerEmailRecord();
  return parseSpeakerEmailValue(parsed[slug]);
}

function signInEmailsFromValue(value: unknown): string[] {
  if (typeof value === "string") {
    const email = normalizeEmail(value);
    return email ? [email] : [];
  }
  if (Array.isArray(value)) {
    const emails: string[] = [];
    for (const item of value) {
      for (const email of signInEmailsFromValue(item)) {
        if (!emails.includes(email)) emails.push(email);
      }
    }
    return emails;
  }
  const { accountEmail } = parseSpeakerEmailValue(value);
  return accountEmail ? [accountEmail] : [];
}

export function configuredSpeakerEmails(slug: string) {
  const parsed = parseSpeakerEmailsJson();
  if (!parsed) return [];
  return signInEmailsFromValue(parsed[slug]);
}

export function configuredSpeakerBookingEmail(slug: string) {
  return speakerEmailRecord(slug).bookingEmail;
}

export function configuredSpeakerForwardEmail(slug: string) {
  const record = speakerEmailRecord(slug);
  return record.bookingEmail || record.accountEmail;
}

export function speakerEmailMatches(slug: string, normalizedEmail: string) {
  const configured = configuredSpeakerEmails(slug);
  const needle = createHash("sha256").update(normalizedEmail).digest();
  const candidates = configured.length ? configured : ["\0"];
  let matched = false;
  for (const candidate of candidates) {
    const hash = createHash("sha256").update(candidate).digest();
    matched = timingSafeEqual(needle, hash) || matched;
  }
  return configured.length > 0 && matched;
}

function speakerEmailDirectory() {
  const parsed = parseSpeakerEmailsJson();
  if (!parsed) return [];
  return Object.keys(parsed).map((slug) => ({
    slug,
    emails: configuredSpeakerEmails(slug),
  }));
}

/** Find a claimed profile for this email without stopping at the first slug. */
export function matchClaimedSpeakerByEmail(normalizedEmail: string) {
  const needle = createHash("sha256").update(normalizedEmail).digest();
  const directory = speakerEmailDirectory();
  const rows = directory.length ? directory : [{ slug: "", emails: ["\0"] }];
  let matchedSlug = "";
  for (const row of rows) {
    const emails = row.emails.length ? row.emails : ["\0"];
    for (const candidate of emails) {
      const equal = timingSafeEqual(needle, createHash("sha256").update(candidate).digest());
      if (equal && !matchedSlug && claimedMagicEditProfile(row.slug)) matchedSlug = row.slug;
    }
  }
  if (!matchedSlug) return null;
  const profile = claimedMagicEditProfile(matchedSlug);
  return profile ? { slug: matchedSlug, profile } : null;
}

export function magicRequestCoolingDown(request: Request) {
  return Boolean(parseCookies(request)[MAGIC_REQUEST_COOKIE]);
}

export function bearerMatchesSecret(request: Request) {
  const header = request.headers.get("authorization") || "";
  const provided = header.match(/^Bearer\s+(\S+)\s*$/i)?.[1] || "";
  if (!provided) return false;
  const left = createHash("sha256").update(provided).digest();
  let ok = false;
  for (const secret of [process.env.MAGIC_LINK_MINT_SECRET, process.env.POC_WEBHOOK_SECRET]) {
    const expected = (secret || "").trim();
    if (!expected) continue;
    ok = timingSafeEqual(left, createHash("sha256").update(expected).digest()) || ok;
  }
  return ok;
}

export function oauthConfigured() {
  return Boolean(xOauthClientId());
}

export function requestUrl(request: Request) {
  return new URL(request.url);
}

export function isSecureRequest(request: Request) {
  const url = requestUrl(request);
  const forwarded = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  return url.protocol === "https:" || forwarded === "https";
}

export function redirectUriFor(request: Request) {
  const configured = xOauthRedirectUri();
  if (configured) return configured;
  const url = requestUrl(request);
  if (url.host) {
    const proto = isSecureRequest(request) ? "https" : url.protocol.replace(":", "") || "https";
    return `${proto}://${url.host}/api/x-oauth-callback`;
  }
  return DEFAULT_REDIRECT_URI;
}

export function randomToken(bytes = 32) {
  return base64Url(randomBytes(bytes));
}

export function pkceChallenge(verifier: string) {
  return base64Url(createHash("sha256").update(verifier).digest());
}

export function signPayload(payload: CookiePayload, secret = sessionSecret()) {
  const body = base64Url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = base64Url(createHmac("sha256", secret).update(body).digest());
  return `${body}.${sig}`;
}

export function readSignedPayload(value: string | null | undefined, secret = sessionSecret()): CookiePayload | null {
  if (!value || !value.includes(".")) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = base64Url(createHmac("sha256", secret).update(body).digest());
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.exp === "number" && parsed.exp < Date.now()) return null;
    return parsed as CookiePayload;
  } catch {
    return null;
  }
}

export function signMagicEditToken(slug: string, ttlMs: number = MAGIC_EDIT_TTL_MS) {
  const secret = magicLinkSecret();
  const profile = claimedMagicEditProfile(slug);
  if (!secret || !profile) return null;
  const lifetime = Number.isFinite(ttlMs) && ttlMs > 0 ? Math.floor(ttlMs) : MAGIC_EDIT_TTL_MS;
  const exp = Date.now() + lifetime;
  const token = signPayload({
    type: "magic_edit",
    slug,
    username: profile.username,
    exp,
  }, secret);
  const url = new URL("/api/oauth-callback", MAGIC_LINK_ORIGIN);
  url.searchParams.set("magic", token);
  return { token, url: url.toString(), expiresAt: new Date(exp).toISOString(), exp, profile };
}

export function readMagicEditToken(value: string | null | undefined) {
  const secret = magicLinkSecret();
  if (!secret) return null;
  const payload = readSignedPayload(value, secret);
  if (!payload || payload.type !== "magic_edit") return null;
  const slug = String(payload.slug || "");
  const profile = claimedMagicEditProfile(slug);
  const username = String(payload.username || "");
  if (!profile || username !== profile.username) return null;
  if (typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
  return { slug, username, exp: payload.exp, profile };
}

export function parseCookies(request: Request) {
  const header = request.headers.get("cookie") || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function cookieHeader(
  request: Request,
  name: string,
  value: string,
  maxAge: number,
) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest(request)) parts.push("Secure");
  return parts.join("; ");
}

export function clearCookieHeader(request: Request, name: string) {
  return cookieHeader(request, name, "", 0);
}

export function redirectWithCookies(location: string, cookies: string[]) {
  const headers = new Headers({
    Location: location,
    "Cache-Control": "no-store",
  });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export function jsonWithCookies(status: number, body: unknown, cookies: string[] = []) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

export function claimRedirect(slug: string, claim: string, extra: Record<string, string> = {}) {
  const path = isKnownSpeakerSlug(slug) ? `/speakers/${slug}` : "/speakers";
  const params = new URLSearchParams({ claim, ...extra });
  return `${path}?${params.toString()}`;
}

export function sanitizeUsername(value: unknown) {
  const username = String(value || "").replace(/^@/, "").trim();
  return /^[A-Za-z0-9_]{1,15}$/.test(username) ? username : "";
}

export function sanitizeIdentity(value: unknown) {
  const identity = String(value || "").replace(/^@/, "").trim();
  if (!identity || identity.length > 80) return "";
  if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(identity)) return identity;
  if (/^[A-Za-z0-9_. -]{1,80}$/.test(identity)) return identity;
  return "";
}

export function readSession(request: Request) {
  const cookies = parseCookies(request);
  const payload = readSignedPayload(cookies[SESSION_COOKIE]);
  if (!payload) return null;
  const slug = String(payload.slug || "");
  const username = sanitizeIdentity(payload.username) || sanitizeUsername(payload.username);
  if ((!isKnownSpeakerSlug(slug) && !magicEditProfile(slug)) || !username) return null;
  const provider = String(payload.provider || "x");
  const storedStatus = String(payload.verificationStatus || "");
  const legacyNeil = provider === "x" && slug === PILOT_SLUG && username.toLowerCase() === PILOT_HANDLE;
  let verificationStatus: "verified_handle_match" | "manual_review_required" | "" =
    storedStatus === "verified_handle_match" || storedStatus === "manual_review_required" ? storedStatus : "";
  let matched = payload.matched === true || legacyNeil;
  if (matched && !verificationStatus) {
    verificationStatus = provider === "email" || legacyNeil ? "verified_handle_match" : "manual_review_required";
  }
  return {
    slug,
    username,
    userId: String(payload.userId || ""),
    provider,
    matched,
    verificationStatus,
    matchedProfileHandle: String(payload.matchedProfileHandle || ""),
    oauthSlug: String(payload.oauthSlug || ""),
    accountEmail: normalizeEmail(payload.accountEmail),
  };
}

export function readOAuthState(request: Request) {
  const cookies = parseCookies(request);
  const payload = readSignedPayload(cookies[OAUTH_COOKIE]);
  if (!payload) return null;
  const state = String(payload.state || "");
  const codeVerifier = String(payload.codeVerifier || "");
  const slug = String(payload.slug || "");
  const provider = String(payload.provider || "x");
  if (!state || !isKnownSpeakerSlug(slug)) return null;
  if (provider === "x" && !codeVerifier) return null;
  return { state, codeVerifier, slug, provider };
}

function base64Url(input: Buffer) {
  return input.toString("base64url");
}

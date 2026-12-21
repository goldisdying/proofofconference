import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const PILOT_SLUG = "neil-jacobs";
export const PILOT_HANDLE = "neiljacobs";
export const PILOT_PATH = "/speakers/neil-jacobs.html";
export const OAUTH_COOKIE = "poc_x_oauth";
export const SESSION_COOKIE = "poc_x_session";
export const MISMATCH_COOKIE = "poc_x_mismatch";
export const SESSION_TTL_SEC = 60 * 60 * 24;
export const OAUTH_TTL_SEC = 60 * 10;
export const DEFAULT_REDIRECT_URI = "https://www.proofofconference.com/api/x-oauth-callback";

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

export function signPayload(payload: CookiePayload) {
  const body = base64Url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = base64Url(createHmac("sha256", sessionSecret()).update(body).digest());
  return `${body}.${sig}`;
}

export function readSignedPayload(value: string | null | undefined): CookiePayload | null {
  if (!value || !value.includes(".")) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = base64Url(createHmac("sha256", sessionSecret()).update(body).digest());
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

export function claimRedirect(claim: string, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({ claim, ...extra });
  return `${PILOT_PATH}?${params.toString()}`;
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
  if (slug !== PILOT_SLUG || !username) return null;
  const provider = String(payload.provider || "x");
  const matched =
    payload.matched === true
    || (provider === "x" && username.toLowerCase() === PILOT_HANDLE);
  return {
    slug,
    username,
    userId: String(payload.userId || ""),
    provider,
    matched,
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
  if (!state || slug !== PILOT_SLUG) return null;
  if (provider === "x" && !codeVerifier) return null;
  return { state, codeVerifier, slug, provider };
}

function base64Url(input: Buffer) {
  return input.toString("base64url");
}

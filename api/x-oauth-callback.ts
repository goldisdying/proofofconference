import { runNodeHandler } from "./_form-utils.js";
import {
  MISMATCH_COOKIE,
  OAUTH_COOKIE,
  PILOT_HANDLE,
  PILOT_SLUG,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  claimRedirect,
  clearCookieHeader,
  cookieHeader,
  oauthConfigured,
  readOAuthState,
  redirectUriFor,
  redirectWithCookies,
  sanitizeUsername,
  signPayload,
  xOauthClientId,
  xOauthClientSecret,
} from "./_x-oauth.js";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = (url.searchParams.get("error") || "").trim();
  const clearOauth = clearCookieHeader(request, OAUTH_COOKIE);

  if (error === "access_denied") {
    return redirectWithCookies(claimRedirect("cancelled"), [clearOauth]);
  }
  if (error) {
    return redirectWithCookies(claimRedirect("error"), [clearOauth]);
  }

  const code = (url.searchParams.get("code") || "").trim();
  const state = (url.searchParams.get("state") || "").trim();
  const stored = readOAuthState(request);
  if (!code || !state || !stored || stored.state !== state) {
    return redirectWithCookies(claimRedirect("error"), [clearOauth]);
  }

  if (!oauthConfigured()) {
    return redirectWithCookies(claimRedirect("setup-needed"), [clearOauth]);
  }

  try {
    const token = await exchangeCode(request, code, stored.codeVerifier);
    const user = await fetchCurrentUser(token);
    const username = sanitizeUsername(user.username);
    if (!username) {
      return redirectWithCookies(claimRedirect("error"), [clearOauth]);
    }

    if (username.toLowerCase() !== PILOT_HANDLE) {
      return redirectWithCookies(claimRedirect("mismatch", { x_user: username }), [
        clearOauth,
        clearCookieHeader(request, SESSION_COOKIE),
        cookieHeader(
          request,
          MISMATCH_COOKIE,
          signPayload({ username, exp: Date.now() + 10 * 60 * 1000 }),
          10 * 60,
        ),
      ]);
    }

    return redirectWithCookies(claimRedirect("verified"), [
      clearOauth,
      clearCookieHeader(request, MISMATCH_COOKIE),
      cookieHeader(
        request,
        SESSION_COOKIE,
        signPayload({
          slug: PILOT_SLUG,
          provider: "x",
          username,
          userId: String(user.id || ""),
          matched: true,
          exp: Date.now() + SESSION_TTL_SEC * 1000,
        }),
        SESSION_TTL_SEC,
      ),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "oauth_failed";
    console.error("[x-oauth-callback]", message);
    return redirectWithCookies(claimRedirect("error"), [clearOauth]);
  }
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    return GET(req);
  }
  await runNodeHandler(req, res, GET);
}

function publicOauthErrorFields(payload: unknown) {
  const fields: Record<string, string> = {};
  if (!payload || typeof payload !== "object") return fields;
  const record = payload as Record<string, unknown>;
  for (const key of ["error", "error_description", "title", "detail"] as const) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) fields[key] = value.trim();
  }
  return fields;
}

function throwOauthFailure(kind: string, status: number, payload: unknown): never {
  const fields = publicOauthErrorFields(payload);
  const details = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .join(" ");
  throw new Error(details ? `${kind} status=${status} ${details}` : `${kind} status=${status}`);
}

async function exchangeCode(request: Request, code: string, codeVerifier: string) {
  const clientId = xOauthClientId();
  const clientSecret = xOauthClientSecret();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUriFor(request),
    code_verifier: codeVerifier,
    client_id: clientId,
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (clientSecret) {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
  }

  const response = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers,
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throwOauthFailure("token_exchange_failed", response.status, payload);
  }
  return String(payload.access_token);
}

async function fetchCurrentUser(accessToken: string) {
  const response = await fetch("https://api.x.com/2/users/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const payload = await response.json().catch(() => ({}));
  const user = payload?.data;
  if (!response.ok || !user?.username) {
    throwOauthFailure("users_me_failed", response.status, payload);
  }
  return {
    id: String(user.id || ""),
    username: String(user.username || ""),
    name: String(user.name || ""),
  };
}

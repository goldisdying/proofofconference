import { runNodeHandler } from "./_form-utils.js";
import {
  exchangeProviderCode,
  fetchProviderProfile,
  isOauthProvider,
  profileLabel,
  profileMatchesNeil,
  providerConfigured,
} from "./_oauth-providers.js";
import {
  MISMATCH_COOKIE,
  OAUTH_COOKIE,
  PILOT_SLUG,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  claimRedirect,
  clearCookieHeader,
  cookieHeader,
  readOAuthState,
  redirectWithCookies,
  sanitizeIdentity,
  signPayload,
} from "./_x-oauth.js";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = (url.searchParams.get("error") || "").trim();
  const clearOauth = clearCookieHeader(request, OAUTH_COOKIE);
  const stored = readOAuthState(request);
  const provider = stored?.provider || "";

  if (error === "access_denied") {
    return redirectWithCookies(claimRedirect("cancelled", provider ? { provider } : {}), [clearOauth]);
  }
  if (error) {
    return redirectWithCookies(claimRedirect("error", provider ? { provider } : {}), [clearOauth]);
  }

  const code = (url.searchParams.get("code") || "").trim();
  const state = (url.searchParams.get("state") || "").trim();
  if (!code || !state || !stored || stored.state !== state || !isOauthProvider(provider) || provider !== "linkedin") {
    return redirectWithCookies(claimRedirect("error"), [clearOauth]);
  }
  if (!providerConfigured(provider)) {
    return redirectWithCookies(claimRedirect("setup-needed", { provider }), [clearOauth]);
  }

  try {
    const token = await exchangeProviderCode(request, provider, code);
    const profile = await fetchProviderProfile(provider, token);
    const label = sanitizeIdentity(profileLabel(profile)) || "another-account";

    if (!profileMatchesNeil(provider, profile)) {
      return redirectWithCookies(claimRedirect("mismatch", { provider, x_user: label }), [
        clearOauth,
        clearCookieHeader(request, SESSION_COOKIE),
        cookieHeader(
          request,
          MISMATCH_COOKIE,
          signPayload({ username: label, provider, exp: Date.now() + 10 * 60 * 1000 }),
          10 * 60,
        ),
      ]);
    }

    return redirectWithCookies(claimRedirect("verified", { provider }), [
      clearOauth,
      clearCookieHeader(request, MISMATCH_COOKIE),
      cookieHeader(
        request,
        SESSION_COOKIE,
        signPayload({
          slug: PILOT_SLUG,
          provider,
          username: label,
          userId: profile.id,
          matched: true,
          exp: Date.now() + SESSION_TTL_SEC * 1000,
        }),
        SESSION_TTL_SEC,
      ),
    ]);
  } catch {
    return redirectWithCookies(claimRedirect("error", { provider }), [clearOauth]);
  }
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    return GET(req);
  }
  await runNodeHandler(req, res, GET);
}

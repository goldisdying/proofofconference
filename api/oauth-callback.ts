import { json, parseBody, runNodeHandler } from "./_form-utils.js";
import {
  exchangeProviderCode,
  fetchProviderProfile,
  isOauthProvider,
  profileLabel,
  profileMatchesNeil,
  providerConfigured,
} from "./_oauth-providers.js";
import {
  MAGIC_EDIT_TTL_MS,
  MISMATCH_COOKIE,
  OAUTH_COOKIE,
  PILOT_SLUG,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  bearerMatchesSecret,
  claimRedirect,
  clearCookieHeader,
  cookieHeader,
  magicEditProfile,
  readMagicEditToken,
  readOAuthState,
  redirectWithCookies,
  sanitizeIdentity,
  signMagicEditToken,
  signPayload,
} from "./_x-oauth.js";

const INVALID_MAGIC_LINK = "/speakers/sharon-dow?claim_error=invalid_link";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.has("magic")) {
    return redeemMagicLink(request, url.searchParams.get("magic") || "");
  }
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

export async function POST(request: Request) {
  if (!bearerMatchesSecret(request)) {
    return json(401, { ok: false, error: "Unauthorized." });
  }
  let fields: Record<string, unknown> = {};
  try {
    fields = (await parseBody(request)) as Record<string, unknown>;
  } catch {
    return json(400, { ok: false, error: "Send a valid JSON object." });
  }
  if (fields.action !== "mint_magic_link") {
    return json(400, { ok: false, error: "Unsupported action." });
  }
  const slug = String(fields.slug || "").trim();
  if (!magicEditProfile(slug)) {
    return json(400, { ok: false, error: "This edit link is limited to approved speaker profiles." });
  }
  const minted = signMagicEditToken(slug);
  if (!minted) {
    return json(500, { ok: false, error: "Edit links are not configured." });
  }
  return json(200, { ok: true, url: minted.url, expiresAt: minted.expiresAt });
}

function redeemMagicLink(request: Request, token: string) {
  const magic = readMagicEditToken(token);
  if (!magic) return redirectWithCookies(INVALID_MAGIC_LINK, []);
  const exp = Date.now() + MAGIC_EDIT_TTL_MS;
  const maxAge = Math.floor(MAGIC_EDIT_TTL_MS / 1000);
  return redirectWithCookies(`${magic.profile.path}?edit=1`, [
    cookieHeader(
      request,
      SESSION_COOKIE,
      signPayload({
        slug: magic.slug,
        provider: "email",
        username: magic.username,
        matched: true,
        exp,
      }),
      maxAge,
    ),
  ]);
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "POST") return POST(req);
    return GET(req);
  }
  const method = String(req.method || "GET").toUpperCase();
  await runNodeHandler(req, res, method === "POST" ? POST : GET);
}

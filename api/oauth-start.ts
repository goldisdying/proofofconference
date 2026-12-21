import { runNodeHandler } from "./_form-utils.js";
import {
  isOauthProvider,
  providerAuthorizeUrl,
  providerConfigured,
} from "./_oauth-providers.js";
import {
  OAUTH_COOKIE,
  OAUTH_TTL_SEC,
  claimRedirect,
  cookieHeader,
  randomToken,
  redirectWithCookies,
  signPayload,
} from "./_x-oauth.js";
import { isKnownSpeakerSlug } from "./_speaker-claims.js";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get("slug") || "").trim();
  const provider = (url.searchParams.get("provider") || "").trim().toLowerCase();

  if (!isKnownSpeakerSlug(slug)) {
    return redirectWithCookies("/speakers", []);
  }
  if (!isOauthProvider(provider) || provider !== "linkedin") {
    return redirectWithCookies(claimRedirect(slug, "error"), []);
  }
  if (!providerConfigured(provider)) {
    return redirectWithCookies(claimRedirect(slug, "setup-needed", { provider }), []);
  }

  const state = randomToken(24);
  const cookie = cookieHeader(
    request,
    OAUTH_COOKIE,
    signPayload({
      state,
      slug,
      provider,
      exp: Date.now() + OAUTH_TTL_SEC * 1000,
    }),
    OAUTH_TTL_SEC,
  );

  return redirectWithCookies(providerAuthorizeUrl(request, provider, state), [cookie]);
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    return GET(req);
  }
  await runNodeHandler(req, res, GET);
}

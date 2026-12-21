import { runNodeHandler } from "./_form-utils.js";
import {
  OAUTH_COOKIE,
  OAUTH_TTL_SEC,
  claimRedirect,
  cookieHeader,
  oauthConfigured,
  pkceChallenge,
  randomToken,
  redirectUriFor,
  redirectWithCookies,
  signPayload,
  xOauthClientId,
} from "./_x-oauth.js";
import { isKnownSpeakerSlug } from "./_speaker-claims.js";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get("slug") || "").trim();
  if (!isKnownSpeakerSlug(slug)) {
    return redirectWithCookies("/speakers", []);
  }

  if (!oauthConfigured()) {
    return redirectWithCookies(claimRedirect(slug, "setup-needed"), []);
  }

  const state = randomToken(24);
  const codeVerifier = randomToken(48);
  const codeChallenge = pkceChallenge(codeVerifier);
  const redirectUri = redirectUriFor(request);
  const cookie = cookieHeader(
    request,
    OAUTH_COOKIE,
    signPayload({
      state,
      codeVerifier,
      slug,
      provider: "x",
      exp: Date.now() + OAUTH_TTL_SEC * 1000,
    }),
    OAUTH_TTL_SEC,
  );

  const authorize = new URL("https://x.com/i/oauth2/authorize");
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("client_id", xOauthClientId());
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("scope", "tweet.read users.read");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", codeChallenge);
  authorize.searchParams.set("code_challenge_method", "S256");

  return redirectWithCookies(authorize.toString(), [cookie]);
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    return GET(req);
  }
  await runNodeHandler(req, res, GET);
}

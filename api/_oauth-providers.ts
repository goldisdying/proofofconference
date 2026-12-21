import { linkedinSlugFromUserinfo } from "../src/lib/speaker-claim-match.js";
import {
  DEFAULT_REDIRECT_URI,
  PILOT_HANDLE,
  isSecureRequest,
  requestUrl,
} from "./_x-oauth.js";

export const OAUTH_PROVIDERS = ["linkedin", "google", "github"] as const;
export type OauthProvider = (typeof OAUTH_PROVIDERS)[number];

export const PILOT_EMAILS = new Set(["neil@proofofconference.com"]);
export const PILOT_LINKEDIN = "neiljacobs";
export const PILOT_GITHUB = "neiljacobs";

type ProviderProfile = {
  id: string;
  username: string;
  name: string;
  email: string;
  linkedinSlug: string;
};

export function isOauthProvider(value: string): value is OauthProvider {
  return (OAUTH_PROVIDERS as readonly string[]).includes(value);
}

export function providerConfigured(provider: OauthProvider) {
  return Boolean(providerClientId(provider));
}

export function providerClientId(provider: OauthProvider) {
  if (provider === "linkedin") return process.env.LINKEDIN_OAUTH_CLIENT_ID || process.env.LINKEDIN_CLIENT_ID || "";
  if (provider === "google") return process.env.GOOGLE_OAUTH_CLIENT_ID || "";
  return process.env.GITHUB_OAUTH_CLIENT_ID || "";
}

export function providerClientSecret(provider: OauthProvider) {
  if (provider === "linkedin") return process.env.LINKEDIN_OAUTH_CLIENT_SECRET || process.env.LINKEDIN_CLIENT_SECRET || "";
  if (provider === "google") return process.env.GOOGLE_OAUTH_CLIENT_SECRET || "";
  return process.env.GITHUB_OAUTH_CLIENT_SECRET || "";
}

export function providerRedirectUri(request: Request, provider: OauthProvider) {
  const envKey =
    provider === "linkedin"
      ? process.env.LINKEDIN_OAUTH_REDIRECT_URI
      : provider === "google"
        ? process.env.GOOGLE_OAUTH_REDIRECT_URI
        : process.env.GITHUB_OAUTH_REDIRECT_URI;
  if (envKey) return envKey;
  const url = requestUrl(request);
  if (url.host) {
    const proto = isSecureRequest(request) ? "https" : url.protocol.replace(":", "") || "https";
    return `${proto}://${url.host}/api/oauth-callback`;
  }
  return DEFAULT_REDIRECT_URI.replace("/api/x-oauth-callback", "/api/oauth-callback");
}

export function providerAuthorizeUrl(
  request: Request,
  provider: OauthProvider,
  state: string,
) {
  const redirectUri = providerRedirectUri(request, provider);
  const clientId = providerClientId(provider);
  if (provider === "linkedin") {
    const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("scope", "openid profile email");
    return url.toString();
  }
  if (provider === "google") {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    url.searchParams.set("scope", "openid email profile");
    return url.toString();
  }
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "read:user user:email");
  return url.toString();
}

export async function exchangeProviderCode(
  request: Request,
  provider: OauthProvider,
  code: string,
) {
  const redirectUri = providerRedirectUri(request, provider);
  const clientId = providerClientId(provider);
  const clientSecret = providerClientSecret(provider);

  if (provider === "github") {
    const response = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.access_token) throw new Error("token_exchange_failed");
    return String(payload.access_token);
  }

  const tokenUrl =
    provider === "linkedin"
      ? "https://www.linkedin.com/oauth/v2/accessToken"
      : "https://oauth2.googleapis.com/token";
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error("token_exchange_failed");
  return String(payload.access_token);
}

export async function fetchProviderProfile(provider: OauthProvider, accessToken: string): Promise<ProviderProfile> {
  if (provider === "github") {
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "ProofOfConference",
    };
    const userResponse = await fetch("https://api.github.com/user", { headers });
    const user = await userResponse.json().catch(() => ({}));
    if (!userResponse.ok || !user?.login) throw new Error("profile_failed");
    let email = String(user.email || "");
    if (!email) {
      const emailResponse = await fetch("https://api.github.com/user/emails", { headers });
      const emails = await emailResponse.json().catch(() => []);
      const primary = Array.isArray(emails)
        ? emails.find((entry) => entry?.primary && entry?.verified) || emails.find((entry) => entry?.verified)
        : null;
      email = String(primary?.email || "");
    }
    return {
      id: String(user.id || ""),
      username: String(user.login || ""),
      name: String(user.name || user.login || ""),
      email,
      linkedinSlug: "",
    };
  }

  const userinfoUrl =
    provider === "linkedin"
      ? "https://api.linkedin.com/v2/userinfo"
      : "https://openidconnect.googleapis.com/v1/userinfo";
  const response = await fetch(userinfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const user = await response.json().catch(() => ({}));
  if (!response.ok || !(user?.sub || user?.email || user?.name)) throw new Error("profile_failed");
  return {
    id: String(user.sub || ""),
    username: String(user.preferred_username || user.email || user.name || ""),
    name: String(user.name || ""),
    email: String(user.email || ""),
    linkedinSlug: provider === "linkedin" ? linkedinSlugFromUserinfo(user) : "",
  };
}

export function profileMatchesNeil(provider: OauthProvider, profile: ProviderProfile) {
  const email = profile.email.trim().toLowerCase();
  if (email && PILOT_EMAILS.has(email)) return true;
  const username = profile.username.replace(/^@/, "").trim().toLowerCase();
  if (provider === "linkedin" && (username === PILOT_LINKEDIN || username.includes("/in/neiljacobs"))) {
    return true;
  }
  if (provider === "github" && username === PILOT_GITHUB) return true;
  if (provider === "google" && username === PILOT_HANDLE) return true;
  return false;
}

export function profileLabel(profile: ProviderProfile) {
  return profile.email || profile.username || profile.name || "another account";
}

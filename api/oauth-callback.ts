import { deliverSubmission, isValidEmail, json, parseBody, runNodeHandler } from "./_form-utils.js";
import {
  exchangeProviderCode,
  fetchProviderProfile,
  isOauthProvider,
  profileLabel,
  providerConfigured,
} from "./_oauth-providers.js";
import { claimTarget, evaluateLinkedInClaim, isClaimedSpeaker, notifySpeakerClaim } from "./_speaker-claims.js";
import {
  MAGIC_EDIT_TTL_MS,
  MAGIC_REQUEST_COOKIE,
  MAGIC_REQUEST_COOLDOWN_SEC,
  MISMATCH_COOKIE,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  bearerMatchesSecret,
  claimRedirect,
  claimedMagicEditProfile,
  clearCookieHeader,
  cookieHeader,
  jsonWithCookies,
  magicEditProfile,
  magicRequestCoolingDown,
  matchClaimedSpeakerByEmail,
  normalizeEmail,
  readMagicEditToken,
  readOAuthState,
  redirectWithCookies,
  sanitizeIdentity,
  signMagicEditToken,
  signPayload,
  speakerEmailMatches,
} from "./_x-oauth.js";

const INVALID_MAGIC_LINK = "/speakers/sharon-dow?claim_error=invalid_link";
const MAGIC_LINK_SENT_MESSAGE =
  "If that email matches this profile, we've sent a sign-in link. Check your inbox—it expires in 30 minutes.";
const MAGIC_LINK_REQUEST_TTL_MS = 30 * 60 * 1000;

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.has("magic")) {
    return redeemMagicLink(request, url.searchParams.get("magic") || "");
  }
  const error = (url.searchParams.get("error") || "").trim();
  const clearOauth = clearCookieHeader(request, OAUTH_COOKIE);
  const stored = readOAuthState(request);
  const provider = stored?.provider || "";

  const slug = stored?.slug || "";
  if (error === "access_denied") {
    return redirectWithCookies(claimRedirect(slug, "cancelled", provider ? { provider } : {}), [clearOauth]);
  }
  if (error) {
    return redirectWithCookies(claimRedirect(slug, "error", provider ? { provider } : {}), [clearOauth]);
  }

  const code = (url.searchParams.get("code") || "").trim();
  const state = (url.searchParams.get("state") || "").trim();
  if (!code || !state || !stored || stored.state !== state || !isOauthProvider(provider) || provider !== "linkedin") {
    return redirectWithCookies(claimRedirect(slug, "error"), [clearOauth]);
  }
  if (!providerConfigured(provider)) {
    return redirectWithCookies(claimRedirect(slug, "setup-needed", { provider }), [clearOauth]);
  }

  try {
    const token = await exchangeProviderCode(request, provider, code);
    const profile = await fetchProviderProfile(provider, token);
    const label = sanitizeIdentity(profileLabel(profile)) || "another-account";
    const decision = evaluateLinkedInClaim(claimTarget(slug), profile);

    if (decision.outcome === "mismatch") {
      return redirectWithCookies(claimRedirect(slug, "mismatch", { provider, x_user: label }), [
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

    const accountEmail = isValidEmail(profile.email) ? String(profile.email).trim() : "";
    const claimed = isClaimedSpeaker(slug);
    if (!claimed) {
      await notifySpeakerClaim({
        slug,
        speakerName: decision.speakerName,
        provider,
        authHandle: decision.authHandle,
        verificationStatus: decision.verificationStatus,
        matchedProfileHandle: decision.matchedProfileHandle,
        ...(accountEmail ? { accountEmail } : {}),
      });
    }

    return redirectWithCookies(claimRedirect(slug, claimed ? "verified" : "pending", { provider }), [
      clearOauth,
      clearCookieHeader(request, MISMATCH_COOKIE),
      cookieHeader(
        request,
        SESSION_COOKIE,
        signPayload({
          slug,
          provider,
          username: label,
          userId: profile.id,
          matched: true,
          verificationStatus: decision.verificationStatus,
          matchedProfileHandle: decision.matchedProfileHandle,
          oauthSlug: profile.linkedinSlug || "",
          ...(accountEmail ? { accountEmail } : {}),
          exp: Date.now() + SESSION_TTL_SEC * 1000,
        }),
        SESSION_TTL_SEC,
      ),
    ]);
  } catch {
    return redirectWithCookies(claimRedirect(slug, "error", { provider }), [clearOauth]);
  }
}

export async function POST(request: Request) {
  let fields: Record<string, unknown> = {};
  try {
    fields = (await parseBody(request)) as Record<string, unknown>;
  } catch {
    if (!bearerMatchesSecret(request)) {
      return json(401, { ok: false, error: "Unauthorized." });
    }
    return json(400, { ok: false, error: "Send a valid JSON object." });
  }
  if (fields.action === "request_magic_link") {
    return requestMagicLink(request, fields);
  }
  if (!bearerMatchesSecret(request)) {
    return json(401, { ok: false, error: "Unauthorized." });
  }
  if (fields.action !== "mint_magic_link") {
    return json(400, { ok: false, error: "Unsupported action." });
  }
  const slug = String(fields.slug || "").trim();
  if (!claimedMagicEditProfile(slug)) {
    return json(400, { ok: false, error: "This edit link is limited to claimed speaker profiles." });
  }
  const minted = signMagicEditToken(slug);
  if (!minted) {
    return json(500, { ok: false, error: "Edit links are not configured." });
  }
  return json(200, { ok: true, url: minted.url, expiresAt: minted.expiresAt });
}

async function requestMagicLink(request: Request, fields: Record<string, unknown>) {
  const email = normalizeEmail(fields.email);
  if (!email) {
    return json(400, { ok: false, error: "Enter a valid email address." });
  }

  const coolingDown = magicRequestCoolingDown(request);
  const requestedSlug = String(fields.slug || "").trim();
  const neutral = jsonWithCookies(
    200,
    { ok: true, message: MAGIC_LINK_SENT_MESSAGE },
    coolingDown ? [] : [cookieHeader(request, MAGIC_REQUEST_COOKIE, "1", MAGIC_REQUEST_COOLDOWN_SEC)],
  );

  let slug = requestedSlug;
  const emailMatched = requestedSlug ? speakerEmailMatches(requestedSlug, email) : false;
  let profile = requestedSlug ? claimedMagicEditProfile(requestedSlug) : null;
  let matched = Boolean(profile) && emailMatched;
  if (!requestedSlug) {
    const found = matchClaimedSpeakerByEmail(email);
    slug = found?.slug || "";
    profile = found?.profile || null;
    matched = Boolean(found);
  }
  if (coolingDown || !profile || !matched) return neutral;

  const minted = signMagicEditToken(slug, MAGIC_LINK_REQUEST_TTL_MS);
  if (!minted) {
    console.error("magic_link_request could not be signed", slug);
    return neutral;
  }

  try {
    const sent = await sendResendMagicLink(email, minted.url);
    if (!sent) {
      await deliverSubmission({
        type: "magic_link_request",
        fields: {
          slug,
          speakerName: profile.name,
          email,
          editUrl: minted.url,
          expiresAt: minted.expiresAt,
        },
      });
    }
  } catch {
    console.error("magic_link_request delivery failed", slug);
  }
  return neutral;
}

async function sendResendMagicLink(to: string, editUrl: string) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) return false;
  const from = (process.env.RESEND_FROM_EMAIL || "").trim()
    || "Proof of Conference <noreply@proofofconference.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your Proof of Conference sign-in link",
      text: magicLinkText(editUrl),
      html: magicLinkHtml(editUrl),
    }),
  });
  if (!response.ok) {
    console.error("resend magic link failed", response.status);
    return false;
  }
  return true;
}

function magicLinkText(editUrl: string) {
  return [
    "Sign in to edit your Proof of Conference speaker profile.",
    "",
    editUrl,
    "",
    "This link expires in 30 minutes. If you didn't request it, you can ignore this email.",
  ].join("\n");
}

function magicLinkHtml(editUrl: string) {
  const href = escapeHtml(editUrl);
  return [
    "<!DOCTYPE html>",
    "<html><body style=\"margin:0;padding:24px;background:#f6f1e8;color:#160b00;font-family:Georgia,serif;line-height:1.5\">",
    "<p style=\"margin:0 0 16px\">Sign in to edit your Proof of Conference speaker profile.</p>",
    `<p style="margin:0 0 16px"><a href="${href}" style="display:inline-block;background:#fd910a;color:#160b00;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:12px">Sign in to edit</a></p>`,
    `<p style="margin:0 0 16px">Or paste this link into your browser:<br><a href="${href}">${href}</a></p>`,
    "<p style=\"margin:0;color:#5c5348\">This link expires in 30 minutes. If you didn't request it, you can ignore this email.</p>",
    "</body></html>",
  ].join("");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

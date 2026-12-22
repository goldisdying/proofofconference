import {
  asString,
  isTruthy,
  isValidEmail,
  json,
  methodNotAllowed,
  parseBody,
  runNodeHandler,
} from "./_form-utils.js";
import { readSession } from "./_x-oauth.js";
import { claimTarget, decisionForSession, mismatchMessage, notifySpeakerClaim } from "./_speaker-claims.js";
import { normalizeXHandle } from "../src/lib/speaker-claim-match.js";
import {
  moderateSpeakerClaim,
  parsePhotoUploadDataUrl,
  xaiModerationConfigured,
} from "./_xai-moderation.js";
const FEE_TYPES = new Set(["Set fee", "No", "Prefer not to say", "It depends"]);
const FORMATS = new Set(["Keynotes", "Panels", "Workshops", "Fireside chats"]);
const TRAVEL = new Set(["Yes", "No", "It depends"]);
const TRAVEL_MAIN = new Set(["All travel", "Yes", "No", "It depends"]);
const SOCIAL_PLATFORMS = new Set(["X", "LinkedIn", "Instagram", "TikTok", "YouTube", "Nostr", "GitHub", "Website", "Other"]);
const MAX_SOCIAL_LINKS = 12;
const MAX_SOCIAL_URL = 500;
const PHOTO_SYNC_SOURCES = new Set(["none", "x", "linkedin", "instagram", "upload"]);

type ClaimFields = Record<string, unknown>;

function logClaim(level: "log" | "error", step: string, details: Record<string, unknown> = {}) {
  const payload = { step, ...details };
  if (level === "error") console.error("[speaker-claim]", payload);
  else console.log("[speaker-claim]", payload);
}

export async function GET() {
  return methodNotAllowed();
}

export async function POST(request: Request) {
  let slug = "";
  try {
    const session = readSession(request);
    if (!session) {
      logClaim("error", "session", { status: 401, error: "missing_session" });
      return json(401, { ok: false, error: "Sign in to edit this speaker profile." });
    }
    slug = session.slug;
    logClaim("log", "session", {
      slug,
      provider: session.provider,
      matched: session.matched,
      verificationStatus: session.verificationStatus || "",
    });
    if (!session.matched) {
      logClaim("error", "session", { slug, status: 403, error: "unmatched_session" });
      return json(403, { ok: false, error: "The signed-in account does not match this speaker." });
    }
    const decision = decisionForSession(session);
    if (!claimTarget(session.slug) || decision.outcome === "mismatch") {
      logClaim("error", "match", { slug, status: 403, error: "claim_mismatch", outcome: decision.outcome });
      return json(403, { ok: false, error: mismatchMessage(decision, session.provider) });
    }

    const fields = (await parseBody(request)) as ClaimFields;
    if (asString(fields.action) === "set_account_email") {
      return saveAccountEmail(fields, session, decision);
    }
    const errors = validateClaim(fields, session.slug, decision.authHandle, session.provider);
    if (errors.length) {
      logClaim("error", "validate", { slug, status: 400, error: errors[0], errorCount: errors.length });
      return json(400, { ok: false, error: errors[0], errors });
    }

    const photo = parsePhotoUploadDataUrl(fields.photoUploadDataUrl ?? fields.photoDataUrl);
    if (!photo.ok) {
      logClaim("error", "photo", { slug, status: 400, error: photo.error });
      return json(400, { ok: false, error: photo.error });
    }
    if (photo.dataUrl && !xaiModerationConfigured()) {
      logClaim("error", "photo", { slug, status: 400, error: "moderation_unconfigured" });
      return json(400, { ok: false, error: "Custom photo uploads require automated image screening to be enabled." });
    }
    const photoSyncSource = cleanPhotoSyncSource(fields.photoSyncSource) || "none";
    if (photoSyncSource === "upload" && !photo.dataUrl) {
      logClaim("error", "photo", { slug, status: 400, error: "missing_upload" });
      return json(400, { ok: false, error: "Choose a JPEG, PNG, or WebP photo to upload." });
    }
    if (photoSyncSource === "upload" && !xaiModerationConfigured()) {
      logClaim("error", "photo", { slug, status: 400, error: "moderation_unconfigured" });
      return json(400, { ok: false, error: "Custom photo uploads require automated image screening to be enabled." });
    }

    const clean: Record<string, unknown> = { ...publicClaim(fields, session, decision) };
    const target = claimTarget(session.slug);
    logClaim("log", "moderation_start", { slug, photoSyncSource, hasPhotoUpload: Boolean(photo.dataUrl) });
    const moderation = await moderateSpeakerClaim({
      speakerName: target?.name || session.slug,
      speakerSlug: session.slug,
      headline: String(clean.headline || ""),
      bio: String(clean.bio || ""),
      missedPastConferences: String(clean.missedPastConferences || ""),
      feeAmount: String(clean.feeAmount || ""),
      socialLinks: Array.isArray(clean.social_links) ? clean.social_links as Array<{ platform?: string; url?: string }> : [],
      photoDataUrl: photoSyncSource === "upload" ? photo.dataUrl : "",
    });
    logClaim(moderation.status === "rejected" || moderation.status === "error_hold" ? "error" : "log", "moderation", {
      slug,
      status: moderation.status,
      allowed: moderation.allowed,
      categories: moderation.categories,
    });
    if (moderation.status === "rejected") {
      return json(400, {
        ok: false,
        error: moderation.reason || "This submission did not pass automated screening.",
        moderationCategories: moderation.categories,
      });
    }
    clean.xaiModeration = moderation;
    if (photoSyncSource === "upload" && moderation.status === "approved" && photo.dataUrl) {
      clean.photoUploadDataUrl = photo.dataUrl;
    }
    const forwarded = await forwardClaim(clean);
    logClaim("log", "complete", { slug, status: 200, delivered: forwarded.delivered, moderation: moderation.status });
    return json(200, { ok: true });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) || 500 : 500;
    const message =
      status !== 500 && error instanceof Error
        ? error.message
        : "Something went wrong. Please try again.";
    logClaim("error", "error", {
      slug,
      status,
      error: error instanceof Error ? error.message : "claim_failed",
    });
    return json(status, { ok: false, error: message });
  }
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "POST") return POST(req);
    return GET();
  }
  const method = String(req.method || "GET").toUpperCase();
  await runNodeHandler(req, res, method === "POST" ? POST : GET);
}

async function saveAccountEmail(
  fields: ClaimFields,
  session: { slug: string; provider: string },
  decision: { authHandle: string; verificationStatus: string; matchedProfileHandle: string; speakerName: string },
) {
  const slug = asString(fields.slug) || asString(fields.speakerSlug);
  const accountEmail = asString(fields.accountEmail);
  if (!slug || slug !== session.slug) {
    logClaim("error", "account_email", { slug: session.slug, status: 400, error: "slug_mismatch" });
    return json(400, { ok: false, error: "Choose a speaker profile to claim." });
  }
  if (!accountEmail) {
    logClaim("error", "account_email", { slug, status: 400, error: "missing_email" });
    return json(400, { ok: false, error: "Enter a valid account email." });
  }
  if (!isValidEmail(accountEmail)) {
    logClaim("error", "account_email", { slug, status: 400, error: "invalid_email" });
    return json(400, { ok: false, error: "Enter a valid account email." });
  }
  const target = claimTarget(session.slug);
  await notifySpeakerClaim(
    {
      slug: session.slug,
      speakerName: target?.name || decision.speakerName || session.slug,
      provider: session.provider,
      authHandle: decision.authHandle,
      verificationStatus: decision.verificationStatus,
      matchedProfileHandle: decision.matchedProfileHandle,
      accountEmail,
      action: "set_account_email",
    },
    { timeoutMs: 8000, failOnError: true },
  );
  logClaim("log", "account_email", { slug, status: 200, delivered: "webhook_or_none" });
  return json(200, {
    ok: true,
    message: "Saved — once your checkmark is live, use this email to sign in and edit your profile.",
  });
}

function asList(value: unknown) {
  if (Array.isArray(value)) return value.map(asString).filter(Boolean);
  return asString(value)
    .split(",")
    .map((item: string) => item.trim())
    .filter(Boolean);
}

function isSafeHttpUrl(value: string) {
  if (!value || value.length > MAX_SOCIAL_URL) return false;
  if (/[\s<>'"`]/.test(value)) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (!parsed.hostname) return false;
    return true;
  } catch {
    return false;
  }
}

function hostnameOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function isXUrl(url: string) {
  const host = hostnameOf(url);
  return host === "x.com" || host === "twitter.com";
}

function canonicalSocialUrl(url: string) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "") || "";
    return `${parsed.protocol}//${host}${path}${parsed.search}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function asSocialLinks(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    return [{ platform: asString(record.platform), url: asString(record.url) }];
  });
}

function lockedXLink(xUrl: string) {
  return { platform: "X", url: xUrl };
}

function normalizeSocialLinks(value: unknown, xUrl: string) {
  const links = [];
  const seenUrls = new Set<string>();
  const seenPlatforms = new Set<string>();
  if (xUrl) {
    links.push(lockedXLink(xUrl));
    seenUrls.add(canonicalSocialUrl(xUrl));
    seenPlatforms.add("X");
  }
  for (const item of asSocialLinks(value)) {
    const platform = item.platform;
    const url = item.url.trim();
    if (!platform && !url) continue;
    if (platform === "X" || isXUrl(url)) continue;
    if (!SOCIAL_PLATFORMS.has(platform) || !isSafeHttpUrl(url)) continue;
    const canonical = canonicalSocialUrl(url);
    if (seenUrls.has(canonical)) continue;
    if (platform !== "Other" && platform !== "Website" && seenPlatforms.has(platform)) continue;
    seenUrls.add(canonical);
    if (platform !== "Other") seenPlatforms.add(platform);
    links.push({ platform, url });
    if (links.length >= MAX_SOCIAL_LINKS) break;
  }
  return links;
}

function validateClaim(fields: ClaimFields, sessionSlug: string, authHandle: string, provider: string) {
  const errors: string[] = [];
  const slug = asString(fields.speakerSlug);
  const target = claimTarget(sessionSlug);
  const handle = normalizeXHandle(fields.xHandle);
  const headline = asString(fields.headline);
  const formats = asList(fields.formats);
  const travelCovered = asString(fields.travelCovered);
  const flightCovered = asString(fields.flightCovered);
  const hotelCovered = asString(fields.hotelCovered);
  const travelBreakdown = asString(fields.travelBreakdown);
  const feeType = asString(fields.feeType);
  const { accountEmail, bookingEmail } = claimEmails(fields);
  const bio = asString(fields.bio);
  const missedPastConferences = asString(fields.missedPastConferences);
  const openToModerating = fields.open_to_moderating ?? fields.openToModerating;
  const socialLinks = fields.social_links ?? fields.socialLinks;
  const lockedXUrl = provider === "x" && authHandle
    ? `https://x.com/${authHandle}`
    : target?.xHandle
      ? `https://x.com/${target.xHandle}`
      : "";

  if (!target || slug !== sessionSlug) errors.push("Choose a speaker profile to claim.");
  if (provider === "x") {
    if (!authHandle) errors.push("X handle is required.");
    else if (handle && handle !== authHandle) errors.push("X handle must match the signed-in X account.");
  }
  if (!headline) errors.push("Speaking headline is required.");
  else if (headline.length > 140) errors.push("Keep the speaking headline to 140 characters or fewer.");
  if (!formats.length) errors.push("Select at least one speaking format.");
  else if (formats.some((format: string) => !FORMATS.has(format))) errors.push("Select valid speaking formats.");
  if (!TRAVEL_MAIN.has(travelCovered)) errors.push("Travel coverage must be All travel, Yes, No, or It depends.");
  if (travelBreakdown === "true" || travelBreakdown === "yes") {
    if (!TRAVEL.has(flightCovered)) errors.push("Flight coverage must be Yes, No, or It depends.");
    if (!TRAVEL.has(hotelCovered)) errors.push("Hotel coverage must be Yes, No, or It depends.");
  }
  if (!FEE_TYPES.has(feeType)) errors.push("Select a valid speaking fee option.");
  if (!accountEmail) errors.push("Account email is required.");
  else if (!isValidEmail(accountEmail)) errors.push("Enter a valid account email.");
  if (bookingEmail && !isValidEmail(bookingEmail)) errors.push("Enter a valid public booking email.");
  if (!bio) errors.push("Bio is required.");
  else if (bio.length > 2000) errors.push("Keep the bio to 2000 characters or fewer.");
  if (missedPastConferences.length > 2000) {
    errors.push("Keep missed past conferences to 2000 characters or fewer.");
  }
  if (
    openToModerating != null
    && openToModerating !== ""
    && typeof openToModerating !== "boolean"
    && !["true", "false", "yes", "no", "on", "off", "1", "0"].includes(asString(openToModerating).toLowerCase())
  ) {
    errors.push("Open to moderating must be true or false.");
  }
  const photoSyncSource = cleanPhotoSyncSource(fields.photoSyncSource);
  if (photoSyncSource == null) {
    errors.push("Choose a valid profile photo source.");
  } else if (
    photoSyncSource !== "none"
    && photoSyncSource !== "upload"
    && !claimHasPhotoSource(fields, photoSyncSource, lockedXUrl)
  ) {
    errors.push("Add that social profile before syncing a photo from it.");
  }
  if (socialLinks != null && socialLinks !== "") {
    if (!Array.isArray(socialLinks)) {
      errors.push("Social links must be a list of platform and URL pairs.");
    } else if (socialLinks.length > MAX_SOCIAL_LINKS) {
      errors.push("Keep social accounts to 12 or fewer.");
    } else {
      for (const item of socialLinks) {
        if (!item || typeof item !== "object") {
          errors.push("Each social account needs a platform and URL.");
          break;
        }
        const record = item as Record<string, unknown>;
        const platform = asString(record.platform);
        const url = asString(record.url);
        if (!platform && !url) continue;
        if (platform === "X" || isXUrl(url)) {
          if (lockedXUrl && url && canonicalSocialUrl(url) !== canonicalSocialUrl(lockedXUrl) && url.replace(/\/+$/, "") !== lockedXUrl) {
            errors.push("The verified X account cannot be changed.");
            break;
          }
          continue;
        }
        if (!SOCIAL_PLATFORMS.has(platform)) {
          errors.push("Choose a valid social platform.");
          break;
        }
        if (!url) {
          errors.push("Add a URL for each social account.");
          break;
        }
        if (!isSafeHttpUrl(url)) {
          errors.push("Social links must start with https:// or http://.");
          break;
        }
      }
    }
  }
  return errors;
}

function isOpenToModerating(fields: ClaimFields) {
  const value = fields.open_to_moderating ?? fields.openToModerating;
  if (typeof value === "boolean") return value;
  return isTruthy(value);
}

function claimEmails(fields: ClaimFields) {
  const accountEmail = asString(fields.accountEmail) || asString(fields.contactEmail);
  const useSameBookingEmail = isTruthy(fields.useSameBookingEmail) || isTruthy(fields.sameBookingEmail);
  const bookingEmail = useSameBookingEmail ? accountEmail : asString(fields.bookingEmail);
  return { accountEmail, bookingEmail };
}

function publicClaim(fields: ClaimFields, session: { slug: string; provider: string }, decision: { authHandle: string; verificationStatus: string; matchedProfileHandle: string }) {
  const feeType = asString(fields.feeType);
  const target = claimTarget(session.slug);
  const { accountEmail, bookingEmail } = claimEmails(fields);
  const xUrl = session.provider === "x" && decision.authHandle
    ? `https://x.com/${decision.authHandle}`
    : target?.xHandle
      ? `https://x.com/${target.xHandle}`
      : "";
  return {
    speakerSlug: session.slug,
    xHandle: session.provider === "x" ? decision.authHandle : target?.xHandle || "",
    verificationStatus: decision.verificationStatus,
    authProvider: session.provider,
    authHandle: decision.authHandle,
    matchedProfileHandle: decision.matchedProfileHandle,
    verificationCode: asString(fields.verificationCode),
    headline: asString(fields.headline),
    formats: asList(fields.formats).filter((format: string) => FORMATS.has(format)),
    travelCovered: asString(fields.travelCovered),
    flightCovered: asString(fields.flightCovered),
    hotelCovered: asString(fields.hotelCovered),
    travelBreakdown: asString(fields.travelBreakdown) === "true" || fields.travelBreakdown === true ? "true" : "",
    feeType,
    feeAmount: feeType === "Set fee" ? asString(fields.feeAmount) : "",
    accountEmail,
    bookingEmail,
    contactEmail: bookingEmail || accountEmail,
    bio: asString(fields.bio),
    missedPastConferences: asString(fields.missedPastConferences),
    missedPastConferencesStatus: asString(fields.missedPastConferences) ? "submitted_for_review" : "",
    open_to_moderating: isOpenToModerating(fields),
    social_links: normalizeSocialLinks(fields.social_links ?? fields.socialLinks, xUrl),
    photoSyncSource: cleanPhotoSyncSource(fields.photoSyncSource) || "none",
  };
}

function cleanPhotoSyncSource(value: unknown) {
  if (value == null || value === "") return "none";
  const raw = asString(value).toLowerCase();
  if (!raw) return "none";
  if (!PHOTO_SYNC_SOURCES.has(raw)) return null;
  return raw;
}

function hasProfilePath(url: string) {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "");
    return Boolean(path && path !== "/");
  } catch {
    return false;
  }
}

function claimHasPhotoSource(fields: ClaimFields, source: string, xUrl: string) {
  const links = normalizeSocialLinks(fields.social_links ?? fields.socialLinks, xUrl);
  return links.some((link) => {
    if (!hasProfilePath(link.url)) return false;
    if (source === "x") return link.platform === "X" || isXUrl(link.url);
    if (source === "linkedin") return link.platform === "LinkedIn" || hostnameOf(link.url).endsWith("linkedin.com");
    if (source === "instagram") return link.platform === "Instagram" || hostnameOf(link.url).endsWith("instagram.com");
    return false;
  });
}

async function forwardClaim(fields: Record<string, unknown>) {
  const webhookUrl = process.env.POC_WEBHOOK_URL;
  if (!webhookUrl) return { delivered: "none" };

  const webhookSecret = process.env.POC_WEBHOOK_SECRET;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (webhookSecret) headers.Authorization = `Bearer ${webhookSecret}`;

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: "speaker_claim",
      submittedAt: new Date().toISOString(),
      ...fields,
    }),
  });
  if (!response.ok) {
    logClaim("error", "forward", { status: 502, httpStatus: response.status, error: "webhook_failed" });
    const error = new Error("The claim could not be delivered. Please try again.") as Error & { status?: number };
    error.status = 502;
    throw error;
  }
  return { delivered: "webhook" };
}

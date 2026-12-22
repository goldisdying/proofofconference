const DEFAULT_MODEL = "grok-4.3";
const MAX_PHOTO_BYTES = 500 * 1024;
const PHOTO_DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export type ModerationStatus = "approved" | "rejected" | "error_hold" | "unconfigured";

export type ModerationResult = {
  status: ModerationStatus;
  allowed: boolean;
  reason: string;
  categories: string[];
  model: string;
};

export type SpeakerClaimModerationInput = {
  speakerName: string;
  speakerSlug: string;
  headline: string;
  bio: string;
  missedPastConferences: string;
  feeAmount: string;
  socialLinks: Array<{ platform?: string; url?: string }>;
  photoDataUrl?: string;
};

export function xaiModerationConfigured() {
  return Boolean(process.env.XAI_API_KEY?.trim());
}

export function xaiModerationModel() {
  return (process.env.XAI_MODERATION_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
}

export function parsePhotoUploadDataUrl(value: unknown) {
  if (value == null || value === "") return { ok: true as const, dataUrl: "" };
  if (typeof value !== "string") return { ok: false as const, error: "Upload a JPEG, PNG, or WebP photo." };
  const raw = value.trim();
  const match = raw.match(PHOTO_DATA_URL);
  if (!match) return { ok: false as const, error: "Upload a JPEG, PNG, or WebP photo." };
  let bytes: Buffer;
  try {
    bytes = Buffer.from(match[2], "base64");
  } catch {
    return { ok: false as const, error: "That photo could not be read. Try another JPEG, PNG, or WebP file." };
  }
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) {
    return { ok: false as const, error: "Keep the uploaded photo under 500 KB." };
  }
  if (!looksLikeImage(bytes, match[1])) {
    return { ok: false as const, error: "That file is not a valid JPEG, PNG, or WebP photo." };
  }
  return { ok: true as const, dataUrl: raw };
}

export function parseModerationJson(text: string) {
  const stripped = String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(stripped.slice(start, end + 1)) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.allowed !== "boolean") return null;
    const categories = Array.isArray(parsed.categories)
      ? parsed.categories.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 12)
      : [];
    return {
      allowed: parsed.allowed,
      reason: String(parsed.reason || "").trim().slice(0, 400),
      categories,
    };
  } catch {
    return null;
  }
}

function logModeration(level: "log" | "error", step: string, details: Record<string, unknown> = {}) {
  const payload = { step, ...details };
  if (level === "error") console.error("[xai-moderation]", payload);
  else console.log("[xai-moderation]", payload);
}

export async function moderateSpeakerClaim(input: SpeakerClaimModerationInput): Promise<ModerationResult> {
  const model = xaiModerationModel();
  const slug = input.speakerSlug;
  if (!xaiModerationConfigured()) {
    logModeration("log", "skip", { slug, status: "unconfigured" });
    return { status: "unconfigured", allowed: true, reason: "", categories: [], model: "" };
  }

  const photo = input.photoDataUrl ? parsePhotoUploadDataUrl(input.photoDataUrl) : { ok: true as const, dataUrl: "" };
  if (!photo.ok) {
    logModeration("error", "photo", { slug, status: "rejected", error: photo.error });
    return { status: "rejected", allowed: false, reason: photo.error, categories: ["invalid_photo"], model };
  }

  const userContent: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: JSON.stringify({
        speakerName: input.speakerName,
        speakerSlug: input.speakerSlug,
        headline: input.headline,
        bio: input.bio,
        missedPastConferences: input.missedPastConferences,
        feeAmount: input.feeAmount,
        socialLinks: input.socialLinks,
        hasPhoto: Boolean(photo.dataUrl),
      }),
    },
  ];
  if (photo.dataUrl) {
    userContent.push({ type: "image_url", image_url: { url: photo.dataUrl } });
  }

  try {
    logModeration("log", "request", { slug, model, hasPhoto: Boolean(photo.dataUrl) });
    const response = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.XAI_API_KEY?.trim()}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model,
        temperature: 0,
        reasoning_effort: process.env.XAI_MODERATION_REASONING_EFFORT?.trim() || "none",
        messages: [
          { role: "system", content: MODERATION_PROMPT },
          { role: "user", content: userContent },
        ],
      }),
    });
    const payload = await response.json().catch(() => ({}));
    const content = payload?.choices?.[0]?.message?.content;
    const parsed = parseModerationJson(typeof content === "string" ? content : "");
    if (!response.ok || !parsed) {
      logModeration("error", "response", {
        slug,
        httpStatus: response.status,
        parsed: Boolean(parsed),
        status: "error_hold",
        error: payload && typeof payload === "object" && "error" in payload
          ? String((payload as { error?: { code?: string; message?: string } }).error?.code
            || (payload as { error?: { message?: string } }).error?.message
            || "screening_unavailable")
          : "screening_unavailable",
      });
      return {
        status: "error_hold",
        allowed: false,
        reason: "Automated screening could not finish. This claim is held for review.",
        categories: ["screening_unavailable"],
        model,
      };
    }
    if (!parsed.allowed) {
      logModeration("error", "result", {
        slug,
        httpStatus: response.status,
        status: "rejected",
        categories: parsed.categories,
      });
      return {
        status: "rejected",
        allowed: false,
        reason: parsed.reason || "This submission did not pass automated screening.",
        categories: parsed.categories,
        model,
      };
    }
    logModeration("log", "result", {
      slug,
      httpStatus: response.status,
      status: "approved",
      categories: parsed.categories,
    });
    return {
      status: "approved",
      allowed: true,
      reason: parsed.reason,
      categories: parsed.categories,
      model,
    };
  } catch (error) {
    logModeration("error", "error", {
      slug,
      status: "error_hold",
      error: error instanceof Error ? error.message : "moderation_failed",
    });
    return {
      status: "error_hold",
      allowed: false,
      reason: "Automated screening could not finish. This claim is held for review.",
      categories: ["screening_unavailable"],
      model,
    };
  }
}

const MODERATION_PROMPT = [
  "You moderate Bitcoin conference speaker profile submissions for Proof of Conference.",
  "Return JSON only, with no markdown, in this exact shape:",
  '{"allowed": boolean, "reason": string, "categories": string[]}',
  "Screen every text field: headline, bio, missedPastConferences, feeAmount, and social link URLs.",
  "Reject profanity, hate speech or slurs, illegal content, spam, crypto scams, phishing, sketchy URLs, impersonation, off-topic promotions, and HTML or script injection.",
  "If an image is included, also reject nudity or NSFW content, gore or violence, hate symbols, offensive gestures or text, illegal content, and obvious spam or QR-code scams.",
  "Allow ordinary speaker bios, conference history, fees, and normal social profile URLs.",
  "If rejecting, set allowed to false and give a short polite reason a speaker can read. If allowing, set allowed to true, reason to an empty string, and categories to an empty array.",
].join(" ");

function looksLikeImage(bytes: Buffer, kind: string) {
  if (kind === "jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (kind === "png") return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (kind === "webp") {
    return bytes.length > 12
      && bytes.subarray(0, 4).toString("ascii") === "RIFF"
      && bytes.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}

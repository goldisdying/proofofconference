export type ClaimTarget = {
  slug: string;
  name: string;
  xHandle: string;
  linkedinSlug: string;
  linkedinUrl: string;
};

export type ClaimDecision = {
  outcome: "verified" | "manual_review" | "mismatch";
  verificationStatus: "verified_handle_match" | "manual_review_required" | "";
  authHandle: string;
  matchedProfileHandle: string;
  speakerName: string;
};

const X_HANDLE_RE = /^[a-z0-9_]{1,15}$/;
const LINKEDIN_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,100}$/;

export function normalizeXHandle(value: unknown) {
  let raw = String(value ?? "").trim();
  if (!raw) return "";
  raw = raw.replace(/^https?:\/\/(www\.)?(x\.com|twitter\.com)\//i, "");
  raw = raw.replace(/^(www\.)?(x\.com|twitter\.com)\//i, "");
  raw = raw.replace(/^@+/, "");
  raw = (raw.split(/[/?#\s]/)[0] || "").toLowerCase();
  return X_HANDLE_RE.test(raw) ? raw : "";
}

export function normalizePersonName(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’‘`´.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function namesClearlyConflict(speakerName: string, oauthName: string) {
  const left = normalizePersonName(speakerName);
  const right = normalizePersonName(oauthName);
  if (!left || !right || left === right) return false;
  const leftParts = left.split(" ");
  const rightParts = right.split(" ");
  if (leftParts[0] === rightParts[0] && leftParts[leftParts.length - 1] === rightParts[rightParts.length - 1]) {
    return false;
  }
  return true;
}

export function linkedinSlugFromUrl(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : /linkedin\.com/i.test(raw)
      ? `https://${raw.replace(/^\/\//, "")}`
      : "";
  if (!withProtocol) return "";
  try {
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    if (!host.endsWith("linkedin.com")) return "";
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() !== "in" || !parts[1]) return "";
    return normalizeLinkedInSlug(decodeURIComponent(parts[1]));
  } catch {
    return "";
  }
}

export function normalizeLinkedInSlug(value: string) {
  const slug = value.trim().toLowerCase().replace(/\/+$/, "");
  return LINKEDIN_SLUG_RE.test(slug) ? slug : "";
}

export function linkedinSlugFromUserinfo(user: unknown) {
  const blobs: string[] = [];
  const walk = (value: unknown, depth: number) => {
    if (depth > 4 || blobs.length > 30) return;
    if (typeof value === "string") blobs.push(value);
    else if (Array.isArray(value)) value.forEach((item) => walk(item, depth + 1));
    else if (value && typeof value === "object") {
      for (const entry of Object.values(value as Record<string, unknown>)) walk(entry, depth + 1);
    }
  };
  walk(user, 0);
  for (const blob of blobs) {
    const slug = linkedinSlugFromUrl(blob);
    if (slug) return slug;
  }
  return "";
}

function emptyDecision(speakerName: string, authHandle = "", matchedProfileHandle = ""): ClaimDecision {
  return {
    outcome: "mismatch",
    verificationStatus: "",
    authHandle,
    matchedProfileHandle,
    speakerName,
  };
}

export function evaluateXClaim(target: ClaimTarget | null, username: string): ClaimDecision {
  const handle = normalizeXHandle(username);
  const speakerName = target?.name || "this speaker";
  if (!target || !handle) return emptyDecision(speakerName, handle, target?.xHandle || "");
  if (target.xHandle) {
    if (target.xHandle === handle) {
      return {
        outcome: "verified",
        verificationStatus: "verified_handle_match",
        authHandle: handle,
        matchedProfileHandle: target.xHandle,
        speakerName: target.name,
      };
    }
    return emptyDecision(target.name, handle, target.xHandle);
  }
  return {
    outcome: "manual_review",
    verificationStatus: "manual_review_required",
    authHandle: handle,
    matchedProfileHandle: "",
    speakerName: target.name,
  };
}

export function evaluateLinkedInClaim(
  target: ClaimTarget | null,
  profile: { name?: string; email?: string; username?: string; linkedinSlug?: string },
): ClaimDecision {
  const speakerName = target?.name || "this speaker";
  const oauthSlug = normalizeLinkedInSlug(String(profile.linkedinSlug || "")) || linkedinSlugFromUrl(profile.username || "");
  const label = String(profile.name || profile.email || profile.username || oauthSlug || "").trim();
  if (!target) return emptyDecision(speakerName, label);
  if (target.linkedinSlug && oauthSlug) {
    if (target.linkedinSlug === oauthSlug) {
      return {
        outcome: "verified",
        verificationStatus: "verified_handle_match",
        authHandle: oauthSlug,
        matchedProfileHandle: target.linkedinSlug,
        speakerName: target.name,
      };
    }
    return emptyDecision(target.name, oauthSlug, target.linkedinSlug);
  }
  if (namesClearlyConflict(target.name, String(profile.name || ""))) {
    return emptyDecision(target.name, String(profile.name || label), target.linkedinSlug);
  }
  return {
    outcome: "manual_review",
    verificationStatus: "manual_review_required",
    authHandle: label,
    matchedProfileHandle: target.linkedinSlug,
    speakerName: target.name,
  };
}

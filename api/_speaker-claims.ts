import { createRequire } from "node:module";
import {
  evaluateLinkedInClaim,
  evaluateXClaim,
  linkedinSlugFromUrl,
  normalizeXHandle,
  type ClaimDecision,
  type ClaimTarget,
} from "../src/lib/speaker-claim-match.js";

export { evaluateLinkedInClaim, evaluateXClaim };

const require = createRequire(import.meta.url);
const aliasesJson = require("../src/data/speaker-aliases.json") as {
  aliasMap?: Record<string, string>;
  extendedAliasMap?: Record<string, string>;
};
const canonicalJson = require("../src/data/speaker-canonical.json") as {
  names?: Record<string, string>;
  slugs?: Record<string, string>;
};
const profilesJson = require("../src/data/speaker-profiles.json") as Record<string, SpeakerProfile>;
const conferencesJson = require("../src/data/conferences.json") as ConferenceRow[];
const historicalJson = require("../src/data/historical-conferences.json") as ConferenceRow[];

type SpeakerProfile = {
  slug?: string;
  name?: string;
  xHandle?: string;
  xUrl?: string;
  x?: string;
  twitter?: string;
  linkedin?: string;
  website?: string;
};

type ConferenceRow = {
  slug: string;
  active?: boolean;
  status?: string;
  speakers?: string[];
};

const aliasExact = {
  ...(aliasesJson.aliasMap || {}),
  ...(aliasesJson.extendedAliasMap || {}),
};
const aliasFold = new Map(Object.entries(aliasExact).map(([key, value]) => [key.trim().toLowerCase(), value]));
const canonicalNames = canonicalJson.names || {};
const canonicalSlugs = canonicalJson.slugs || {};

function collapse(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

function speakerSlugify(name: string) {
  const value = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`´]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return value || "speaker";
}

function canonicalSpeakerName(name: string) {
  const raw = collapse(name || "");
  if (!raw) return "";
  if (canonicalNames[raw]) return canonicalNames[raw];
  const aliased = aliasExact[raw] || aliasFold.get(raw.toLowerCase()) || raw;
  if (canonicalNames[aliased]) return canonicalNames[aliased];
  const stripped = raw.replace(/^@+/, "");
  if (stripped !== raw) {
    const nested = canonicalSpeakerName(stripped);
    if (nested) return nested;
  }
  return aliased;
}

function speakerSlug(name: string) {
  const canonical = canonicalSpeakerName(name);
  return canonicalSlugs[canonical] || speakerSlugify(canonical);
}

function listedSpeakers(speakers: string[] = []) {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const name of speakers) {
    const value = canonicalSpeakerName(name);
    if (!value || /^coming soon\.?\.?\.?$/i.test(value)) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(value);
  }
  return names;
}

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function withProtocol(value: string) {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(value)) return `https://${value}`;
  return "";
}

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function normalizeXUrl(profile: SpeakerProfile | null) {
  if (!profile) return "";
  const direct = withProtocol(clean(profile.xUrl) || clean(profile.x) || clean(profile.twitter));
  if (direct) {
    const host = hostname(direct);
    if (host === "x.com" || host === "twitter.com") {
      return direct
        .replace("://twitter.com", "://x.com")
        .replace("://www.twitter.com", "://x.com")
        .replace("://www.x.com", "://x.com");
    }
  }
  const handle = clean(profile.xHandle || profile.x || profile.twitter).replace(/^@+/, "");
  if (handle && !handle.includes("/") && !handle.includes(".")) return `https://x.com/${handle}`;
  return "";
}

function normalizeLinkedInUrl(value: unknown) {
  const raw = clean(value);
  if (!raw) return "";
  const url = withProtocol(raw);
  if (url && hostname(url).endsWith("linkedin.com")) {
    try {
      const parts = new URL(url).pathname.split("/").filter(Boolean);
      if (parts[0] === "in" && parts[1]) return `https://www.linkedin.com/in/${parts[1]}`;
    } catch {
      return "";
    }
    return "";
  }
  const handle = raw.replace(/^@+/, "").replace(/^in\//i, "");
  if (/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(handle)) return `https://www.linkedin.com/in/${handle}`;
  return "";
}

const currentSlugs = new Set(conferencesJson.map((conf) => conf.slug));
const conferences = [
  ...conferencesJson,
  ...historicalJson.filter((conf) => !currentSlugs.has(conf.slug)),
];

const speakersBySlug = new Map<string, { slug: string; name: string }>();
for (const conf of conferences) {
  if (!conf.active || conf.status === "canceled") continue;
  for (const raw of listedSpeakers(conf.speakers || [])) {
    const name = canonicalSpeakerName(raw);
    if (!name) continue;
    const slug = speakerSlug(name);
    if (!speakersBySlug.has(slug)) speakersBySlug.set(slug, { slug, name });
  }
}

function profileFor(speaker: { slug: string; name: string }) {
  return profilesJson[speaker.slug] || profilesJson[speaker.name] || null;
}

export function isKnownSpeakerSlug(slug: string) {
  return speakersBySlug.has(slug);
}

export function claimTarget(slug: string): ClaimTarget | null {
  const speaker = speakersBySlug.get(slug);
  if (!speaker) return null;
  const profile = profileFor(speaker);
  const xHandle = normalizeXHandle(profile?.xHandle || normalizeXUrl(profile));
  const linkedinUrl = normalizeLinkedInUrl(profile?.linkedin) || (
    profile?.website && /linkedin\.com/i.test(profile.website) ? normalizeLinkedInUrl(profile.website) : ""
  );
  return {
    slug: speaker.slug,
    name: profile?.name || speaker.name,
    xHandle,
    linkedinSlug: linkedinSlugFromUrl(linkedinUrl),
    linkedinUrl,
  };
}

export function decisionForSession(session: {
  slug: string;
  provider: string;
  username: string;
  oauthSlug?: string;
}): ClaimDecision {
  const target = claimTarget(session.slug);
  if (session.provider === "email") {
    return {
      outcome: "verified",
      verificationStatus: "verified_handle_match",
      authHandle: session.username,
      matchedProfileHandle: target?.xHandle || "",
      speakerName: target?.name || session.slug,
    };
  }
  if (session.provider === "linkedin") {
    const username = session.username;
    return evaluateLinkedInClaim(target, {
      name: username.includes("@") ? "" : username,
      email: username.includes("@") ? username : "",
      username,
      linkedinSlug: session.oauthSlug || "",
    });
  }
  return evaluateXClaim(target, session.username);
}

export function mismatchMessage(decision: ClaimDecision, provider: string) {
  if (provider === "linkedin") {
    const who = decision.authHandle || "that account";
    return `Signed in as ${who}, which doesn't match the LinkedIn profile listed for ${decision.speakerName}. Please sign in with the matching LinkedIn account or use X.`;
  }
  const handle = decision.authHandle || "that account";
  return `Signed in as @${handle.replace(/^@/, "")}, which doesn't match the X profile listed for ${decision.speakerName}. Please sign in with the matching X account or use LinkedIn.`;
}

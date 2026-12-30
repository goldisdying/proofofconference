import type { SpeakerProfile } from "./speakers";

export type SpeakerSocialKind = "x" | "linkedin" | "instagram" | "tiktok" | "youtube" | "nostr" | "podcast" | "website";

export type SpeakerSocialLink = {
  kind: SpeakerSocialKind;
  href: string;
  label: string;
};

const LABELS: Record<SpeakerSocialKind, string> = {
  x: "X",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  nostr: "Nostr",
  podcast: "Podcast",
  website: "Website",
};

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

function pathParts(url: string) {
  try {
    return new URL(url).pathname.split("/").filter(Boolean);
  } catch {
    return [];
  }
}

function isHttpUrl(url: string) {
  return /^https?:\/\//i.test(url);
}

export function normalizeXUrl(profile: SpeakerProfile | null | undefined) {
  if (!profile) return "";
  const direct = withProtocol(clean(profile.xUrl) || clean(profile.x) || clean(profile.twitter));
  if (direct && isHttpUrl(direct)) {
    const host = hostname(direct);
    if (host === "x.com" || host === "twitter.com") return direct.replace("://twitter.com", "://x.com").replace("://www.twitter.com", "://x.com").replace("://www.x.com", "://x.com");
  }
  const handle = clean(profile.xHandle || profile.x || profile.twitter).replace(/^@+/, "");
  if (handle && !handle.includes("/") && !handle.includes(".")) return `https://x.com/${handle}`;
  return "";
}

export function normalizeLinkedInUrl(value: unknown) {
  const raw = clean(value);
  if (!raw) return "";
  const url = withProtocol(raw);
  if (url && hostname(url).endsWith("linkedin.com")) {
    const parts = pathParts(url);
    if (parts[0] === "in" && parts[1]) return `https://www.linkedin.com/in/${parts[1]}`;
    return "";
  }
  const handle = raw.replace(/^@+/, "").replace(/^in\//i, "");
  if (/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(handle)) return `https://www.linkedin.com/in/${handle}`;
  return "";
}

export function normalizeInstagramUrl(value: unknown) {
  const raw = clean(value);
  if (!raw) return "";
  const url = withProtocol(raw);
  if (url && hostname(url).endsWith("instagram.com")) {
    const handle = pathParts(url)[0];
    if (handle && !["p", "reel", "reels", "stories", "tv"].includes(handle.toLowerCase())) {
      return `https://www.instagram.com/${handle}`;
    }
    return "";
  }
  const handle = raw.replace(/^@+/, "");
  if (/^[A-Za-z0-9._]+$/.test(handle)) return `https://www.instagram.com/${handle}`;
  return "";
}

export function normalizeTikTokUrl(value: unknown) {
  const raw = clean(value);
  if (!raw) return "";
  const url = withProtocol(raw);
  if (url && hostname(url).endsWith("tiktok.com")) {
    const handle = pathParts(url)[0]?.replace(/^@/, "");
    if (handle) return `https://www.tiktok.com/@${handle}`;
    return "";
  }
  const handle = raw.replace(/^@+/, "");
  if (/^[A-Za-z0-9._]+$/.test(handle)) return `https://www.tiktok.com/@${handle}`;
  return "";
}

export function normalizeYouTubeUrl(value: unknown) {
  const raw = clean(value);
  if (!raw) return "";
  const url = withProtocol(raw);
  if (url && (hostname(url) === "youtube.com" || hostname(url) === "youtu.be" || hostname(url) === "m.youtube.com")) {
    const host = hostname(url);
    if (host === "youtu.be") return "";
    const parts = pathParts(url);
    if (!parts.length) return "";
    if (["watch", "shorts", "embed", "live", "playlist", "results", "feed"].includes(parts[0].toLowerCase())) return "";
    return url.replace("://m.youtube.com", "://www.youtube.com").replace("://youtube.com", "://www.youtube.com");
  }
  const handle = raw.replace(/^@+/, "");
  if (/^[A-Za-z0-9._-]+$/.test(handle)) return `https://www.youtube.com/@${handle}`;
  return "";
}

export function normalizeNostrUrl(value: unknown) {
  const raw = clean(value);
  if (!raw) return "";
  const npub = raw.replace(/^nostr:/i, "");
  if (/^npub1[023456789acdefghjklmnpqrstuvwxyz]{20,}$/i.test(npub)) return `https://njump.me/${npub}`;
  const url = withProtocol(raw);
  if (!url || !isHttpUrl(url)) return "";
  const host = hostname(url);
  if (host === "njump.me" || host === "primal.net" || host === "snort.social" || host.startsWith("nostr.")) return url;
  return "";
}

export function normalizePodcastUrl(value: unknown) {
  const url = withProtocol(clean(value));
  if (!url || !isHttpUrl(url)) return "";
  return hostname(url) ? url : "";
}

export function normalizeWebsiteUrl(value: unknown) {
  const url = withProtocol(clean(value));
  if (!url || !isHttpUrl(url)) return "";
  const host = hostname(url);
  if (!host) return "";
  if (["x.com", "twitter.com", "linkedin.com", "instagram.com", "tiktok.com", "youtube.com", "m.youtube.com", "youtu.be"].includes(host)) return "";
  if (host === "njump.me" || host === "primal.net" || host === "snort.social" || host.startsWith("nostr.")) return "";
  return url;
}

function socialKindFromUrl(url: string): SpeakerSocialKind | "" {
  const host = hostname(url);
  if (host === "x.com" || host === "twitter.com") return "x";
  if (host.endsWith("linkedin.com")) return "linkedin";
  if (host.endsWith("instagram.com")) return "instagram";
  if (host.endsWith("tiktok.com")) return "tiktok";
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") return "youtube";
  if (host === "njump.me" || host === "primal.net" || host === "snort.social" || host.startsWith("nostr.")) return "nostr";
  return "";
}

export function speakerSocialLinks(profile: SpeakerProfile | null | undefined): SpeakerSocialLink[] {
  if (!profile) return [];
  const websiteRaw = withProtocol(clean(profile.website));
  const websiteKind = websiteRaw ? socialKindFromUrl(websiteRaw) : "";
  const links: SpeakerSocialLink[] = [];
  const seen = new Set<string>();

  const add = (kind: SpeakerSocialKind, href: string) => {
    if (!href || seen.has(href)) return;
    seen.add(href);
    links.push({ kind, href, label: LABELS[kind] });
  };

  add("x", normalizeXUrl(profile) || (websiteKind === "x" ? normalizeXUrl({ ...profile, xUrl: websiteRaw }) : ""));
  add("linkedin", normalizeLinkedInUrl(profile.linkedin) || (websiteKind === "linkedin" ? normalizeLinkedInUrl(websiteRaw) : ""));
  add("instagram", normalizeInstagramUrl(profile.instagram) || (websiteKind === "instagram" ? normalizeInstagramUrl(websiteRaw) : ""));
  add("tiktok", normalizeTikTokUrl(profile.tiktok) || (websiteKind === "tiktok" ? normalizeTikTokUrl(websiteRaw) : ""));
  add("youtube", normalizeYouTubeUrl(profile.youtube) || (websiteKind === "youtube" ? normalizeYouTubeUrl(websiteRaw) : ""));
  add("nostr", normalizeNostrUrl(profile.nostr) || (websiteKind === "nostr" ? normalizeNostrUrl(websiteRaw) : ""));
  add("podcast", normalizePodcastUrl(profile.podcast));
  add("website", normalizeWebsiteUrl(profile.website));
  return links;
}

export function speakerSameAs(profile: SpeakerProfile | null | undefined) {
  return speakerSocialLinks(profile).map((link) => link.href);
}

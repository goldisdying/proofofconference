import aliasesJson from "../data/speaker-aliases.json";
import canonicalJson from "../data/speaker-canonical.json";

const aliasExact = {
  ...(aliasesJson.aliasMap as Record<string, string>),
  ...(aliasesJson.extendedAliasMap as Record<string, string>),
};
const aliasFold = new Map(Object.entries(aliasExact).map(([key, value]) => [key.trim().toLowerCase(), value]));
const canonicalNames = canonicalJson.names as Record<string, string>;
const canonicalSlugs = canonicalJson.slugs as Record<string, string>;

function collapse(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export function speakerSlugify(name: string) {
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

export function identitySlug(name: string) {
  return speakerSlugify(
    name
      .replace(/["“”][^"“”]+["“”]/g, " ")
      .replace(/\([^)]*\)/g, " ")
      .replace(/^(dr|mr|mrs|ms|prof|sen|sir|rep)\.?\s+/i, "")
      .replace(/,?\s+(ph\.?d\.?|m\.?d\.?|cpa)$/i, ""),
  );
}

export function canonicalSpeakerName(name: string) {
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

export function speakerSlug(name: string) {
  const canonical = canonicalSpeakerName(name);
  return canonicalSlugs[canonical] || speakerSlugify(canonical);
}

export function speakerPath(name: string) {
  return `/speakers/${speakerSlug(name)}.html`;
}

export function speakerSortKey(name: string) {
  return canonicalSpeakerName(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`´]/g, "")
    .toLowerCase();
}

export function speakerInitials(name: string) {
  const parts = canonicalSpeakerName(name)
    .replace(/['’‘`´]/g, "")
    .split(/\s+/)
    .map((part) => part.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

import headshotsJson from "../data/speaker-headshots.json";
import profilesJson from "../data/speaker-profiles.json";
import {
  canonicalSpeakerName,
  identitySlug,
  speakerInitials,
  speakerPath,
  speakerSlug,
  speakerSlugify,
  speakerSortKey,
} from "./speaker-identity";
import {
  conferenceBySlug,
  conferences,
  isCanceled,
  isUpcoming,
  listedSpeakers,
  type Conference,
} from "./conferences";

export type SpeakerRecord = {
  name: string;
  slug: string;
  path: string;
  conferences: string[];
  count: number;
};

export type SpeakerProfile = {
  slug: string;
  name: string;
  role?: string;
  company?: string;
  location?: string;
  bio?: string;
  website?: string;
  x?: string;
  twitter?: string;
  xHandle?: string;
  xUrl?: string;
  linkedin?: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  nostr?: string;
  podcast?: string;
  sourceUrl?: string;
  /** Audit notes for researched social links. Not rendered on the site. */
  socialSource?: string | Record<string, string>;
};

type Headshot = {
  name: string;
  image: string;
  source?: string;
  conference?: string;
  conferenceDate?: string;
};

const photos = headshotsJson as Record<string, Headshot>;
const profiles = profilesJson as Record<string, SpeakerProfile>;

const photosByKey = new Map<string, string>();
for (const [slug, entry] of Object.entries(photos)) {
  photosByKey.set(slug, entry.image);
  photosByKey.set(speakerSlugify(entry.name), entry.image);
  photosByKey.set(identitySlug(entry.name), entry.image);
  photosByKey.set(canonicalSpeakerName(entry.name).toLowerCase(), entry.image);
}

export function photoFor(name: string) {
  const canonical = canonicalSpeakerName(name);
  return (
    photos[speakerSlug(canonical)]?.image
    || photosByKey.get(speakerSlugify(canonical))
    || photosByKey.get(identitySlug(canonical))
    || photosByKey.get(canonical.toLowerCase())
    || ""
  );
}

export function profileFor(nameOrSlug: string): SpeakerProfile | null {
  const canonical = canonicalSpeakerName(nameOrSlug);
  const slug = speakerSlug(canonical || nameOrSlug);
  return profiles[slug] || profiles[canonical] || profiles[nameOrSlug] || null;
}

export function speakerJobTitle(profile: SpeakerProfile | null | undefined) {
  const role = (profile?.role || "").trim();
  if (!role) return "";
  const company = (profile?.company || "").trim();
  const primary = role.split(" · ")[0].trim();
  if (company) {
    const suffix = new RegExp(`[,\\s]+${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    const stripped = primary.replace(suffix, "").trim();
    if (stripped && stripped.toLowerCase() !== primary.toLowerCase()) return stripped;
  }
  const comma = primary.indexOf(",");
  if (comma > 0) return primary.slice(0, comma).trim();
  return primary;
}

function creditedConferences() {
  return conferences.filter((conf) => conf.active && !isCanceled(conf));
}

function buildSpeakerIndex(): SpeakerRecord[] {
  const byKey = new Map<string, SpeakerRecord>();
  const dated = [...creditedConferences()].sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
  for (const conf of dated) {
    for (const raw of listedSpeakers(conf.speakers)) {
      const name = canonicalSpeakerName(raw);
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = byKey.get(key);
      if (!existing) {
        const slug = speakerSlug(name);
        byKey.set(key, {
          name,
          slug,
          path: speakerPath(name),
          conferences: [conf.slug],
          count: 1,
        });
        continue;
      }
      if (!existing.conferences.includes(conf.slug)) existing.conferences.push(conf.slug);
    }
  }
  for (const speaker of byKey.values()) speaker.count = speaker.conferences.length;
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const speakers = buildSpeakerIndex();
const speakersBySlug = new Map(speakers.map((speaker) => [speaker.slug, speaker]));
const speakersByName = new Map(speakers.map((speaker) => [speaker.name.toLowerCase(), speaker]));

export function speakerBySlug(slug: string) {
  return speakersBySlug.get(slug) || null;
}

export function speakerByName(name: string) {
  return speakersByName.get(canonicalSpeakerName(name).toLowerCase()) || null;
}

export function speakerHref(name: string) {
  return speakerByName(name)?.path || "";
}

export function speakerConferences(speaker: SpeakerRecord) {
  return speaker.conferences
    .map((slug) => conferenceBySlug(slug))
    .filter((conf): conf is Conference => conf !== undefined && !isCanceled(conf));
}

export function speakerYearSpan(confs: Conference[]) {
  const years = confs
    .map((conf) => (conf.startDate || conf.endDate || "").slice(0, 4))
    .filter((year) => /^\d{4}$/.test(year))
    .sort();
  if (!years.length) return "";
  return years[0] === years[years.length - 1] ? years[0] : `${years[0]}–${years[years.length - 1]}`;
}

export function splitSpeakerConferences(confs: Conference[]) {
  const upcoming = confs
    .filter((conf) => isUpcoming(conf))
    .sort((a, b) => (a.startDate || "9999-99-99").localeCompare(b.startDate || "9999-99-99"));
  const past = confs
    .filter((conf) => !isUpcoming(conf))
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
  return { upcoming, past };
}

export { canonicalSpeakerName, speakerInitials, speakerPath, speakerSlug, speakerSortKey };

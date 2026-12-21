import conferencesJson from "../data/conferences.json";
import historicalJson from "../data/historical-conferences.json";
import adsJson from "../data/ads.json";
import featuredJson from "../data/featured-speakers.json";
import speakersJson from "../data/speakers.json";
import blogIndexJson from "../data/blog-index.json";

export type Discount = {
  label: string;
  code: string | null;
  percent: number | null;
} | null;

export type Conference = {
  id: string;
  slug: string;
  path: string;
  name: string;
  dateLabel: string;
  startDate: string | null;
  endDate: string | null;
  datePrecision: string;
  city: string;
  state: string;
  country: string;
  venue: string;
  discount: Discount;
  ticketUrl: string;
  speakers: string[];
  attendance: number | null;
  attendanceLabel: string;
  format: string;
  image: string | null;
  imageJpg: string | null;
  recentlyAdded: string;
  active: boolean;
  pinned: boolean;
  blogSlug: string | null;
  summary: string;
  faqs: { question: string; answer: string }[];
  seoTitle?: string;
  description?: string;
  aboutHtml?: string;
  hideFromDirectory?: boolean;
  notableMoments?: string[];
  sources?: string[];
  status?: "canceled" | string;
  cancellationNote?: string;
  preview?: {
    heading: string;
    body: string;
    links: { href: string; label: string }[];
  };
};

type SpeakerRecord = { name: string; conferences: string[]; count: number };

function speakerKey(name: string) {
  return name.trim().toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ");
}

function creditedConferenceSlugs(slugs: string[], canceledSlugs: Set<string>) {
  return slugs.filter((slug) => slug && !canceledSlugs.has(slug));
}

function mergeSpeakerIndex(base: SpeakerRecord[], extra: Conference[], canceledSlugs: Set<string>) {
  const byKey = new Map<string, SpeakerRecord>();
  for (const speaker of base) {
    const key = speakerKey(speaker.name);
    const conferences = creditedConferenceSlugs(speaker.conferences, canceledSlugs);
    if (!conferences.length) continue;
    if (!byKey.has(key)) {
      byKey.set(key, { name: speaker.name, conferences, count: conferences.length });
    }
  }
  const dated = [...extra].sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
  for (const conf of dated) {
    if (canceledSlugs.has(conf.slug) || isCanceled(conf)) continue;
    for (const name of listedSpeakers(conf.speakers)) {
      const key = speakerKey(name);
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { name: name.trim(), conferences: [conf.slug], count: 1 });
        continue;
      }
      if (!existing.conferences.includes(conf.slug)) existing.conferences.push(conf.slug);
    }
  }
  for (const speaker of byKey.values()) speaker.count = speaker.conferences.length;
  return [...byKey.values()]
    .filter((speaker) => speaker.conferences.length > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export type Ad = {
  name: string;
  image: string;
  url: string;
  position: number;
};

const currentConferences = conferencesJson as Conference[];
const archiveConferences = historicalJson as Conference[];
const currentSlugs = new Set(currentConferences.map((conf) => conf.slug));

export const historicalConferences = archiveConferences.filter((conf) => !currentSlugs.has(conf.slug));
const historicalSlugs = new Set(historicalConferences.map((conf) => conf.slug));

export const conferences = [...currentConferences, ...historicalConferences];
const canceledSlugs = new Set(conferences.filter((conf) => isCanceled(conf)).map((conf) => conf.slug));
export const ads = adsJson as Ad[];
export const featuredSpeakers = featuredJson as { name: string; featured: boolean }[];
export const speakers = mergeSpeakerIndex(speakersJson as SpeakerRecord[], historicalConferences, canceledSlugs);
export const blogIndex = blogIndexJson as {
  slug: string;
  path: string;
  title: string;
  description: string;
  excerpt: string;
  datePublished: string;
  image: string;
  lang: string;
}[];

export const TODAY = "2026-12-21";

export function activeConferences() {
  return conferences.filter((conf) => conf.active);
}

export function listedConferences() {
  return activeConferences().filter((conf) => !conf.hideFromDirectory);
}

export function isHistorical(conf: Conference) {
  return historicalSlugs.has(conf.slug);
}

export function isCanceled(conf: Conference) {
  return conf.status === "canceled";
}

export function cancellationNote(conf: Conference) {
  return (conf.cancellationNote || "").trim();
}

export function speakersSectionLabel(conf: Conference) {
  return isCanceled(conf) ? "Announced Speakers (Event Canceled)" : "Speakers and notable attendees";
}

function formatLongDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function canceledEventBanner(conf: Conference) {
  const scheduled = conf.startDate ? formatLongDate(conf.startDate) : conf.dateLabel;
  const note = cancellationNote(conf);
  const reason = note
    ? note.replace(/^Canceled prior to the event due to /i, "").replace(/\.$/, "")
    : "";
  if (reason && /^insufficient ticket demand$/i.test(reason)) {
    return `Event Canceled — The ${conf.name} (scheduled for ${scheduled}) was canceled prior to the event due to insufficient ticket demand.`;
  }
  if (note) {
    return `Event Canceled — The ${conf.name} (scheduled for ${scheduled}) was canceled. ${note}`;
  }
  return `Event Canceled — The ${conf.name} (scheduled for ${scheduled}) was canceled prior to the event.`;
}

export function isUpcoming(conf: Conference, today = TODAY) {
  if (isHistorical(conf)) return false;
  if (!conf.endDate && !conf.startDate) return true;
  return (conf.endDate || conf.startDate || "") >= today;
}

export function listedSpeakers(speakers: string[] = []) {
  return speakers.filter((name) => {
    const value = name.trim();
    return value && !/^coming soon\.?\.?\.?$/i.test(value);
  });
}

export function locationLabel(conf: Conference) {
  return [conf.city, conf.state, conf.country].filter(Boolean).join(", ");
}

/** Sort dated events by start, and keep year-wide or unscheduled dates after the dated events in that year. */
export function sortKey(conf: Conference) {
  if (!conf.startDate) return "9999-99-99";
  if (conf.datePrecision === "year" || conf.datePrecision === "tba") {
    return `${conf.startDate.slice(0, 4)}-99-99`;
  }
  return conf.startDate;
}

export function regionOf(conf: Conference) {
  const europe = new Set([
    "United Kingdom", "Netherlands", "Switzerland", "Spain", "Czech Republic",
    "Austria", "Italy", "Norway", "Finland", "France", "Ireland", "Poland",
    "Germany", "Latvia", "Portugal",
  ]);
  if (conf.format === "Online" || conf.city === "Online") return "other";
  if (conf.country === "United States") return "usa";
  if (europe.has(conf.country)) return "europe";
  if (["Canada", "Mexico"].includes(conf.country)) return "north-america";
  if (["Brazil", "Colombia", "El Salvador", "Honduras", "Paraguay", "Argentina"].includes(conf.country)) return "latam";
  if (["Australia", "New Zealand"].includes(conf.country)) return "oceania";
  if (["Japan", "Taiwan", "Hong Kong", "Indonesia", "India"].includes(conf.country) || conf.country === "") return "asia";
  if (["United Arab Emirates", "Israel"].includes(conf.country)) return "middle-east";
  if (["South Africa", "Kenya", "Ghana"].includes(conf.country)) return "africa";
  return "other";
}

export function attendanceBucket(conf: Conference) {
  const n = conf.attendance;
  if (!n) return "";
  if (n < 500) return "0-500";
  if (n <= 1000) return "500-1000";
  if (n <= 5000) return "1000-5000";
  if (n <= 10000) return "5000-10000";
  return "10000+";
}

export function conferenceBySlug(slug: string) {
  return conferences.find((conf) => conf.slug === slug);
}

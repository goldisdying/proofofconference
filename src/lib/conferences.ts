import conferencesJson from "../data/conferences.json";
import historicalJson from "../data/historical-conferences.json";
import adsJson from "../data/ads.json";
import featuredJson from "../data/featured-speakers.json";
import blogIndexJson from "../data/blog-index.json";
import { canonicalSpeakerName } from "./speaker-identity";

export type Discount = {
  label: string;
  code: string | null;
  percent: number | null;
  verifiedAt?: string;
  expiresAt?: string;
  verifiedMethod?: "verified_checkout" | "verified_source";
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
  addedAt?: string;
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
export const ads = adsJson as Ad[];
export const featuredSpeakers = featuredJson as { name: string; featured: boolean }[];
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
  if (isCanceled(conf) || isHistorical(conf)) return false;
  if (!conf.endDate && !conf.startDate) return true;
  return (conf.endDate || conf.startDate || "") >= today;
}

export function listedSpeakers(speakers: string[] = []) {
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
    "Germany", "Latvia", "Portugal", "Sweden", "Belgium", "Serbia", "Slovenia", "Bulgaria",
  ]);
  if (conf.format === "Online" || conf.city === "Online") return "other";
  if (conf.country === "United States") return "usa";
  if (europe.has(conf.country)) return "europe";
  if (["Canada", "Mexico"].includes(conf.country)) return "north-america";
  if (["Brazil", "Colombia", "El Salvador", "Honduras", "Paraguay", "Argentina", "Costa Rica", "Suriname"].includes(conf.country)) return "latam";
  if (["Australia", "New Zealand"].includes(conf.country)) return "oceania";
  if (["Japan", "Taiwan", "Hong Kong", "Indonesia", "India", "Singapore", "South Korea", "Thailand"].includes(conf.country) || conf.country === "") return "asia";
  if (["United Arab Emirates", "Israel", "Turkey"].includes(conf.country)) return "middle-east";
  if (["South Africa", "Kenya", "Ghana", "Nigeria", "Mauritius"].includes(conf.country)) return "africa";
  return "other";
}

export function conferenceYearCounts(fromYear = 2011, toYear = 2027) {
  const counts = new Map<string, number>();
  for (let year = fromYear; year <= toYear; year += 1) counts.set(String(year), 0);
  for (const conf of listedConferences()) {
    const year = (conf.startDate || "").slice(0, 4);
    if (counts.has(year)) counts.set(year, (counts.get(year) || 0) + 1);
  }
  return [...counts.entries()].map(([year, count]) => ({ year, count }));
}

export function directorySnapshot() {
  const listed = listedConferences();
  const tracked = activeConferences();
  const upcoming = listed.filter((conf) => isUpcoming(conf));
  const past = listed.filter((conf) => !isUpcoming(conf));
  const years = listed
    .map((conf) => (conf.startDate || "").slice(0, 4))
    .filter((year) => /^\d{4}$/.test(year))
    .sort();
  const year2028Listed = listed.filter((conf) => (conf.startDate || "").startsWith("2028"));
  const year2028Tracked = tracked.filter((conf) => (conf.startDate || "").startsWith("2028"));
  return {
    tracked: tracked.length,
    listed: listed.length,
    upcoming: upcoming.length,
    past: past.length,
    canceled: listed.filter((conf) => isCanceled(conf)).length,
    countries: new Set(listed.map((conf) => conf.country).filter(Boolean)).size,
    upcomingVerifiedCodes: upcoming.filter((conf) => Boolean(conf.discount?.code)).length,
    upcomingSpecialOffers: upcoming.filter((conf) => Boolean(conf.discount?.code || conf.discount?.label)).length,
    yearStart: years[0] || "",
    yearEnd: years[years.length - 1] || "",
    year2028Listed: year2028Listed.length,
    year2028ListedEvents: year2028Listed,
    year2028Tracked: year2028Tracked.length,
    year2028Hidden: year2028Tracked.filter((conf) => conf.hideFromDirectory),
  };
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

export function hidesPromoCodes(conf: Conference) {
  const haystack = `${conf.slug} ${conf.name} ${conf.path}`;
  return /btc\s*prague/i.test(haystack) || /bitblock\s*boom/i.test(haystack) || /bitcoin ireland/i.test(haystack);
}

export function conferencePromoCode(conf: Conference) {
  if (hidesPromoCodes(conf)) return "";
  return (conf.discount?.code || "").trim();
}

export function conferenceBySlug(slug: string) {
  return conferences.find((conf) => conf.slug === slug);
}

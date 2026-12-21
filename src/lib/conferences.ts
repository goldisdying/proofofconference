import conferencesJson from "../data/conferences.json";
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

export const conferences = conferencesJson as Conference[];
export const ads = adsJson as Ad[];
export const featuredSpeakers = featuredJson as { name: string; featured: boolean }[];
export const speakers = speakersJson as { name: string; conferences: string[]; count: number }[];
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

export function isUpcoming(conf: Conference, today = TODAY) {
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
    "Germany", "Latvia",
  ]);
  if (conf.format === "Online" || conf.city === "Online") return "other";
  if (conf.country === "United States") return "usa";
  if (europe.has(conf.country)) return "europe";
  if (["Canada", "Mexico"].includes(conf.country)) return "north-america";
  if (["Brazil", "Colombia", "El Salvador", "Honduras", "Paraguay", "Argentina"].includes(conf.country)) return "latam";
  if (["Australia", "New Zealand"].includes(conf.country)) return "oceania";
  if (["Japan", "Taiwan", "Hong Kong", "Indonesia", "India"].includes(conf.country) || conf.country === "") return "asia";
  if (["United Arab Emirates"].includes(conf.country)) return "middle-east";
  if (["South Africa", "Kenya"].includes(conf.country)) return "africa";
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

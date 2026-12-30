import conferencesJson from "../data/conferences.json";
import historicalJson from "../data/historical-conferences.json";
import adsJson from "../data/ads.json";
import featuredJson from "../data/featured-speakers.json";
import blogIndexJson from "../data/blog-index.json";
import discountVerificationJson from "../data/discount-verification.json";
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
  hotelUrl?: string;
  hotelLabel?: string;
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
    upcomingVerifiedCodes: upcoming.filter((conf) => Boolean(conferencePromoCode(conf))).length,
    upcomingSpecialOffers: upcoming.filter((conf) => Boolean(conferencePromoCode(conf) || conf.discount?.label)).length,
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

export type DiscountVerification = {
  code: string | null;
  percent: number | null;
  status: string;
  method?: string | null;
  sourceUrl?: string | null;
  checkedAt?: string | null;
  verifiedAt?: string | null;
  expiresAt?: string | null;
  notes?: string | null;
};

export type PromoOffer = {
  code: string;
  percent: number | null;
  lastVerified: string | null;
  partnerCode: boolean;
  specialOffer: boolean;
  status: string;
  checkedAt: string | null;
};

const SHOWABLE_PROMO_STATUSES = new Set(["verified_checkout", "verified_source", "owner_confirmed"]);
const BANNED_PROMO_CODES = new Set(["DROOMDROOM"]);
const discountVerification = discountVerificationJson as Record<string, DiscountVerification>;

function promoToday() {
  return new Date().toISOString().slice(0, 10);
}

function cleanPromoCode(value: string | null | undefined) {
  return (value || "").trim();
}

function isBannedPromoCode(code: string) {
  return BANNED_PROMO_CODES.has(code.toUpperCase());
}

function verificationDate(record: DiscountVerification | undefined, conf: Conference) {
  return (record?.checkedAt || record?.verifiedAt || conf.discount?.verifiedAt || "").slice(0, 10) || null;
}

export function discountVerificationRecord(slug: string) {
  return discountVerification[slug];
}

export function latestDiscountCheckedAt() {
  return Object.values(discountVerification)
    .map((record) => (record.checkedAt || record.verifiedAt || "").slice(0, 10))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort()
    .at(-1) || "";
}

export function formatPromoDate(isoDate: string | null | undefined) {
  if (!isoDate) return "";
  return formatLongDate(isoDate);
}

export function conferencePromoOffer(conf: Conference): PromoOffer | null {
  if (hidesPromoCodes(conf) || isCanceled(conf)) return null;
  const record = discountVerification[conf.slug];
  if (record) {
    const code = cleanPromoCode(record.code);
    if (!code || isBannedPromoCode(code)) return null;
    const isFomo = code.toUpperCase() === "FOMO";
    const statusOk = SHOWABLE_PROMO_STATUSES.has(record.status);
    const expired = Boolean(record.expiresAt && record.expiresAt < promoToday());
    if ((!statusOk || expired) && !isFomo) return null;
    const flaggedFomo = isFomo && !statusOk;
    const percent = typeof record.percent === "number" && Number.isFinite(record.percent)
      ? record.percent
      : (typeof conf.discount?.percent === "number" ? conf.discount.percent : null);
    return {
      code,
      percent,
      lastVerified: flaggedFomo ? null : verificationDate(record, conf),
      partnerCode: flaggedFomo,
      specialOffer: isFomo,
      status: record.status,
      checkedAt: (record.checkedAt || "").slice(0, 10) || null,
    };
  }
  const code = cleanPromoCode(conf.discount?.code);
  if (!code || isBannedPromoCode(code)) return null;
  const expired = Boolean(conf.discount?.expiresAt && conf.discount.expiresAt < promoToday());
  const isFomo = code.toUpperCase() === "FOMO";
  if (expired && !isFomo) return null;
  return {
    code,
    percent: typeof conf.discount?.percent === "number" ? conf.discount.percent : null,
    lastVerified: isFomo && expired ? null : (conf.discount?.verifiedAt || null),
    partnerCode: Boolean(isFomo && expired),
    specialOffer: isFomo,
    status: conf.discount?.verifiedMethod || "listed",
    checkedAt: conf.discount?.verifiedAt || null,
  };
}

export function conferencePromoCode(conf: Conference) {
  return conferencePromoOffer(conf)?.code || "";
}

export const KIT_NEWSLETTER_FORM_ACTION = "https://app.kit.com/forms/8960292/subscriptions";
export const KIT_POPUP_FORM_ACTION = "https://app.kit.com/forms/9003632/subscriptions";
const PUBLIC_PROMO_CODES = new Set(["FOMO", "SOVEREIGN"]);

export function isPublicPromoCode(code: string | null | undefined) {
  return PUBLIC_PROMO_CODES.has(String(code || "").trim().toUpperCase());
}

export function promoOfferIsGated(offer: PromoOffer | null | undefined) {
  return Boolean(offer?.code && !isPublicPromoCode(offer.code));
}

export function unlockPromoLabel(percent: number | null | undefined) {
  return typeof percent === "number" && Number.isFinite(percent) ? `Unlock ${percent}% off` : "Unlock promo code";
}

export function gatedPromoMap() {
  const map: Record<string, { code: string; percent: number | null; name: string }> = {};
  for (const conf of conferences) {
    const offer = conferencePromoOffer(conf);
    if (!offer || !promoOfferIsGated(offer)) continue;
    map[conf.slug] = { code: offer.code, percent: offer.percent, name: conf.name };
  }
  return map;
}

export function gatedPromoCodeList() {
  return [...new Set(Object.values(gatedPromoMap()).map((item) => item.code))];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function redactGatedPromoCodes(text: string) {
  let output = String(text || "");
  for (const code of gatedPromoCodeList()) {
    output = output.replace(new RegExp(`\\b${escapeRegExp(code)}\\b`, "gi"), "newsletter promo code");
  }
  return output;
}

export function publicPromoCode(conf: Conference) {
  const offer = conferencePromoOffer(conf);
  if (!offer || promoOfferIsGated(offer)) return "";
  return offer.code;
}

export function publicDiscountFeedValue(conf: Conference) {
  const offer = conferencePromoOffer(conf);
  if (!offer) return null;
  if (!promoOfferIsGated(offer)) return offer.code;
  return offer.percent != null ? `${offer.percent}% promo code` : "promo code";
}

export function publicDiscountLabel(conf: Conference) {
  const offer = conferencePromoOffer(conf);
  if (offer) {
    if (promoOfferIsGated(offer)) {
      return offer.percent != null
        ? `${offer.percent}% off with a ${conf.name} promo code`
        : `${conf.name} promo code`;
    }
    return offer.percent != null ? `Use code ${offer.code} for ${offer.percent}% off` : `Use code ${offer.code}`;
  }
  if (conf.discount?.label && !conf.discount?.code) return redactGatedPromoCodes(conf.discount.label);
  return "";
}

export function upcomingPromoOffers() {
  return listedConferences()
    .concat(activeConferences().filter((conf) => conf.hideFromDirectory))
    .filter((conf, index, list) => list.findIndex((item) => item.slug === conf.slug) === index)
    .filter((conf) => isUpcoming(conf) && Boolean(conferencePromoOffer(conf)))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

export type PromoFaq = {
  question: string;
  answer: string;
  unlockedAnswer?: string;
  gatedSlug?: string;
};

export function conferencePromoFaqs(conf: Conference, faqs: { question: string; answer: string }[]): PromoFaq[] {
  const cleaned = faqs.filter((faq) => !/droomdroom/i.test(`${faq.question} ${faq.answer}`));
  const offer = conferencePromoOffer(conf);
  if (!offer) return cleaned;
  const question = `Is there a ${conf.name} promo code?`;
  const percentText = offer.percent != null ? ` for ${offer.percent}% off` : "";
  const freshness = offer.partnerCode
    ? " Partner code."
    : offer.lastVerified
      ? ` Last verified ${formatPromoDate(offer.lastVerified)}.`
      : "";
  const gated = promoOfferIsGated(offer);
  const unlockedAnswer = `Yes. The ${conf.name} promo code is ${offer.code}. Use this discount code at checkout${percentText}.${freshness}`;
  const answer = gated
    ? `Yes. ${conf.name} has a promo code${percentText}. Subscribe, confirm your email, and unlock the discount code.${freshness}`
    : unlockedAnswer;
  const rest = cleaned
    .filter((faq) => faq.question !== question)
    .map((faq) => ({
      question: faq.question,
      answer: gated ? redactGatedPromoCodes(faq.answer) : faq.answer,
      unlockedAnswer: gated ? faq.answer : undefined,
      gatedSlug: gated ? conf.slug : undefined,
    }));
  return [{
    question,
    answer,
    unlockedAnswer: gated ? unlockedAnswer : undefined,
    gatedSlug: gated ? conf.slug : undefined,
  }, ...rest];
}

export function conferenceBySlug(slug: string) {
  return conferences.find((conf) => conf.slug === slug);
}

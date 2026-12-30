import { cancellationNote, conferencePromoCode, conferencePromoOffer, hidesPromoCodes, isCanceled, isUpcoming, listedSpeakers, locationLabel, promoOfferIsGated, publicDiscountLabel, type Conference } from "./conferences";

export const SITE = "https://www.proofofconference.com";
export const ORG_NAME = "Proof of Conference";

export function absoluteUrl(pathOrUrl: string | null | undefined) {
  if (!pathOrUrl) return `${SITE}/og-proof-of-conference-v5.jpg`;
  if (pathOrUrl.startsWith("http")) return pathOrUrl;
  return `${SITE}${pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`}`;
}

export function organizationJsonLd() {
  return {
    "@type": "Organization",
    "@id": `${SITE}/#organization`,
    name: ORG_NAME,
    url: SITE,
    logo: {
      "@type": "ImageObject",
      url: `${SITE}/icons/icon-512.png`,
      width: 512,
      height: 512,
    },
    sameAs: ["https://x.com/ProofOfConf"],
    founder: {
      "@type": "Person",
      name: "Neil Jacobs",
      url: "https://neiljacobs.info",
      jobTitle: "Founder of Proof of Conference",
      description:
        "Neil Jacobs is the founder of Proof of Conference and FOMO21, Chief Strategy Officer of The Sovereign Summit, a former Big Four CPA, and former Head of Brand Engagement at Swan Bitcoin.",
      sameAs: [
        "https://x.com/NeilJacobs",
        "https://www.linkedin.com/in/neiljacobs",
        "https://neiljacobs.info",
        `${SITE}/speakers/neil-jacobs`,
      ],
    },
    description:
      "Proof of Conference is the Bitcoin conference directory tracking dates, venues, speakers, ticket links, and verified discount codes worldwide.",
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

function httpsUrl(url: string | null | undefined) {
  if (!url) return "";
  return url.replace(/^http:\/\//i, "https://");
}

function eventPageUrl(conf: Conference) {
  return `${SITE}${conf.path}`;
}

function isOnlineEvent(conf: Conference) {
  return conf.format === "Online" || conf.city === "Online";
}

function eventOfferUrl(conf: Conference) {
  if (isCanceled(conf)) return eventPageUrl(conf);
  return httpsUrl(conf.ticketUrl) || eventPageUrl(conf);
}

function eventTextBlob(conf: Conference) {
  return [
    conf.summary,
    conf.description,
    conf.venue,
    conf.aboutHtml,
    ...(conf.faqs || []).flatMap((faq) => [faq.question, faq.answer]),
  ].filter(Boolean).join("\n");
}

function knownOfferPrice(conf: Conference) {
  const text = eventTextBlob(conf);
  const ticketPrices: number[] = [];
  const ticketPricePatterns = [
    /(?:starts at|pass is|tickets?(?:\s+\w+){0,4}\s+(?:are|is|cost)|admission(?:\s+\w+){0,3}\s+(?:is|costs?))\s*\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)/gi,
    /\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)-ticket\b/gi,
    /\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s+(?:ticket|pass|admission)\b/gi,
  ];
  for (const pattern of ticketPricePatterns) {
    for (const match of text.matchAll(pattern)) {
      const value = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(value)) ticketPrices.push(value);
    }
  }
  if (ticketPrices.length) {
    return { price: String(Math.min(...ticketPrices)), priceCurrency: "USD" };
  }
  if (/(?:is a free\b|entry is free|it is a free|free-to-attend|free weekend|FREE event|fully online and free|summit is free|free gathering|free, no-ticket|free two-day|free live online|free three-day|free Bitcoin gathering|Yes\. Entry is free)/i.test(text)) {
    return { price: "0", priceCurrency: "USD" };
  }
  return null;
}

function eventOffers(conf: Conference) {
  const canceled = isCanceled(conf);
  const upcoming = isUpcoming(conf);
  const price = knownOfferPrice(conf);
  return {
    "@type": "Offer",
    url: eventOfferUrl(conf),
    availability: canceled
      ? "https://schema.org/Discontinued"
      : upcoming
        ? "https://schema.org/InStock"
        : "https://schema.org/SoldOut",
    description: canceled
      ? "This event was canceled"
      : upcoming
        ? (publicDiscountLabel(conf) || conf.discount?.label || "Tickets available from the official event site")
        : "Tickets are no longer available",
    ...(price ? { price: price.price, priceCurrency: price.priceCurrency } : {}),
  };
}

export function eventJsonLd(conf: Conference) {
  const loc = locationLabel(conf);
  const sources = (conf.sources || []).filter(Boolean);
  const performers = listedSpeakers(conf.speakers).slice(0, 12).map((name) => ({ "@type": "Person", name }));
  const online = isOnlineEvent(conf);
  const pageUrl = eventPageUrl(conf);
  return {
    "@type": "Event",
    "@id": `${pageUrl}#event`,
    name: conf.name,
    description: conf.description || conf.summary,
    startDate: conf.startDate || undefined,
    endDate: conf.endDate || undefined,
    eventAttendanceMode: online
      ? "https://schema.org/OnlineEventAttendanceMode"
      : "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: isCanceled(conf) ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    image: conf.image ? [absoluteUrl(conf.image)] : undefined,
    url: pageUrl,
    location: online
      ? {
          "@type": "VirtualLocation",
          url: httpsUrl(conf.ticketUrl) || pageUrl,
        }
      : {
          "@type": "Place",
          name: conf.venue || loc || "To be announced",
          address: {
            "@type": "PostalAddress",
            addressLocality: conf.city || undefined,
            addressRegion: conf.state || undefined,
            addressCountry: conf.country || undefined,
          },
        },
    organizer: { "@id": `${SITE}/#organization` },
    ...(performers.length ? { performer: performers } : {}),
    ...(sources.length
      ? { subjectOf: sources.map((url) => ({ "@type": "Article", url })) }
      : {}),
    offers: eventOffers(conf),
  };
}

export function faqJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function itemListJsonLd(name: string, items: { name: string; path: string }[]) {
  return {
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;
function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function clipAtWord(value: string, max: number) {
  const text = cleanText(value);
  if (text.length <= max) return text;
  const sliced = text.slice(0, max);
  const breakAt = Math.max(sliced.lastIndexOf(" "), sliced.lastIndexOf(":"), sliced.lastIndexOf(","));
  const clipped = (breakAt >= Math.floor(max * 0.55) ? sliced.slice(0, breakAt) : sliced).replace(/[:\-,&|]+$/g, "").trim();
  return clipped || sliced.trim();
}

function firstFittingTitle(candidates: string[]) {
  for (const candidate of candidates) {
    const title = cleanText(candidate);
    if (title && title.length <= TITLE_MAX) return title;
  }
  return clipAtWord(candidates.filter(Boolean).at(-1) || candidates[0] || "", TITLE_MAX);
}

function asSentence(value: string) {
  const text = cleanText(value).replace(/[.,;:]+$/g, "");
  return text ? `${text}.` : "";
}

export function fitMetaDescription(value: string) {
  let text = asSentence(value);
  if (text.length > DESCRIPTION_MAX) {
    text = asSentence(clipAtWord(text, DESCRIPTION_MAX - 1));
  }
  return text;
}

function conferenceYear(conf: Conference) {
  const fromName = conf.name.match(/\b(20\d{2})\b/);
  if (fromName) return fromName[1];
  const fromDate = (conf.startDate || conf.endDate || "").slice(0, 4);
  return /^\d{4}$/.test(fromDate) ? fromDate : "";
}

export function conferenceDisplayName(conf: Conference) {
  const year = conferenceYear(conf);
  if (year && !conf.name.includes(year)) return `${conf.name} ${year}`;
  return conf.name;
}

function conferencePlace(conf: Conference) {
  if (conf.format === "Online" || conf.city === "Online") return "Online";
  return conf.city || conf.country || "";
}

function conferenceHasOffer(conf: Conference) {
  return Boolean(conf.discount?.code || conf.discount?.label || conf.discount?.percent);
}

function discountCode(conf: Conference) {
  const offer = conferencePromoOffer(conf);
  if (!offer || promoOfferIsGated(offer)) return "";
  return offer.code;
}

function gatedPromoSeo(conf: Conference) {
  const offer = conferencePromoOffer(conf);
  if (!offer || !promoOfferIsGated(offer)) return null;
  return offer;
}

function discountPercent(conf: Conference) {
  const offer = conferencePromoOffer(conf);
  if (offer?.percent != null) return offer.percent;
  const percent = conf.discount?.percent;
  return typeof percent === "number" && Number.isFinite(percent) ? percent : null;
}

function currentConferenceTitle(conf: Conference) {
  const name = conferenceDisplayName(conf);
  const place = conferencePlace(conf);
  const offerWord = conferenceHasOffer(conf) ? "Special Offers" : "Discounts";
  return firstFittingTitle([
    place ? `${name}: ${place} Dates, Tickets, Speakers & ${offerWord}` : `${name}: Dates, Tickets, Speakers & ${offerWord}`,
    place ? `${name}: ${place} Dates, Tickets & Speakers` : `${name}: Dates, Tickets & Speakers`,
    place ? `${name}: ${place} Dates & Tickets` : `${name}: Dates & Tickets`,
    place ? `${name}: ${place}` : name,
    name,
  ]);
}

export function conferenceTitle(conf: Conference) {
  const name = conferenceDisplayName(conf);
  if (isCanceled(conf)) {
    return firstFittingTitle([
      `${name}: Canceled`,
      `${name} Canceled`,
      name,
    ]);
  }
  const code = discountCode(conf);
  if (code) {
    const place = conferencePlace(conf);
    const withCode = place && !name.toLowerCase().includes(place.toLowerCase())
      ? `${name} ${place}: Tickets, Speakers & Code ${code}`
      : `${name}: Tickets, Speakers & Code ${code}`;
    if (cleanText(withCode).length <= TITLE_MAX) return cleanText(withCode);
  }
  const gated = gatedPromoSeo(conf);
  if (gated) {
    const place = conferencePlace(conf);
    const promoBit = gated.percent != null ? `${gated.percent}% Off Promo Code` : "Promo Code";
    const withPromo = place && !name.toLowerCase().includes(place.toLowerCase())
      ? `${name} ${place}: Tickets, Speakers & ${promoBit}`
      : `${name}: Tickets, Speakers & ${promoBit}`;
    const fitted = firstFittingTitle([
      withPromo,
      `${name}: Tickets & ${promoBit}`,
      `${name}: ${promoBit}`,
    ]);
    if (fitted) return fitted;
  }
  return currentConferenceTitle(conf);
}

export function conferenceDescription(conf: Conference) {
  const name = conferenceDisplayName(conf);
  const when = conf.dateLabel || "dates to be announced";
  const place = conferencePlace(conf);
  const venue = (conf.venue || "").trim();
  if (isCanceled(conf)) {
    const note = cancellationNote(conf);
    const where = venue && place ? ` at ${venue} in ${place}` : venue ? ` at ${venue}` : place ? ` in ${place}` : "";
    return fitMetaDescription(
      `${name} was scheduled for ${when}${where} and was canceled prior to the event.${note ? ` ${note}` : ""}`,
    );
  }
  let text = `${name} is ${when}`;
  if (venue && place) text += ` at ${venue} in ${place}`;
  else if (venue) text += ` at ${venue}`;
  else if (place) text += ` in ${place}`;
  text += ".";
  const code = discountCode(conf);
  const gated = gatedPromoSeo(conf);
  const percent = discountPercent(conf);
  if (code && percent != null) text += ` Use code ${code} for ${percent}% off.`;
  else if (code) text += ` Use code ${code}.`;
  else if (gated && percent != null) text += ` ${percent}% off with a ${name} promo code.`;
  else if (gated) text += ` A ${name} promo code is listed on this page.`;
  else if (conferenceHasOffer(conf) && !hidesPromoCodes(conf) && percent != null) {
    text += ` ${percent}% off tickets for Proof of Conference readers.`;
  } else {
    text += " See tickets, speakers, and venue details.";
  }
  if (text.length <= DESCRIPTION_MAX) return cleanText(text);
  const withoutVenue = `${name} is ${when}${place ? ` in ${place}` : ""}.`;
  const suffix = code && percent != null
    ? ` Use code ${code} for ${percent}% off.`
    : code
      ? ` Use code ${code}.`
      : gated && percent != null
        ? ` ${percent}% off with a ${name} promo code.`
        : gated
          ? ` A ${name} promo code is listed on this page.`
          : conferenceHasOffer(conf) && !hidesPromoCodes(conf) && percent != null
            ? ` ${percent}% off tickets for Proof of Conference readers.`
            : " See tickets, speakers, and venue details.";
  const shortened = `${withoutVenue}${suffix}`;
  if (shortened.length <= DESCRIPTION_MAX) return cleanText(shortened);
  return fitMetaDescription(shortened);
}

export function speakerTitle(name: string) {
  return firstFittingTitle([
    `${name}: Bitcoin Speaker Profile, Talks & Upcoming Conferences`,
    `${name}: Speaker Profile, Talks & Upcoming Conferences`,
    `${name}: Speaker Profile, Talks & Conferences`,
    `${name}: Bitcoin Speaker Profile & Talks`,
    `${name}: Speaker Profile & Talks`,
    `${name}: Speaker Profile`,
    name,
  ]);
}

export function speakerDescription(opts: {
  name: string;
  count: number;
  yearSpan?: string;
  upcomingNames?: string[];
  bio?: string;
}) {
  const countLabel = `${opts.count} Bitcoin conference${opts.count === 1 ? "" : "s"}`;
  const years = opts.yearSpan ? ` (${opts.yearSpan})` : "";
  const upcoming = (opts.upcomingNames || []).filter(Boolean).slice(0, 2);
  let text = `${opts.name} has spoken at ${countLabel}${years}.`;
  if (upcoming.length) text += ` Upcoming: ${upcoming.join("; ")}.`;
  else text += " See talks and past conference appearances.";
  if (opts.bio) {
    const bio = cleanText(opts.bio);
    if (bio && `${text} ${bio}`.length <= DESCRIPTION_MAX) text = `${text} ${bio}`;
  }
  return fitMetaDescription(text);
}

export function homepageTitle() {
  return firstFittingTitle([
    "Bitcoin Conferences: Dates, Tickets, Speakers & Discounts",
    "Bitcoin Conferences: Dates, Tickets & Discounts",
  ]);
}

export function homepageDescription(opts: { upcoming: number; countries: number; speakers: number }) {
  return fitMetaDescription(
    `Browse ${opts.upcoming} upcoming Bitcoin conferences across ${opts.countries} countries, with dates, venues, ${opts.speakers} speakers, tickets, and discounts.`,
  );
}

export function blogIndexTitle() {
  return firstFittingTitle([
    "Bitcoin Conference Guides: Dates, Tickets & Speakers",
    "Bitcoin Conference Blog: Dates, Tickets & Speakers",
  ]);
}

export function blogIndexDescription(postCount: number) {
  return fitMetaDescription(
    `Read ${postCount} Bitcoin conference guides with dates, venues, tickets, speakers, discount codes, and travel tips for upcoming events.`,
  );
}

export function graph(nodes: Record<string, unknown>[]) {
  return {
    "@context": "https://schema.org",
    "@graph": nodes,
  };
}

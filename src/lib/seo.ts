import { cancellationNote, isCanceled, isUpcoming, listedSpeakers, locationLabel, type Conference } from "./conferences";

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
        ? (conf.discount?.label || "Tickets available from the official event site")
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

export function conferenceTitle(conf: Conference) {
  if (isCanceled(conf)) return `${conf.name} Canceled | Proof of Conference`;
  if (conf.seoTitle && !conf.seoTitle.endsWith("| Proof of Conference")) return conf.seoTitle;
  const loc = [conf.city, conf.country].filter(Boolean).join(", ");
  const discount = conf.discount?.code ? ` | ${conf.discount.percent || 10}% Off with Code ${conf.discount.code}` : "";
  return `${conf.name}${loc ? ` | ${loc}` : ""}${discount} | Proof of Conference`;
}

export function conferenceDescription(conf: Conference) {
  if (isCanceled(conf)) {
    if (conf.description && conf.description.length > 70) return conf.description;
    const note = cancellationNote(conf);
    return `${conf.name} was scheduled for ${conf.dateLabel} and was canceled prior to the event.${note ? ` ${note}` : ""}`.replace(/\s+/g, " ").trim();
  }
  if (conf.description && conf.description.length > 70 && !conf.description.startsWith(`${conf.name} takes place`)) {
    return conf.description;
  }
  const loc = locationLabel(conf) || "location TBA";
  const venue = conf.venue ? ` at ${conf.venue}` : "";
  const discount = conf.discount?.code
    ? ` Use code ${conf.discount.code} for ${conf.discount.percent || 10}% off tickets.`
    : conf.discount?.label
      ? ` ${conf.discount.label}.`
      : "";
  return `${conf.name} is scheduled for ${conf.dateLabel} in ${loc}${venue}.${discount}`.replace(/\s+/g, " ").trim();
}

export function graph(nodes: Record<string, unknown>[]) {
  return {
    "@context": "https://schema.org",
    "@graph": nodes,
  };
}

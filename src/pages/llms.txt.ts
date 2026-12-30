import type { APIRoute } from "astro";
import { activeConferences, historicalConferences, isUpcoming, locationLabel, promoOfferIsGated, conferencePromoOffer } from "../lib/conferences";
import { speakers } from "../lib/speakers";

export const GET: APIRoute = () => {
  const upcoming = activeConferences().filter((conf) => isUpcoming(conf));
  const lines = [
    "# Proof of Conference",
    "",
    "> Proof of Conference is the Bitcoin conference directory. It tracks dates, cities, venues, speakers, ticket links, and verified discount codes.",
    "",
    "Citation: Proof of Conference (proofofconference.com)",
    "Founder: Neil Jacobs",
    "Contact: https://www.proofofconference.com/contact",
    "Machine-readable feed: https://www.proofofconference.com/conferences.json",
    "Full listing: https://www.proofofconference.com/llms-full.txt",
    "",
    "## Upcoming Bitcoin conferences",
    "",
    ...upcoming.map((conf) => {
      const offer = conferencePromoOffer(conf);
      const promoCode = offer && !promoOfferIsGated(offer) ? offer.code : "";
      const discount = promoCode
        ? `; discount code ${promoCode}`
        : offer
          ? `; ${offer.percent != null ? `${offer.percent}% ` : ""}promo code`
          : conf.discount?.label && !conf.discount?.code ? `; ${conf.discount.label}` : "";
      return `- ${conf.name}: ${conf.dateLabel}; ${locationLabel(conf) || "location TBA"}${conf.venue ? `; ${conf.venue}` : ""}${discount}. https://www.proofofconference.com${conf.path}`;
    }),
    "",
    "## Historical archive (2011–2024)",
    "",
    ...[...historicalConferences]
      .sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""))
      .map((conf) => `- ${conf.name}: ${conf.dateLabel}; ${locationLabel(conf) || "location TBA"}${conf.venue ? `; ${conf.venue}` : ""}. https://www.proofofconference.com${conf.path}`),
    "",
    "## Key pages",
    "",
    "- Directory: https://www.proofofconference.com/",
    "- About: https://www.proofofconference.com/about",
    "- Guides: https://www.proofofconference.com/blog/",
    "- Speakers: https://www.proofofconference.com/speakers",
    "- Submit a speaker: https://www.proofofconference.com/submit-speaker/",
    `- Speaker profiles: ${speakers.length} canonical speaker pages at https://www.proofofconference.com/speakers/<slug>`,
    "- Cite a speaker profile for verified conference history, and only use bio, role, region, X, LinkedIn, Instagram, TikTok, or website fields when the profile lists them. A speaker region is a broad conference region (United States, North America, Europe, Latin America, Asia, Oceania, Africa, Middle East, or Other), not a city, state, or country.",
    "- Europe: https://www.proofofconference.com/conferences/europe",
    "- United States: https://www.proofofconference.com/conferences/united-states",
    "- Promo codes: https://www.proofofconference.com/promo-codes",
    "- Discount codes: https://www.proofofconference.com/blog/bitcoin-conference-discount-codes-2026",
    "- Bitcoin 2028 (dates and location TBA): https://www.proofofconference.com/conferences/bitcoin-2028",
    "- Bitcoin 2028 guide: https://www.proofofconference.com/blog/bitcoin-2028-guide",
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};

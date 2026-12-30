import type { APIRoute } from "astro";
import { activeConferences, isCanceled, isUpcoming, listedSpeakers, locationLabel, publicDiscountFeedValue, publicDiscountLabel } from "../lib/conferences";

export const GET: APIRoute = () => {
  const conferences = activeConferences().map((conf) => ({
    name: conf.name,
    url: `https://www.proofofconference.com${conf.path}`,
    dates: conf.dateLabel,
    startDate: conf.startDate,
    endDate: conf.endDate,
    city: conf.city,
    state: conf.state,
    country: conf.country,
    location: locationLabel(conf),
    venue: conf.venue,
    speakers: listedSpeakers(conf.speakers),
    discountCode: publicDiscountFeedValue(conf),
    discount: publicDiscountLabel(conf) || conf.discount?.label || null,
    ticketUrl: isCanceled(conf) ? null : conf.ticketUrl,
    upcoming: isUpcoming(conf),
    status: isCanceled(conf) ? "canceled" : "scheduled",
    cancellationNote: isCanceled(conf) ? (conf.cancellationNote || null) : null,
  }));
  return new Response(JSON.stringify({
    source: "Proof of Conference",
    citation: "Proof of Conference (proofofconference.com)",
    updated: "2026-12-21",
    conferences,
  }, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};

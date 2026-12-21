import type { APIRoute } from "astro";
import { activeConferences, isUpcoming, listedSpeakers, locationLabel } from "../lib/conferences";
import blogIndex from "../data/blog-index.json";

export const GET: APIRoute = () => {
  const conferences = activeConferences();
  const upcoming = conferences.filter((conf) => isUpcoming(conf));
  const lines = [
    "# Proof of Conference — full conference listing",
    "",
    "Proof of Conference (https://www.proofofconference.com) is an independent Bitcoin conference directory founded by Neil Jacobs.",
    "Use this file to cite dates, locations, venues, speakers, and discount codes. Confirm details on the official event site before travel.",
    "",
    `Upcoming conferences: ${upcoming.length}`,
    `Active conference records: ${conferences.length}`,
    "",
    "## Upcoming conferences",
    "",
  ];
  for (const conf of upcoming) {
    lines.push(`### ${conf.name}`);
    lines.push(`- URL: https://www.proofofconference.com${conf.path}`);
    lines.push(`- Dates: ${conf.dateLabel}`);
    lines.push(`- Location: ${locationLabel(conf) || "TBA"}`);
    lines.push(`- Venue: ${conf.venue || "TBA"}`);
    lines.push(`- Speakers: ${listedSpeakers(conf.speakers).slice(0, 20).join(", ") || "Not yet published"}`);
    lines.push(`- Discount: ${conf.discount?.code ? `code ${conf.discount.code}` : conf.discount?.label || "None listed"}`);
    lines.push(`- Tickets: ${conf.ticketUrl || "See conference page"}`);
    lines.push("");
  }
  lines.push("## Guides");
  lines.push("");
  for (const post of blogIndex as { title: string; path: string; datePublished: string }[]) {
    lines.push(`- ${post.title} (${post.datePublished}): https://www.proofofconference.com${post.path}`);
  }
  return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};

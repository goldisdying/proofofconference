import type { APIRoute } from "astro";
import { conferences, blogIndex } from "../lib/conferences";
import { speakers } from "../lib/speakers";

export const GET: APIRoute = () => {
  const today = "2026-12-21";
  const urls = [
    { loc: "/", lastmod: today, priority: "1.0" },
    { loc: "/about", lastmod: today, priority: "0.7" },
    { loc: "/contact", lastmod: today, priority: "0.5" },
    { loc: "/submit-event/", lastmod: today, priority: "0.6" },
    { loc: "/subscribe/", lastmod: today, priority: "0.4" },
    { loc: "/blog/", lastmod: today, priority: "0.9" },
    { loc: "/speakers", lastmod: today, priority: "0.7" },
    ...speakers.map((speaker) => ({
      loc: speaker.path,
      lastmod: today,
      priority: "0.6",
    })),
    { loc: "/privacy.html", lastmod: today, priority: "0.3" },
    { loc: "/terms.html", lastmod: today, priority: "0.3" },
    { loc: "/conferences/europe.html", lastmod: today, priority: "0.8" },
    { loc: "/conferences/united-states.html", lastmod: today, priority: "0.8" },
    { loc: "/conferences/midwest-bitcoin-summit-2026-guide.html", lastmod: today, priority: "0.6" },
    { loc: "/llms.txt", lastmod: today, priority: "0.4" },
    { loc: "/llms-full.txt", lastmod: today, priority: "0.4" },
    { loc: "/conferences.json", lastmod: today, priority: "0.5" },
    ...conferences.filter((conf) => conf.active).map((conf) => ({
      loc: conf.path,
      lastmod: conf.startDate || today,
      priority: conf.pinned ? "0.9" : "0.8",
    })),
    ...blogIndex.map((post) => ({
      loc: post.path,
      lastmod: post.datePublished || today,
      priority: "0.7",
    })),
  ];
  const seen = new Set<string>();
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.filter((url) => {
  if (seen.has(url.loc)) return false;
  seen.add(url.loc);
  return true;
}).map((url) => `  <url>
    <loc>https://www.proofofconference.com${url.loc}</loc>
    <lastmod>${url.lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${url.priority}</priority>
  </url>`).join("\n")}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
};

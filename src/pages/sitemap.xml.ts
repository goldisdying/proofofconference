import type { APIRoute } from "astro";
import { conferences, blogIndex, isHistorical, latestDiscountCheckedAt } from "../lib/conferences";
import { speakers } from "../lib/speakers";
import { blogPostLastmods, gitHeadDate, gitLastmod, isoDate, latestDate } from "../lib/lastmod";

export const GET: APIRoute = () => {
  const postLastmods = blogPostLastmods();
  const newestPost = latestDate([
    ...postLastmods.values(),
    ...blogIndex.map((post) => post.datePublished),
  ]);
  const headDate = gitHeadDate();
  const conferenceFileDate = gitLastmod("src/data/conferences.json") || headDate;
  const historicalFileDate = gitLastmod("src/data/historical-conferences.json") || headDate;
  const speakerFileDate = latestDate([
    gitLastmod("src/data/speakers.json"),
    gitLastmod("src/data/speaker-profiles.json"),
    gitLastmod("src/data/speaker-headshots.json"),
    gitLastmod("src/lib/speakers.ts"),
    conferenceFileDate,
  ]) || headDate;
  const siteDate = latestDate([conferenceFileDate, speakerFileDate, newestPost, headDate]);

  const blogPosts = [
    ...blogIndex.map((post) => ({
      loc: post.path,
      lastmod: postLastmods.get(post.path) || isoDate(post.datePublished) || newestPost || siteDate,
      priority: "0.7",
    })),
    ...[...postLastmods.entries()]
      .filter(([path]) => !blogIndex.some((post) => post.path === path))
      .map(([path, lastmod]) => ({ loc: path, lastmod, priority: "0.7" })),
  ];

  const urls = [
    { loc: "/", lastmod: siteDate, priority: "1.0" },
    { loc: "/about", lastmod: latestDate([gitLastmod("src/pages/about.astro"), siteDate]), priority: "0.7" },
    { loc: "/contact", lastmod: latestDate([gitLastmod("src/pages/contact.astro"), siteDate]), priority: "0.5" },
    { loc: "/submit-event/", lastmod: latestDate([gitLastmod("src/pages/submit-event/index.astro"), siteDate]), priority: "0.6" },
    { loc: "/submit-speaker/", lastmod: latestDate([gitLastmod("src/pages/submit-speaker/index.astro"), siteDate]), priority: "0.6" },
    { loc: "/blog/", lastmod: newestPost || siteDate, priority: "0.9" },
    { loc: "/promo-codes", lastmod: latestDiscountCheckedAt() || siteDate, priority: "0.9" },
    { loc: "/speakers", lastmod: speakerFileDate || siteDate, priority: "0.7" },
    ...speakers.map((speaker) => ({
      loc: speaker.path,
      lastmod: speakerFileDate || siteDate,
      priority: "0.6",
    })),
    { loc: "/privacy", lastmod: latestDate([gitLastmod("src/pages/privacy.astro"), siteDate]), priority: "0.3" },
    { loc: "/terms", lastmod: latestDate([gitLastmod("src/pages/terms.astro"), siteDate]), priority: "0.3" },
    { loc: "/conferences/europe", lastmod: conferenceFileDate || siteDate, priority: "0.8" },
    { loc: "/conferences/united-states", lastmod: conferenceFileDate || siteDate, priority: "0.8" },
    { loc: "/conferences/midwest-bitcoin-summit-2026-guide", lastmod: conferenceFileDate || siteDate, priority: "0.6" },
    ...conferences.filter((conf) => conf.active).map((conf) => ({
      loc: conf.path,
      lastmod: latestDate([
        isHistorical(conf) ? historicalFileDate : conferenceFileDate,
        isoDate(conf.addedAt),
      ]) || siteDate,
      priority: conf.pinned ? "0.9" : "0.8",
    })),
    ...blogPosts,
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

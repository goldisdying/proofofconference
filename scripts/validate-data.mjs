#!/usr/bin/env node
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const errors = [];

function load(rel) {
  return JSON.parse(readFileSync(resolve(root, rel), "utf8"));
}

function fail(message) {
  errors.push(message);
}

const conferences = load("src/data/conferences.json");
const ads = load("src/data/ads.json");
const posts = load("src/data/blog-index.json");
const slugs = new Set();
const paths = new Set();

if (!Array.isArray(conferences) || conferences.length < 60) {
  fail(`Expected a full conference directory, found ${conferences.length}`);
}

for (const conf of conferences) {
  const required = ["id", "slug", "path", "name", "dateLabel", "active"];
  for (const key of required) {
    if (conf[key] === undefined || conf[key] === null || conf[key] === "") {
      fail(`${conf.name || conf.slug || "unknown"} missing ${key}`);
    }
  }
  if (slugs.has(conf.slug)) fail(`Duplicate slug: ${conf.slug}`);
  slugs.add(conf.slug);
  if (paths.has(conf.path)) fail(`Duplicate path: ${conf.path}`);
  paths.add(conf.path);
  if (conf.path !== `/conferences/${conf.slug}`) {
    fail(`${conf.slug} path must stay /conferences/${conf.slug}`);
  }
  if (conf.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(conf.startDate)) {
    fail(`${conf.slug} has invalid startDate ${conf.startDate}`);
  }
  if (conf.addedAt && !/^\d{4}-\d{2}-\d{2}$/.test(conf.addedAt)) {
    fail(`${conf.slug} has invalid addedAt ${conf.addedAt}`);
  }
  if (conf.endDate && conf.startDate && conf.endDate < conf.startDate) {
    fail(`${conf.slug} ends before it starts`);
  }
  if (conf.country === "Taiwain" || conf.country === "New Hampshire" || conf.country === "England" || conf.country === "The Netherlands") {
    fail(`${conf.slug} still has un-normalized country ${conf.country}`);
  }
  if ((conf.city || "").toLowerCase() === "olso") {
    fail(`${conf.slug} still has Oslo typo`);
  }
  if (conf.active && conf.image) {
    const imagePath = resolve(root, "public", conf.image.replace(/^\//, ""));
    if (!existsSync(imagePath)) {
      fail(`${conf.slug} image missing: ${conf.image}`);
    }
  }
  if (conf.active && (conf.startDate || "").startsWith("2025") && !conf.image) {
    fail(`${conf.slug} is missing a card image`);
  }
  if (conf.status && conf.status !== "canceled") {
    fail(`${conf.slug} has unsupported status ${conf.status}`);
  }
  if (conf.hotelUrl != null && conf.hotelUrl !== "") {
    if (typeof conf.hotelUrl !== "string" || !/^https?:\/\//i.test(conf.hotelUrl.trim())) {
      fail(`${conf.slug} has invalid hotelUrl`);
    }
  }
  if (conf.hotelLabel != null && conf.hotelLabel !== "" && typeof conf.hotelLabel !== "string") {
    fail(`${conf.slug} has invalid hotelLabel`);
  }
  if (conf.status === "canceled" && !String(conf.cancellationNote || "").trim()) {
    fail(`${conf.slug} is canceled but missing cancellationNote`);
  }
  if (conf.discount) {
    if (typeof conf.discount !== "object") fail(`${conf.slug} discount must be an object or null`);
    else {
      if (conf.discount.verifiedAt && !/^\d{4}-\d{2}-\d{2}$/.test(conf.discount.verifiedAt)) {
        fail(`${conf.slug} has invalid discount.verifiedAt ${conf.discount.verifiedAt}`);
      }
      if (conf.discount.expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(conf.discount.expiresAt)) {
        fail(`${conf.slug} has invalid discount.expiresAt ${conf.discount.expiresAt}`);
      }
      if (
        conf.discount.verifiedMethod &&
        !["verified_checkout", "verified_source"].includes(conf.discount.verifiedMethod)
      ) {
        fail(`${conf.slug} has invalid discount.verifiedMethod ${conf.discount.verifiedMethod}`);
      }
    }
  }
}

const discountVerificationFile = resolve(root, "src/data/discount-verification.json");
if (!existsSync(discountVerificationFile)) {
  fail("Missing src/data/discount-verification.json");
} else {
  const verification = load("src/data/discount-verification.json");
  if (!verification || typeof verification !== "object" || Array.isArray(verification)) {
    fail("discount-verification.json must be an object keyed by conference slug");
  }
}

if (conferences.some((item) => item.slug === "golden-gate-bitcoin-conference-2027-2026")) {
  fail("Duplicate golden-gate-bitcoin-conference-2027-2026 should be removed");
}
const goldenGate = conferences.find((item) => item.slug === "golden-gate-bitcoin-conference-2026");
if (!goldenGate) fail("Missing golden-gate-bitcoin-conference-2026");
else {
  if (goldenGate.status !== "canceled") fail("golden-gate-bitcoin-conference-2026 should be marked canceled");
  if (goldenGate.cancellationNote !== "Canceled prior to the event due to insufficient ticket demand.") {
    fail("golden-gate-bitcoin-conference-2026 is missing the cancellation note");
  }
}

const requiredActive = [
  "max-stacy-golf-invitational-2027",
  "bitcoin-day-naples-2027",
  "heatpunk-summit-2027",
  "sound-money-soiree-2027",
  "oslo-freedom-forum-2027",
  "adopting-bitcoin-arnhem-2027",
  "bitcoin-film-fest-2027",
  "bitcoin-ireland-2027",
  "the-sovereign-summit-2027",
  "bitcoin-mena",
];
for (const slug of requiredActive) {
  const conf = conferences.find((item) => item.slug === slug);
  if (!conf) fail(`Missing required conference ${slug}`);
  else if (!conf.active) fail(`${slug} should be active`);
}

const mena = conferences.filter((item) => item.name === "Bitcoin MENA 2027");
if (mena.length !== 1) fail(`Expected one Bitcoin MENA 2027 record, found ${mena.length}`);
if (mena[0] && mena[0].dateLabel === "2027") fail("Bitcoin MENA 2027 still has the broken year-only date");

const naples = conferences.find((item) => item.slug === "bitcoin-day-naples-2027");
if (naples && /naples27/.test(naples.ticketUrl || "")) {
  fail("Bitcoin Day Naples 2027 still points at the 404 naples27 URL");
}

const bitcoin2028 = conferences.find((item) => item.slug === "bitcoin-2028");
if (!bitcoin2028) fail("Missing bitcoin-2028");
else {
  if (!bitcoin2028.active) fail("bitcoin-2028 should stay active and indexable");
  if (!bitcoin2028.hideFromDirectory) fail("bitcoin-2028 should set hideFromDirectory so it stays out of the default directory");
  if (bitcoin2028.blogSlug !== "bitcoin-2028-guide") fail("bitcoin-2028 should keep its guide link");
}
const bitcoin2027 = conferences.find((item) => item.slug === "bitcoin-2027");
if (!bitcoin2027?.preview?.links?.some((link) => link.href === "/conferences/bitcoin-2028")) {
  fail("Bitcoin 2027 should link to the Bitcoin 2028 conference page");
}
if (!bitcoin2027?.preview?.links?.some((link) => link.href === "/blog/bitcoin-2028-guide")) {
  fail("Bitcoin 2027 should link to the Bitcoin 2028 guide");
}

const expectedAds = [
  { name: "Bitcoin 2027", position: 7 },
  { name: "River", position: 11 },
  { name: "FOMO21", position: 15 },
];
if (!Array.isArray(ads) || ads.length !== expectedAds.length) {
  fail(`Expected ${expectedAds.length} affiliate offer cards, found ${Array.isArray(ads) ? ads.length : 0}`);
} else {
  expectedAds.forEach((expected, index) => {
    const ad = ads[index];
    if (!ad || ad.name !== expected.name || ad.position !== expected.position) {
      fail(`Offer card ${index + 1} should be ${expected.name} at slot ${expected.position}`);
    }
  });
}
if (Array.isArray(ads) && ads.some((ad) => /prague/i.test(ad.name || ""))) {
  fail("BTC Prague should stay a conference listing, not an offer card");
}
if (!conferences.some((item) => item.slug === "btc-prague")) {
  fail("BTC Prague conference listing is missing");
}
if (posts.length < 64) fail(`Expected 64 blog posts, found ${posts.length}`);

for (const post of posts) {
  const file = resolve(root, "src/data/posts", `${post.slug}.json`);
  if (!existsSync(file)) fail(`Missing blog content for ${post.slug}`);
  if (post.path !== `/blog/${post.slug}`) fail(`Blog path changed for ${post.slug}`);
}

const blogFiles = readdirSync(resolve(root, "src/data/posts")).filter((name) => name.endsWith(".json"));
if (blogFiles.length < 64) fail(`Expected 64 blog JSON files, found ${blogFiles.length}`);

const historical = load("src/data/historical-conferences.json");
if (!Array.isArray(conferences) || conferences.length < 267) {
  fail(`Expected the 2025 backfill to land in the live directory, found ${conferences.length} conferences`);
}
if (!Array.isArray(historical) || historical.length !== 191) {
  fail(`Expected 191 historical conferences, found ${Array.isArray(historical) ? historical.length : 0}`);
}
const historicalYears = new Set();
const historicalSpeakers = new Set();
for (const conf of Array.isArray(historical) ? historical : []) {
  const required = ["id", "slug", "path", "name", "dateLabel", "startDate", "endDate", "active"];
  for (const key of required) {
    if (conf[key] === undefined || conf[key] === null || conf[key] === "") {
      fail(`${conf.name || conf.slug || "historical"} missing ${key}`);
    }
  }
  if (slugs.has(conf.slug)) fail(`Historical slug collides with the live directory: ${conf.slug}`);
  slugs.add(conf.slug);
  if (paths.has(conf.path)) fail(`Historical path collides with the live directory: ${conf.path}`);
  paths.add(conf.path);
  if (conf.path !== `/conferences/${conf.slug}`) {
    fail(`${conf.slug} path must stay /conferences/${conf.slug}`);
  }
  if (conf.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(conf.startDate)) {
    fail(`${conf.slug} has invalid startDate ${conf.startDate}`);
  }
  if (conf.endDate && conf.startDate && conf.endDate < conf.startDate) {
    fail(`${conf.slug} ends before it starts`);
  }
  if ((conf.endDate || "") >= "2026-12-21") {
    fail(`${conf.slug} is not a past historical conference`);
  }
  if (conf.blogSlug) fail(`${conf.slug} should not have a blog post`);
  if (!Array.isArray(conf.notableMoments) || conf.notableMoments.length === 0 || conf.notableMoments.some((moment) => !String(moment || "").trim())) {
    fail(`${conf.slug} is missing verified notableMoments`);
  }
  if (!Array.isArray(conf.sources) || conf.sources.length === 0 || conf.sources.some((source) => !/^https?:\/\//.test(source))) {
    fail(`${conf.slug} is missing verified sources`);
  }
  if (!conf.image) fail(`${conf.slug} is missing a card image`);
  else {
    const imagePath = resolve(root, "public", conf.image.replace(/^\//, ""));
    if (!existsSync(imagePath)) fail(`${conf.slug} image missing: ${conf.image}`);
    if (String(conf.image).endsWith(".svg")) fail(`${conf.slug} still uses placeholder SVG artwork`);
  }
  historicalYears.add((conf.startDate || "").slice(0, 4));
  for (const name of conf.speakers || []) {
    if (name && name.trim()) historicalSpeakers.add(name.trim());
  }
}
for (let year = 2011; year <= 2024; year += 1) {
  if (!historicalYears.has(String(year))) fail(`Historical archive is missing ${year}`);
}
if (historicalSpeakers.size < 324) {
  fail(`Expected the historical speaker archive to stay populated, found ${historicalSpeakers.size}`);
}

const headshotFile = resolve(root, "src/data/speaker-headshots.json");
if (!existsSync(headshotFile)) {
  fail("Missing src/data/speaker-headshots.json");
} else {
  const headshots = load("src/data/speaker-headshots.json");
  const seenImages = new Set();
  for (const [slug, entry] of Object.entries(headshots)) {
    if (!entry || typeof entry.image !== "string" || !entry.image.startsWith("/images/speakers/")) {
      fail(`Headshot ${slug} is missing a local image path`);
      continue;
    }
    if (seenImages.has(entry.image)) fail(`Duplicate headshot path ${entry.image}`);
    seenImages.add(entry.image);
    const file = resolve(root, "public", entry.image.replace(/^\//, ""));
    if (!existsSync(file)) fail(`Missing headshot file for ${entry.name || slug}: ${entry.image}`);
    else if (statSync(file).size < 800) fail(`Headshot file too small for ${entry.name || slug}`);
  }
  if (Object.keys(headshots).length < 1448) {
    fail(`Expected at least 1448 speaker headshots, found ${Object.keys(headshots).length}`);
  }
}

const profilesFile = resolve(root, "src/data/speaker-profiles.json");
if (!existsSync(profilesFile)) {
  fail("Missing src/data/speaker-profiles.json");
} else {
  const profiles = load("src/data/speaker-profiles.json");
  const slugs = Object.values(profiles).filter((entry) => entry && typeof entry === "object" && entry.slug);
  if (slugs.length < 700) fail(`Expected verified speaker profiles, found ${slugs.length}`);
  const socialFields = ["website", "xUrl", "linkedin", "instagram", "tiktok", "youtube", "nostr", "podcast"];
  for (const [key, entry] of Object.entries(profiles)) {
    if (!entry || typeof entry !== "object") continue;
    for (const field of socialFields) {
      const value = entry[field];
      if (value == null || value === "") continue;
      if (typeof value !== "string" || !/^https?:\/\//i.test(value.trim())) {
        fail(`Speaker profile ${key} has invalid ${field} URL`);
      }
    }
  }
}

const canonicalFile = resolve(root, "src/data/speaker-canonical.json");
if (!existsSync(canonicalFile)) {
  fail("Missing src/data/speaker-canonical.json");
} else {
  const canonical = load("src/data/speaker-canonical.json");
  const slugValues = Object.values(canonical.slugs || {});
  if (new Set(slugValues).size !== slugValues.length) fail("Speaker slugs must be unique");
  if (slugValues.some((slug) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) {
    fail("Speaker slugs must be URL-safe");
  }
}

const claimedFile = resolve(root, "src/data/claimed-speakers.json");
if (!existsSync(claimedFile)) {
  fail("Missing src/data/claimed-speakers.json");
} else {
  const claimed = load("src/data/claimed-speakers.json");
  const privateEmailFields = ["accountEmail", "contactEmail", "email"];
  for (const [slug, profile] of Object.entries(claimed || {})) {
    if (!profile || typeof profile !== "object") {
      fail(`Claimed speaker ${slug} must be an object`);
      continue;
    }
    for (const field of privateEmailFields) {
      if (profile[field]) fail(`Claimed speaker ${slug} must not publish private ${field}`);
    }
    if (profile.bookingEmail != null && profile.bookingEmail !== "") {
      if (typeof profile.bookingEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.bookingEmail.trim())) {
        fail(`Claimed speaker ${slug} has an invalid public bookingEmail`);
      }
    }
  }
}

if (errors.length) {
  console.error(`Data validation failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Validated ${conferences.length} conferences, ${historical.length} historical conferences, ${posts.length} posts, and ${ads.length} ads.`);

#!/usr/bin/env node
/**
 * Pull verified speaker headshots from official conference websites.
 *
 * Writes:
 *   public/images/speakers/<slug>.webp
 *   src/data/speaker-headshots.json
 *
 * Does not modify src/data/conferences.json or src/data/ads.json.
 * Photos that fail image checks are dropped. Speakers without a verified
 * file keep the monogram fallback on /speakers.
 *
 *   node scripts/fetch-speaker-headshots.mjs
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = resolve(new URL("..", import.meta.url).pathname);
const imageDir = resolve(root, "public/images/speakers");
const mappingPath = resolve(root, "src/data/speaker-headshots.json");
const SIDE = 220;
// Conference sites sometimes publish a logo, meme, or illustration under a speaker name.
// Those stay on the monogram fallback instead of being shown as a headshot.
const BLOCKED_SLUGS = new Set([
  "bitcoin-mechanic",
  "bootoshi-b",
  "calle",
  "conduition",
  "floppy",
  "fractalencrypt",
  "hodl-tarantula",
  "jesse",
  "openmike",
  "rational-root",
  "rockstar-dev",
  "spacebear",
  "stutxo",
  "subterranean",
  "super-testnet",
]);
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const SOURCES = [
  { id: "sovereign-2027", label: "The Sovereign Summit 2027", date: "2027-02-04", url: "https://thesovereignsummit.com/", parse: "sovereign" },
  { id: "planb-sv-2027", label: "Plan ₿ Forum El Salvador 2027", date: "2027-01-29", url: "https://planb.sv/confirmed-speakers-2027/", parse: "planb" },
  { id: "naples-2027", label: "Bitcoin Day Naples 2027", date: "2027-01-16", url: "https://bitcoinday.io/api/content.js", parse: "naples" },
  { id: "women-2027", label: "Women of Bitcoin Summit", date: "2027-03-10", url: "https://womenofbitcoin.io/", parse: "women" },
  { id: "sound-2027", label: "Sound Money Soiree 2027", date: "2027-04-09", url: "https://bitcoinbay.foundation/sound-money-soiree/speakers", parse: "img-alt" },
  { id: "prague-2027", label: "BTC Prague", date: "2027-05-06", url: "https://btcprague.com/speakers/", parse: "prague" },
  { id: "bitcoin-2027", label: "Bitcoin 2027", date: "2027-07-15", url: "https://conference.b.tc/speakers", parse: "img-alt" },
  { id: "amsterdam", label: "Bitcoin Amsterdam", date: "2026-11-05", url: "https://www.bitcoin.amsterdam/speakers", parse: "amsterdam" },
  { id: "helsinki-2026", label: "Bitcoin Helsinki 2026", date: "2026-09-25", url: "https://agenda.btchel.com/speakers.json", parse: "helsinki" },
  { id: "lugano-2026", label: "Lugano Plan ₿ Forum 2026", date: "2026-10-23", url: "https://planb.lugano.ch/planb-forum/speakers2026/", parse: "heading-photo" },
  { id: "mit-2026", label: "MIT Bitcoin Expo 2026", date: "2026-04-11", url: "https://mitbitcoinexpo.org/speakers", parse: "img-alt" },
  { id: "plusplus-berlin", label: "bitcoin++ Berlin 2026", date: "2026-10-01", url: "https://www.btcplusplus.dev/conf/berlin26", parse: "plusplus" },
  { id: "plusplus-toronto", label: "bitcoin++ Toronto 2026", date: "2026-07-22", url: "https://www.btcplusplus.dev/conf/toronto", parse: "plusplus" },
  { id: "plusplus-nairobi", label: "bitcoin++ Kenya 2026", date: "2026-06-17", url: "https://www.btcplusplus.dev/conf/nairobi", parse: "plusplus" },
  { id: "plusplus-vienna", label: "bitcoin++ Austria 2026", date: "2026-05-27", url: "https://www.btcplusplus.dev/conf/vienna", parse: "plusplus" },
  { id: "plusplus-vegas", label: "bitcoin++ Nevada 2026", date: "2026-04-23", url: "https://www.btcplusplus.dev/conf/vegas", parse: "plusplus" },
  { id: "plusplus-floripa", label: "bitcoin++ Brazil 2026", date: "2026-02-26", url: "https://www.btcplusplus.dev/conf/floripa26", parse: "plusplus" },
  { id: "adopting-2026", label: "Adopting Bitcoin Cape Town 2026", date: "2026-01-30", url: "https://za26.adoptingbitcoin.org/", parse: "adopting" },
  { id: "swiss-2026", label: "Swiss Bitcoin Conference 2026", date: "2026-04-23", url: "https://swiss-bitcoin-conference.com/", parse: "swiss" },
];

function decodeEntities(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;|&#8217;|&rsquo;|&#x2019;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function cleanName(value) {
  return decodeEntities(value)
    .replace(/\s+headshot$/i, "")
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "")
    .replace(/,?\s+(ph\.?d\.?|md|cpa)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normName(value) {
  return cleanName(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function withoutMiddleInitials(value) {
  const tokens = normName(value).split(" ").filter(Boolean);
  return tokens.filter((token, index) => token.length > 1 || index === 0 || index === tokens.length - 1).join(" ");
}

export function speakerSlug(name) {
  const value = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’‘`´]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return value || "speaker";
}

function absolutize(url, base) {
  if (!url) return "";
  const cleaned = decodeEntities(url).replace(/&amp;/g, "&");
  if (!cleaned || cleaned.startsWith("data:")) return "";
  try {
    return new URL(cleaned, base).href;
  } catch {
    return "";
  }
}

function extractImageUrl(tag, base) {
  const srcset = /(?:srcset|srcSet)="([^"]+)"/i.exec(tag)?.[1] || "";
  const src = /(?:\s(?:src|data-src|data-layzr)=")([^"]+)"/i.exec(tag)?.[1] || "";
  const rawUrls = [];
  if (src) rawUrls.push(src);
  for (const part of srcset.split(",")) {
    const url = part.trim().split(/\s+/)[0];
    if (url) rawUrls.push(url);
  }
  for (const raw of rawUrls) {
    const decoded = decodeEntities(raw);
    const next = /\/_next\/image\?[^"]*url=([^&"]+)/.exec(decoded);
    const target = next ? decodeURIComponent(next[1]) : decoded;
    if (/\.avif($|\?)/i.test(target) || /\.svg($|\?)/i.test(target) || /\.gif($|\?)/i.test(target)) continue;
    const absolute = absolutize(target, base);
    if (absolute && !/logo|favicon|icon|sprite|banner|placeholder|wordmark|og-image|ogimage|emoji/i.test(absolute)) {
      return absolute;
    }
  }
  return "";
}

function plausibleName(name) {
  const cleaned = cleanName(name);
  if (!cleaned || cleaned.length < 3 || cleaned.length > 60) return false;
  if (/\d|@|https?:|<|>/.test(cleaned)) return false;
  if (/^(logo|icon|speaker|speakers|home|image|photo|headshot|bitcoin|switch lang|mascot)$/i.test(cleaned)) return false;
  const tokens = normName(cleaned).split(" ").filter(Boolean);
  return tokens.length >= 1 && tokens.length <= 5;
}

function buildIndex(speakers) {
  const exact = new Map();
  const loose = new Map();
  function add(map, key, speaker) {
    if (!key) return;
    if (!map.has(key)) map.set(key, speaker);
    else if (map.get(key)?.name !== speaker.name) map.set(key, null);
  }
  for (const speaker of speakers) {
    add(exact, normName(speaker.name), speaker);
    add(loose, withoutMiddleInitials(speaker.name), speaker);
  }
  return function match(raw) {
    const name = cleanName(String(raw).split(",")[0]);
    if (!plausibleName(name)) return null;
    const direct = exact.get(normName(name));
    if (direct) return direct;
    const looseHit = loose.get(withoutMiddleInitials(name));
    if (looseHit) return looseHit;
    return null;
  };
}

async function fetchText(url) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return { text: await response.text(), finalUrl: response.url };
}

function parseSovereign(html, base) {
  const found = [];
  for (const match of html.matchAll(/<img class="speaker__photo" src="([^"]+)" alt="([^"]+)"/g)) {
    found.push({ name: match[2], imageUrl: absolutize(match[1], base) });
  }
  return found;
}

function parsePrague(html) {
  const found = [];
  for (const match of html.matchAll(/<a class="card-spk[\s\S]*?<\/a>/g)) {
    const card = match[0];
    const name = /class="card-spk-name[^"]*"[^>]*>([^<]+)/.exec(card)?.[1];
    const imageUrl = extractImageUrl(card, "https://btcprague.com/");
    if (name && imageUrl) found.push({ name, imageUrl });
  }
  return found;
}

function parsePlanb(html) {
  const found = [];
  const parts = html.split('class="qodef-e qodef-grid-item"').slice(1);
  for (const part of parts) {
    const name = /class="qodef-e-title"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/.exec(part)?.[1];
    const imageUrl = extractImageUrl(part.slice(0, 2500), "https://planb.sv/");
    if (name && imageUrl) found.push({ name, imageUrl });
  }
  return found;
}

function parseNaples(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  const data = JSON.parse(text.slice(start, end + 1));
  const rows = data.editions?.[0]?.speakers || [];
  return rows
    .map((row) => ({
      name: row[0],
      imageUrl: absolutize(row[2], "https://bitcoinday.io/"),
    }))
    .filter((row) => row.imageUrl && !/\/logos?\//i.test(row.imageUrl));
}

function parseHelsinki(text) {
  const data = JSON.parse(text);
  return (data.speakers || [])
    .filter((speaker) => speaker.name && speaker.headshot)
    .map((speaker) => ({
      name: speaker.name,
      imageUrl: absolutize(speaker.headshot.split("?")[0], "https://agenda.btchel.com/"),
    }));
}

function parsePlusplus(html) {
  const found = [];
  for (const match of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = match[0];
    const src = /src="(https:\/\/btcpp\.nyc3\.digitaloceanspaces\.com\/speakers\/[^"]+)"/.exec(tag)?.[1];
    const title = /title="([^"]+)"/.exec(tag)?.[1];
    if (!src || !title || /\.avif($|\?)/i.test(src)) continue;
    found.push({ name: title, imageUrl: src });
  }
  return found;
}

function parseAdopting(html, base) {
  const found = [];
  for (const match of html.matchAll(/<a\b[^>]*class="[^"]*collection-item[\s\S]*?<\/a>/g)) {
    const card = match[0];
    const name = /speaker-name">([^<]+)/.exec(card)?.[1];
    const imageUrl = extractImageUrl(card, base);
    if (name && imageUrl) found.push({ name, imageUrl });
  }
  return found;
}

function parseSwiss(html) {
  const found = [];
  for (const match of html.matchAll(/data-layzr="(https:[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"[\s\S]{0,500}?<span class="name">([^<]+)<\/span>/g)) {
    found.push({ name: match[2], imageUrl: match[1] });
  }
  return found;
}

function parseHeadingPhoto(html, base) {
  const found = [];
  for (const match of html.matchAll(/data-src="(https:[^"]+\.(?:jpg|jpeg|png|webp))"/g)) {
    const imageUrl = match[1];
    if (/logo|favicon|icon|og|pill|banner|flag|sprite/i.test(imageUrl)) continue;
    const after = html.slice(match.index, match.index + 2800);
    const heading = /<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/i.exec(after)?.[1];
    if (heading) found.push({ name: heading, imageUrl: absolutize(imageUrl, base) });
  }
  return found;
}

function parseWomen(html) {
  const found = [];
  for (const match of html.matchAll(/src="(https:\/\/womenofbitcoin\.io\/wp-content\/uploads\/[^"]*speaker_[^"]+\.(?:jpg|jpeg|png|webp))"/g)) {
    const after = html.slice(match.index, match.index + 2200);
    const heading = /elementor-heading-title[^>]*>([\s\S]*?)</i.exec(after)?.[1];
    if (heading) found.push({ name: heading, imageUrl: match[1] });
  }
  return found;
}

function parseImgAlt(html, base) {
  const found = [];
  const blocked = /^(ledn|bitcoin 20\d\d|bitcoin amsterdam|bitcoin expo mascot|mit bitcoin club|bitcoin bay|intelligence disrupt|mining disrupt)$/i;
  for (const match of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = match[0];
    const alt = /alt="([^"]*)"/.exec(tag)?.[1] || "";
    if (!alt || blocked.test(cleanName(alt))) continue;
    const imageUrl = extractImageUrl(tag, base);
    if (imageUrl) found.push({ name: alt, imageUrl });
  }
  return found;
}

function parseAmsterdam(html) {
  const found = [];
  for (const match of html.matchAll(/<button\b[^>]*aria-label="View details for ([^"]+)"[\s\S]*?<\/button>/g)) {
    const imageUrl = extractImageUrl(match[0], "https://www.bitcoin.amsterdam/");
    if (imageUrl && /\/speakers\//.test(imageUrl)) found.push({ name: match[1].split(",")[0], imageUrl });
  }
  return found;
}

function parseSource(kind, html, base) {
  if (kind === "sovereign") return parseSovereign(html, base);
  if (kind === "prague") return parsePrague(html);
  if (kind === "planb") return parsePlanb(html);
  if (kind === "naples") return parseNaples(html);
  if (kind === "helsinki") return parseHelsinki(html);
  if (kind === "plusplus") return parsePlusplus(html);
  if (kind === "adopting") return parseAdopting(html, base);
  if (kind === "swiss") return parseSwiss(html);
  if (kind === "heading-photo") return parseHeadingPhoto(html, base);
  if (kind === "women") return parseWomen(html);
  if (kind === "amsterdam") return parseAmsterdam(html);
  return parseImgAlt(html, base);
}

function magicOk(buf) {
  if (buf.length < 16) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return true;
  return false;
}

async function probe(file) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", "stream=width,height,codec_name",
    "-of", "json",
    file,
  ]);
  const stream = JSON.parse(stdout).streams?.[0];
  if (!stream?.width || !stream?.height) return null;
  return { width: Number(stream.width), height: Number(stream.height), codec: stream.codec_name || "" };
}

async function downloadVerified(url, dest) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": UA, accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5" },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const type = response.headers.get("content-type") || "";
  if (/text\/html|image\/svg|application\/json/i.test(type)) throw new Error(`not an image (${type})`);
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length < 1200 || buf.length > 12_000_000) throw new Error(`unexpected size ${buf.length}`);
  if (!magicOk(buf)) throw new Error("invalid image bytes");
  const raw = `${dest}.src`;
  await writeFile(raw, buf);
  const info = await probe(raw);
  if (!info) throw new Error("ffprobe failed");
  if (!["mjpeg", "png", "webp", "jpeg"].includes(info.codec)) throw new Error(`codec ${info.codec}`);
  const shortSide = Math.min(info.width, info.height);
  if (shortSide < 96) throw new Error(`too small ${info.width}x${info.height}`);
  const ratio = info.width / info.height;
  if (ratio > 1.35 || ratio < 0.35) throw new Error(`not a portrait ${info.width}x${info.height}`);
  const side = Math.min(SIDE, info.width, info.height);
  await execFileAsync("ffmpeg", [
    "-y",
    "-i", raw,
    "-vf", `scale=${side}:${side}:force_original_aspect_ratio=increase,crop=${side}:${side}:(in_w-${side})/2:0`,
    "-frames:v", "1",
    "-an",
    "-c:v", "libwebp",
    "-quality", "76",
    dest,
  ], { timeout: 20000 });
  await rm(raw, { force: true });
  const out = await readFile(dest);
  if (!magicOk(out) || out.length < 800) throw new Error("webp output invalid");
  const cropped = await probe(dest);
  if (!cropped || cropped.width < 96 || cropped.height < 96 || cropped.codec !== "webp") {
    throw new Error("webp probe failed");
  }
}

async function mapPool(items, limit, worker) {
  const queue = items.slice();
  const runners = Array.from({ length: limit }, async () => {
    while (queue.length) await worker(queue.shift());
  });
  await Promise.all(runners);
}

async function main() {
  const speakers = JSON.parse(await readFile(resolve(root, "src/data/speakers.json"), "utf8"));
  const match = buildIndex(speakers);
  const bySpeaker = new Map();
  const sourceStats = [];

  for (const [rank, source] of SOURCES.entries()) {
    let found = [];
    try {
      const { text, finalUrl } = await fetchText(source.url);
      found = parseSource(source.parse, text, finalUrl).filter((item) => item.imageUrl);
    } catch (error) {
      console.log(`FAIL ${source.label}: ${error.message}`);
      sourceStats.push({ ...source, parsed: 0, matched: 0, error: error.message });
      continue;
    }
    let matched = 0;
    for (const item of found) {
      const speaker = match(item.name);
      if (!speaker) continue;
      matched += 1;
      const list = bySpeaker.get(speaker.name) || [];
      list.push({
        speaker,
        imageUrl: item.imageUrl,
        pageUrl: source.url,
        conference: source.label,
        date: source.date,
        rank,
      });
      bySpeaker.set(speaker.name, list);
    }
    sourceStats.push({ ...source, parsed: found.length, matched });
    console.log(`${source.label}: parsed ${found.length}, matched ${matched}`);
  }

  await mkdir(imageDir, { recursive: true });
  const mapping = {};
  const usedSlugs = new Set();
  let rejected = 0;
  const savedByConference = new Map();
  const jobs = [];

  for (const candidates of bySpeaker.values()) {
    candidates.sort((a, b) => b.date.localeCompare(a.date) || a.rank - b.rank);
    const seen = new Set();
    const unique = candidates.filter((item) => {
      if (seen.has(item.imageUrl)) return false;
      seen.add(item.imageUrl);
      return true;
    });
    const base = speakerSlug(unique[0].speaker.name);
    let slug = base;
    let n = 2;
    while (usedSlugs.has(slug)) {
      slug = `${base}-${n}`;
      n += 1;
    }
    if (BLOCKED_SLUGS.has(base)) continue;
    usedSlugs.add(slug);
    jobs.push({ slug, candidates: unique });
  }

  let saved = 0;
  await mapPool(jobs, 6, async (job) => {
    const dest = resolve(imageDir, `${job.slug}.webp`);
    for (const candidate of job.candidates) {
      try {
        await downloadVerified(candidate.imageUrl, dest);
        mapping[job.slug] = {
          name: candidate.speaker.name,
          image: `/images/speakers/${job.slug}.webp`,
          source: candidate.imageUrl,
          conference: candidate.conference,
          conferenceDate: candidate.date,
        };
        saved += 1;
        savedByConference.set(candidate.conference, (savedByConference.get(candidate.conference) || 0) + 1);
        if (saved % 25 === 0) console.log(`saved ${saved}`);
        return;
      } catch (error) {
        rejected += 1;
        console.log(`skip ${candidate.speaker.name}: ${error.message}`);
        await rm(dest, { force: true });
        await rm(`${dest}.src`, { force: true });
      }
    }
  });

  const ordered = Object.fromEntries(Object.entries(mapping).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(mappingPath, `${JSON.stringify(ordered, null, 2)}\n`);
  const keep = new Set(Object.values(ordered).map((entry) => entry.image.split("/").pop()));
  for (const file of await readdir(imageDir)) {
    if (!keep.has(file)) await rm(resolve(imageDir, file), { force: true });
  }

  const total = speakers.length;
  console.log("\nHeadshot report");
  console.log(`Verified headshots: ${saved}`);
  console.log(`Monogram fallbacks: ${total - saved}`);
  console.log(`Rejected downloads: ${rejected}`);
  console.log("Chosen conference sites:");
  for (const [label, count] of [...savedByConference.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${count}\t${label}`);
  }
  if (!saved) {
    console.error("No headshots verified.");
    process.exit(1);
  }
}

if (process.env.HEADSHOT_IMPORT !== "1") {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

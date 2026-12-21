#!/usr/bin/env node
/**
 * Browser-rendered headshot pass.
 *
 * Builds on src/data/speaker-headshots.json and public/images/speakers/.
 * Uses Playwright to scroll conference speaker pages so lazy images,
 * data-src/srcset, CSS background-image, and JS/CMS cards actually load.
 *
 * Does not modify src/data/conferences.json or src/data/ads.json.
 * Never fabricates or AI-generates faces.
 *
 *   node scripts/fetch-speaker-headshots-browser.mjs
 */
import { execFile } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { chromium } from "playwright";

const execFileAsync = promisify(execFile);
const root = resolve(new URL("..", import.meta.url).pathname);
const imageDir = resolve(root, "public/images/speakers");
const mappingPath = resolve(root, "src/data/speaker-headshots.json");
const SIDE = 220;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const BLOCKED_SLUGS = new Set([
  "bitcoin-mechanic",
  "bootoshi-b",
  "calle",
  "conduition",
  "floppy",
  "fractalencrypt",
  "jesse",
  "openmike",
  "rational-root",
  "rockstar-dev",
  "spacebear",
  "stutxo",
  "subterranean",
  "super-testnet",
]);

const SOURCES = [
  { id: "naples-2027", label: "Bitcoin Day Naples 2027", date: "2027-01-16", urls: ["https://bitcoinday.io/", "https://bitcoinday.io/#speakers"] },
  { id: "sovereign-2027", label: "The Sovereign Summit 2027", date: "2027-02-04", urls: ["https://thesovereignsummit.com/"] },
  { id: "bitblockboom-2027", label: "BitBlockBoom 2027", date: "2027-04-01", urls: ["https://bitblockboom.com/"] },
  { id: "planb-sv-2027", label: "Plan ₿ Forum El Salvador 2027", date: "2027-01-29", urls: ["https://planb.sv/confirmed-speakers-2027/", "https://planb.sv/"] },
  { id: "max-stacy-2027", label: "Max & Stacy Golf Invitational 2027", date: "2027-01-11", urls: ["https://bitcoingolfinvitational.com/"] },
  { id: "strategy-2027", label: "Strategy World 2027", date: "2027-03-29", urls: ["https://www.strategy.com/world27", "https://www.strategy.com/world27/register", "https://www.strategysoftware.com/world26"] },
  { id: "investor-2027", label: "AI x Bitcoin Investor Week 2027", date: "2027-02-22", urls: ["https://aibitcoinweek.com/", "https://www.bitcoininvestorweek.com/"] },
  { id: "adopting-arnhem-2027", label: "Adopting Bitcoin Arnhem 2027", date: "2027-05-28", urls: ["https://nl27.adoptingbitcoin.org/", "https://nl27.adoptingbitcoin.org/speakers"] },
  { id: "adopting-za-2026", label: "Adopting Bitcoin Cape Town 2026", date: "2026-01-30", urls: ["https://za26.adoptingbitcoin.org/"] },
  { id: "prague-2027", label: "BTC Prague", date: "2027-05-06", urls: ["https://btcprague.com/speakers/"] },
  { id: "mining-2027", label: "Mining Disrupt 2027", date: "2027-03-22", urls: ["https://miningdisrupt.com/speakers", "https://miningdisrupt.com/"] },
  { id: "mining-2026", label: "Mining Disrupt 2026", date: "2026-07-21", urls: ["https://miningdisrupt.com/speakers"] },
  { id: "tabconf-2026", label: "TABConf 2026", date: "2026-10-12", urls: ["https://tabconf.com/", "https://8.tabconf.com/", "https://8.tabconf.com/schedule"] },
  { id: "oslo-2026", label: "Oslo Freedom Forum", date: "2026-06-01", urls: ["https://oslofreedomforum.com/speakers", "https://oslofreedomforum.com/"] },
  { id: "filmfest-2027", label: "Bitcoin FilmFest 2027", date: "2027-06-24", urls: ["https://bitcoinfilmfest.com/27/", "https://bitcoinfilmfest.com/"] },
  { id: "pacific", label: "Pacific Bitcoin", date: "2026-10-01", urls: ["https://www.pacificbitcoin.com/", "https://pacificbitcoin.com/"] },
  { id: "bitcoin-2027", label: "Bitcoin 2027", date: "2027-07-15", urls: ["https://conference.b.tc/speakers"] },
  { id: "amsterdam", label: "Bitcoin Amsterdam", date: "2026-11-05", urls: ["https://www.bitcoin.amsterdam/speakers"] },
  { id: "planb-sv-2026", label: "Plan ₿ Forum El Salvador 2026", date: "2026-01-30", urls: ["https://planb.sv/"] },
  { id: "bitblockboom-2026", label: "BitBlockBoom 2026", date: "2026-04-09", urls: ["https://bitblockboom.com/"] },
  { id: "naples-2026", label: "Bitcoin Day Naples 2026", date: "2026-01-17", urls: ["https://bitcoinday.io/naples26"] },
  { id: "swiss-2026", label: "Swiss Bitcoin Conference 2026", date: "2026-04-23", urls: ["https://swiss-bitcoin-conference.com/"] },
  { id: "helsinki-2026", label: "Bitcoin Helsinki 2026", date: "2026-09-25", urls: ["https://btchel.com/", "https://agenda.btchel.com/"] },
  { id: "lugano-2026", label: "Lugano Plan ₿ Forum 2026", date: "2026-10-23", urls: ["https://planb.lugano.ch/planb-forum/speakers2026/"] },
  { id: "mit-2026", label: "MIT Bitcoin Expo 2026", date: "2026-04-11", urls: ["https://mitbitcoinexpo.org/speakers"] },
  { id: "women-2026", label: "Women of Bitcoin Summit", date: "2026-03-04", urls: ["https://womenofbitcoin.io/"] },
  { id: "mad-2026", label: "Mad Bitcoin Summit 2026", date: "2026-05-09", urls: ["https://madbitcoinsummit.com/"] },
  { id: "freedom-tech-2026", label: "Freedom Tech Summit 2026", date: "2026-06-10", urls: ["https://freedomtechsummit.com/"] },
  { id: "midwest-2026", label: "Midwest Bitcoin Summit 2026", date: "2026-09-23", urls: ["https://midwestbtc.com/", "https://www.midwestbtc.com/"] },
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

function stripNicknames(value) {
  return String(value || "")
    .replace(/["“”][^"“”]+["“”]/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\baka\b.*$/i, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanName(value) {
  return stripNicknames(decodeEntities(value))
    .replace(/\s+headshot$/i, "")
    .replace(/^(speaker|panelist|mainstage)\s*[:\-–]\s*/i, "")
    .replace(/\s+[\-–—]\s+.*$/, "")
    .replace(/^(dr|mr|mrs|ms|prof|sen|sir)\.?\s+/i, "")
    .replace(/,?\s+(ph\.?d\.?|m\.?d\.?|cpa)$/i, "")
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

function identityKey(value) {
  return withoutMiddleInitials(value);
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

function plausibleName(name) {
  const cleaned = cleanName(name);
  if (!cleaned || cleaned.length < 3 || cleaned.length > 70) return false;
  if (/\d|@|https?:|<|>/.test(cleaned)) return false;
  if (/^(logo|icon|speaker|speakers|home|image|photo|headshot|bitcoin|switch lang|mascot|past speaker|venue photo)/i.test(cleaned)) return false;
  const tokens = normName(cleaned).split(" ").filter(Boolean);
  return tokens.length >= 1 && tokens.length <= 6;
}

function looksLikeImageUrl(url) {
  if (!url || url.startsWith("data:")) return false;
  if (/\.svg($|\?)|\.gif($|\?)|\.ico($|\?)/i.test(url)) return false;
  if (/logo|favicon|icon|sprite|banner|placeholder|wordmark|og-image|ogimage|emoji|flag|press-|cnbc|bloomberg|forbes/i.test(url)) return false;
  return true;
}

function upgradeImageUrl(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (/squarespace-cdn\.com$/i.test(parsed.hostname) || /squarespace-cdn\.com$/i.test(parsed.host)) {
      parsed.searchParams.set("format", "1000w");
      return parsed.href;
    }
    if (/wixstatic\.com$/i.test(parsed.hostname) && /\/v1\/fill\//.test(parsed.pathname)) {
      return url.replace(/\/v1\/fill\/[^/]+\//, "/");
    }
    return url;
  } catch {
    return url;
  }
}

function buildIndex(speakers) {
  const byIdentity = new Map();
  function add(key, speaker) {
    if (!key) return;
    const list = byIdentity.get(key) || [];
    if (!list.some((item) => item.name === speaker.name)) list.push(speaker);
    byIdentity.set(key, list);
  }
  for (const speaker of speakers) {
    add(identityKey(speaker.name), speaker);
    add(normName(speaker.name), speaker);
  }
  return function matchAll(raw) {
    const pieces = String(raw || "")
      .split(/\n| \| | · |•/)
      .map((part) => part.trim())
      .filter(Boolean);
    const candidates = [raw, ...pieces];
    for (const candidate of candidates) {
      const name = cleanName(String(candidate).split(",")[0]);
      if (!plausibleName(name) && !plausibleName(candidate)) continue;
      const keys = [identityKey(name), normName(name), identityKey(candidate), normName(candidate)];
      for (const key of keys) {
        const hits = byIdentity.get(key);
        if (hits?.length) return hits;
      }
    }
    return [];
  };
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
  if (ratio > 1.6 || ratio < 0.35) throw new Error(`not a portrait ${info.width}x${info.height}`);
  const side = Math.min(SIDE, info.width, info.height);
  await execFileAsync("ffmpeg", [
    "-y",
    "-i", raw,
    "-vf", `scale=${side}:${side}:force_original_aspect_ratio=increase,crop=${side}:${side}:(in_w-${side})/2:0`,
    "-frames:v", "1",
    "-an",
    "-c:v", "libwebp",
    "-quality", "78",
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

async function autoScroll(page) {
  await page.evaluate(async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const step = Math.max(500, Math.floor(window.innerHeight * 0.85));
    let last = 0;
    for (let i = 0; i < 28; i += 1) {
      window.scrollBy(0, step);
      await delay(180);
      const y = window.scrollY;
      if (y === last && i > 4) break;
      last = y;
    }
    window.scrollTo(0, 0);
    await delay(200);
    for (const img of document.querySelectorAll("img")) {
      img.loading = "eager";
      const dataSrc = img.getAttribute("data-src") || img.getAttribute("data-lazy") || img.getAttribute("data-original") || img.getAttribute("data-layzr");
      if (dataSrc && (!img.getAttribute("src") || img.getAttribute("src").startsWith("data:"))) {
        img.setAttribute("src", dataSrc);
      }
    }
  });
  await page.waitForTimeout(700);
}

async function extractFromPage(page, baseUrl) {
  return page.evaluate((base) => {
    const abs = (url) => {
      if (!url) return "";
      try { return new URL(url, base).href; } catch { return ""; }
    };
    const urlsFromSrcset = (srcset) => String(srcset || "")
      .split(",")
      .map((part) => part.trim().split(/\s+/)[0])
      .filter(Boolean);
    const bgUrls = (value) => {
      const found = [];
      for (const match of String(value || "").matchAll(/url\((['"]?)(.*?)\1\)/gi)) {
        if (match[2]) found.push(match[2]);
      }
      return found;
    };
    const imageUrls = (img) => {
      const urls = [
        img.currentSrc,
        img.getAttribute("src"),
        img.getAttribute("data-src"),
        img.getAttribute("data-lazy"),
        img.getAttribute("data-original"),
        img.getAttribute("data-layzr"),
        img.getAttribute("data-bg"),
        ...urlsFromSrcset(img.getAttribute("srcset")),
        ...urlsFromSrcset(img.getAttribute("data-srcset")),
      ];
      const parent = img.parentElement;
      if (parent) urls.push(...bgUrls(getComputedStyle(parent).backgroundImage));
      urls.push(...bgUrls(getComputedStyle(img).backgroundImage));
      return [...new Set(urls.map(abs).filter(Boolean))];
    };
    const cardName = (el) => {
      if (!el) return "";
      const named = el.querySelector("b, strong, h2, h3, h4, .speaker-name, .name, .card-spk-name, .qodef-e-title, [class*='speaker-name']");
      const text = (named?.textContent || el.getAttribute("aria-label") || "").trim();
      if (text) return text;
      const lines = (el.innerText || "").split("\n").map((line) => line.trim()).filter(Boolean);
      return lines[0] || "";
    };

    const found = [];
    const push = (name, urls, hint) => {
      const imageUrl = urls.find(Boolean);
      if (!name || !imageUrl) return;
      found.push({ name, imageUrl, hint, urls });
    };

    for (const img of document.querySelectorAll("img")) {
      const urls = imageUrls(img);
      const card = img.closest("li, article, figure, a, button, .speaker, .sp, [class*='speaker'], [class*='Speaker'], .qodef-grid-item, .card-spk") || img.parentElement;
      const name = img.getAttribute("alt") || img.getAttribute("title") || cardName(card);
      push(name, urls, "img");
    }

    for (const el of document.querySelectorAll("[style*='background'], [class*='speaker'], [class*='portrait'], [class*='headshot'], [class*='photo']")) {
      const urls = bgUrls(getComputedStyle(el).backgroundImage).map(abs);
      if (!urls.length) continue;
      const card = el.closest("li, article, figure, a, button, .speaker, [class*='speaker']") || el;
      push(cardName(card) || el.getAttribute("aria-label") || "", urls, "bg");
    }

    const jsonBlobs = [];
    for (const script of document.querySelectorAll("script")) {
      const text = script.textContent || "";
      if (text.length > 40 && /speaker/i.test(text) && (text.includes("{") || text.includes("["))) {
        jsonBlobs.push(text.slice(0, 200000));
      }
    }
    return { found, jsonBlobs, title: document.title };
  }, baseUrl);
}

function parseJsonSpeakers(text, base) {
  const found = [];
  const visit = (node) => {
    if (!node) return;
    if (Array.isArray(node)) {
      if (node.length >= 2 && typeof node[0] === "string" && typeof node[2] === "string" && /\.(jpg|jpeg|png|webp)/i.test(node[2])) {
        found.push({ name: node[0], imageUrl: node[2] });
      }
      node.forEach(visit);
      return;
    }
    if (typeof node !== "object") return;
    const name = node.name || node.fullName || node.speaker || node.title;
    const image = node.image || node.photo || node.headshot || node.portrait || node.img || node.picture || node.avatar;
    if (typeof name === "string" && typeof image === "string") found.push({ name, imageUrl: image });
    for (const value of Object.values(node)) visit(value);
  };
  const starts = [];
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  if (firstObj >= 0) starts.push(firstObj);
  if (firstArr >= 0) starts.push(firstArr);
  for (const start of starts) {
    try {
      visit(JSON.parse(text.slice(start)));
      break;
    } catch {
      // Some CMS payloads wrap JSON in JS assignments.
    }
  }
  return found.map((item) => {
    try {
      return { name: item.name, imageUrl: new URL(item.imageUrl, base).href };
    } catch {
      return item;
    }
  });
}

async function fetchBitcoinDayJson() {
  try {
    const response = await fetch("https://bitcoinday.io/api/content.js", {
      headers: { "user-agent": UA, accept: "*/*" },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return [];
    const text = await response.text();
    return parseJsonSpeakers(text, "https://bitcoinday.io/");
  } catch {
    return [];
  }
}

async function collectSource(browser, source) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, userAgent: UA });
  const networkJson = [];
  page.on("response", async (response) => {
    const type = response.headers()["content-type"] || "";
    const url = response.url();
    if (!/json|javascript/i.test(type) && !/speaker|content\.js|\.json/i.test(url)) return;
    try {
      const text = await response.text();
      if (text && text.length < 2_000_000) networkJson.push({ url, text });
    } catch {
      // Ignore opaque responses.
    }
  });

  const extracted = [];
  for (const url of source.urls) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });
      await page.waitForTimeout(1600);
      await autoScroll(page);
      await page.waitForTimeout(800);
      const { found, jsonBlobs } = await extractFromPage(page, page.url());
      extracted.push(...found);
      for (const blob of jsonBlobs) extracted.push(...parseJsonSpeakers(blob, page.url()));
    } catch (error) {
      console.log(`  skip ${url}: ${error.message.split("\n")[0]}`);
    }
  }
  for (const item of networkJson) extracted.push(...parseJsonSpeakers(item.text, item.url));
  await page.close();

  const unique = [];
  const seen = new Set();
  for (const item of extracted) {
    const imageUrl = upgradeImageUrl(item.imageUrl);
    if (!looksLikeImageUrl(imageUrl)) continue;
    const key = `${normName(item.name)}|${imageUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ name: item.name, imageUrl });
  }
  return unique;
}

function shouldReplace(existing, candidateDate) {
  if (!existing) return true;
  const current = existing.conferenceDate || "";
  if (!current) return true;
  if (candidateDate > current) return true;
  if (candidateDate.slice(0, 4) === "2027" && current.slice(0, 4) < "2027") return true;
  return false;
}

async function main() {
  const speakers = JSON.parse(await readFile(resolve(root, "src/data/speakers.json"), "utf8"));
  const existing = JSON.parse(await readFile(mappingPath, "utf8"));
  const matchAll = buildIndex(speakers);
  const byIdentity = new Map();

  const browser = await chromium.launch({ headless: true });
  const sourceStats = [];

  const naplesJson = await fetchBitcoinDayJson();
  if (naplesJson.length) {
    console.log(`Bitcoin Day JSON: parsed ${naplesJson.length}`);
  }

  for (const source of SOURCES) {
    process.stdout.write(`${source.label} ... `);
    let found = [];
    try {
      found = await collectSource(browser, source);
      if (source.id === "naples-2027") found.push(...naplesJson.map((item) => ({ ...item, imageUrl: upgradeImageUrl(new URL(item.imageUrl, "https://bitcoinday.io/").href) })));
    } catch (error) {
      console.log(`FAIL ${error.message}`);
      sourceStats.push({ ...source, parsed: 0, matched: 0, error: error.message });
      continue;
    }
    let matched = 0;
    for (const item of found) {
      const hits = matchAll(item.name);
      if (!hits.length) continue;
      matched += 1;
      for (const speaker of hits) {
        const key = identityKey(speaker.name);
        const list = byIdentity.get(key) || [];
        list.push({
          speaker,
          speakers: hits,
          imageUrl: item.imageUrl,
          conference: source.label,
          date: source.date,
        });
        byIdentity.set(key, list);
      }
    }
    sourceStats.push({ ...source, parsed: found.length, matched });
    console.log(`parsed ${found.length}, matched ${matched}`);
  }
  await browser.close();

  await mkdir(imageDir, { recursive: true });
  const mapping = { ...existing };
  let added = 0;
  let updated = 0;
  let rejected = 0;
  const savedByConference = new Map();

  for (const [identity, candidates] of byIdentity.entries()) {
    const group = [];
    const seenSpeaker = new Set();
    for (const candidate of candidates) {
      for (const speaker of candidate.speakers) {
        if (!seenSpeaker.has(speaker.name)) {
          seenSpeaker.add(speaker.name);
          group.push(speaker);
        }
      }
    }
    const ordered = candidates
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
    const unique = [];
    const seenUrl = new Set();
    for (const candidate of ordered) {
      if (seenUrl.has(candidate.imageUrl)) continue;
      seenUrl.add(candidate.imageUrl);
      unique.push(candidate);
    }

    const needing = group.filter((speaker) => {
      const slug = speakerSlug(speaker.name);
      if (BLOCKED_SLUGS.has(slug) || BLOCKED_SLUGS.has(identity.replace(/\s+/g, "-"))) return false;
      return shouldReplace(mapping[slug], unique[0]?.date || "");
    });
    if (!needing.length) continue;

    let savedFile = "";
    let chosen = null;
    for (const candidate of unique) {
      const tmp = resolve(imageDir, `_tmp-${identity.replace(/\s+/g, "-") || "speaker"}.webp`);
      try {
        await downloadVerified(candidate.imageUrl, tmp);
        savedFile = tmp;
        chosen = candidate;
        break;
      } catch (error) {
        rejected += 1;
        console.log(`skip ${candidate.speakers[0]?.name || identity}: ${error.message}`);
        await rm(tmp, { force: true });
        await rm(`${tmp}.src`, { force: true });
      }
    }
    if (!savedFile || !chosen) continue;

    for (const speaker of needing) {
      const slug = speakerSlug(speaker.name);
      const dest = resolve(imageDir, `${slug}.webp`);
      await copyFile(savedFile, dest);
      const wasPresent = Boolean(mapping[slug]);
      mapping[slug] = {
        name: speaker.name,
        image: `/images/speakers/${slug}.webp`,
        source: chosen.imageUrl,
        conference: chosen.conference,
        conferenceDate: chosen.date,
      };
      if (wasPresent) updated += 1;
      else added += 1;
      savedByConference.set(chosen.conference, (savedByConference.get(chosen.conference) || 0) + 1);
    }
    await rm(savedFile, { force: true });
  }

  // Share an existing verified portrait across honorific / credential aliases
  // such as "Dr. Shawn Baker" ↔ "Shawn Baker MD" when the page slug differs.
  const byIdentityExisting = new Map();
  for (const speaker of speakers) {
    const key = identityKey(speaker.name);
    const list = byIdentityExisting.get(key) || [];
    list.push(speaker);
    byIdentityExisting.set(key, list);
  }
  for (const group of byIdentityExisting.values()) {
    if (group.length < 2) continue;
    const donor = group
      .map((speaker) => mapping[speakerSlug(speaker.name)])
      .filter(Boolean)
      .sort((a, b) => String(b.conferenceDate).localeCompare(String(a.conferenceDate)))[0];
    if (!donor) continue;
    const donorFile = resolve(root, "public", donor.image.replace(/^\//, ""));
    for (const speaker of group) {
      const slug = speakerSlug(speaker.name);
      if (mapping[slug] || BLOCKED_SLUGS.has(slug)) continue;
      const dest = resolve(imageDir, `${slug}.webp`);
      try {
        await copyFile(donorFile, dest);
        mapping[slug] = {
          name: speaker.name,
          image: `/images/speakers/${slug}.webp`,
          source: donor.source,
          conference: donor.conference,
          conferenceDate: donor.conferenceDate,
        };
        added += 1;
      } catch (error) {
        console.log(`alias skip ${speaker.name}: ${error.message}`);
      }
    }
  }

  const ordered = Object.fromEntries(Object.entries(mapping).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(mappingPath, `${JSON.stringify(ordered, null, 2)}\n`);

  const total = Object.keys(ordered).length;
  console.log("\nBrowser headshot report");
  console.log(`Newly added headshots: ${added}`);
  console.log(`Updated headshots: ${updated}`);
  console.log(`Rejected downloads: ${rejected}`);
  console.log(`Total mapped headshots: ${total}`);
  console.log("Saved from conference sites:");
  for (const [label, count] of [...savedByConference.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${count}\t${label}`);
  }
  for (const name of ["Eddy Chaltiel", "Dr. Shawn Baker", "Neil Jacobs"]) {
    const slug = speakerSlug(name);
    const entry = ordered[slug];
    console.log(`${name}: ${entry ? `${entry.image} from ${entry.conference}` : "MISSING"}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

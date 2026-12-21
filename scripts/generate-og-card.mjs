#!/usr/bin/env node
/**
 * Render the default 1200×630 Open Graph card from scripts/og-card.html.
 *
 * Usage: node scripts/generate-og-card.mjs
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const templatePath = resolve(root, "scripts/og-card.html");
const fontDir = resolve(root, "scripts/fonts");
const outDir = resolve(root, "public");
const workDir = resolve(root, ".og-card-build");
const htmlOut = resolve(workDir, "og-card.html");
const png2x = resolve(workDir, "og-card-2x.png");
const jpgV2 = resolve(outDir, "og-proof-of-conference-v2.jpg");
const jpgLegacy = resolve(outDir, "og-proof-of-conference.jpg");

const FONT_SOURCES = {
  "fraunces-latin.woff2":
    "https://fonts.gstatic.com/s/fraunces/v40/6NU78FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0KxC9TeA.woff2",
  "plus-jakarta-sans-latin.woff2":
    "https://fonts.gstatic.com/s/plusjakartasans/v12/LDIoaomQNQcsA88c7O9yZ4KMCoOg4Ko20yw.woff2",
};

function listedSpeakers(speakers = []) {
  return speakers.filter((name) => {
    const value = String(name || "").trim();
    return value && !/^coming soon\.?\.?\.?$/i.test(value);
  });
}

function loadStats() {
  const current = JSON.parse(readFileSync(resolve(root, "src/data/conferences.json"), "utf8"));
  const historicalRaw = JSON.parse(readFileSync(resolve(root, "src/data/historical-conferences.json"), "utf8"));
  const currentSlugs = new Set(current.map((conf) => conf.slug));
  const historical = historicalRaw.filter((conf) => !currentSlugs.has(conf.slug));
  const historicalSlugs = new Set(historical.map((conf) => conf.slug));
  const listed = [...current, ...historical].filter((conf) => conf.active && !conf.hideFromDirectory);
  const todayMatch = readFileSync(resolve(root, "src/lib/conferences.ts"), "utf8").match(/export const TODAY = "([^"]+)"/);
  const today = todayMatch?.[1] || new Date().toISOString().slice(0, 10);
  const upcoming = listed.filter((conf) => {
    if (historicalSlugs.has(conf.slug)) return false;
    if (!conf.endDate && !conf.startDate) return true;
    return (conf.endDate || conf.startDate || "") >= today;
  });
  const years = [...new Set(listed.map((conf) => (conf.startDate || "").slice(0, 4)).filter(Boolean))].sort();
  const upcomingYears = [...new Set(upcoming.map((conf) => (conf.startDate || conf.endDate || "").slice(0, 4)).filter(Boolean))].sort();
  const speakers = new Set(listed.flatMap((conf) => listedSpeakers(conf.speakers))).size;
  const upcomingLabel =
    upcomingYears.length === 1 ? `Upcoming ${upcomingYears[0]} events` : "Upcoming events";
  return {
    upcomingCount: String(upcoming.length),
    upcomingLabel,
    archiveRange: years.length ? `${years[0]}–${years[years.length - 1]}` : "2011–2027",
    speakerCount: speakers.toLocaleString("en-US"),
  };
}

async function ensureFonts() {
  mkdirSync(fontDir, { recursive: true });
  for (const [filename, url] of Object.entries(FONT_SOURCES)) {
    const dest = resolve(fontDir, filename);
    if (existsSync(dest)) continue;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download ${filename}: ${response.status} ${response.statusText}`);
    }
    writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
  }
}

function fillTemplate(stats) {
  const html = readFileSync(templatePath, "utf8")
    .replaceAll("{{UPCOMING_COUNT}}", stats.upcomingCount)
    .replaceAll("{{UPCOMING_LABEL}}", stats.upcomingLabel)
    .replaceAll("{{ARCHIVE_RANGE}}", stats.archiveRange)
    .replaceAll("{{SPEAKER_COUNT}}", stats.speakerCount)
    .replaceAll('url("./fonts/', `url("${pathToFileURL(fontDir).href}/`)
    .replaceAll('src="../public/poc-logo-option2-transparent.png"', `src="${pathToFileURL(resolve(root, "public/poc-logo-option2-transparent.png")).href}"`);
  mkdirSync(workDir, { recursive: true });
  writeFileSync(htmlOut, html);
}

function downsampleToJpeg() {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      png2x,
      "-vf",
      "scale=1200:630:flags=lanczos+accurate_rnd+full_chroma_int",
      "-q:v",
      "2",
      jpgV2,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed:\n${result.stderr || result.stdout}`);
  }
  copyFileSync(jpgV2, jpgLegacy);
}

async function render() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--font-render-hinting=none", "--disable-lcd-text"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
    });
    await page.goto(pathToFileURL(htmlOut).href, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.waitForTimeout(150);
    await page.screenshot({
      path: png2x,
      type: "png",
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  } finally {
    await browser.close();
  }
}

const stats = loadStats();
await ensureFonts();
fillTemplate(stats);
await render();
downsampleToJpeg();
console.log(
  JSON.stringify(
    {
      wrote: [jpgV2, jpgLegacy],
      size: "1200x630",
      stats,
    },
    null,
    2,
  ),
);

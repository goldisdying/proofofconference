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
const jpgV3 = resolve(outDir, "og-proof-of-conference-v3.jpg");
const jpgLegacy = resolve(outDir, "og-proof-of-conference.jpg");
const ticketPath = resolve(root, "public/poc-logo-option2-transparent.png");

const FONT_SOURCES = {
  "fraunces-latin.woff2":
    "https://fonts.gstatic.com/s/fraunces/v40/6NU78FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0KxC9TeA.woff2",
  "plus-jakarta-sans-latin.woff2":
    "https://fonts.gstatic.com/s/plusjakartasans/v12/LDIoaomQNQcsA88c7O9yZ4KMCoOg4Ko20yw.woff2",
};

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

function fillTemplate() {
  const html = readFileSync(templatePath, "utf8")
    .replaceAll('url("./fonts/', `url("${pathToFileURL(fontDir).href}/`)
    .replaceAll(
      'src="../public/poc-logo-option2-transparent.png"',
      `src="${pathToFileURL(ticketPath).href}"`,
    );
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
      jpgV3,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed:\n${result.stderr || result.stdout}`);
  }
  copyFileSync(jpgV3, jpgLegacy);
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

await ensureFonts();
fillTemplate();
await render();
downsampleToJpeg();
console.log(
  JSON.stringify(
    {
      wrote: [jpgV3, jpgLegacy],
      size: "1200x630",
    },
    null,
    2,
  ),
);

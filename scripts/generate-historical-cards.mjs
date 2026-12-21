#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const source = process.argv[2] || "/cursor/stores/bot/poc-historical-2011-2024.json";
const records = JSON.parse(readFileSync(source, "utf8"));
const imageDir = resolve(root, "public/images/conferences");
mkdirSync(imageDir, { recursive: true });

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textWidth(value, fontSize) {
  let width = 0;
  for (const ch of value) {
    if (ch === " ") width += fontSize * 0.32;
    else if ("ilI1'.,:;|!".includes(ch)) width += fontSize * 0.28;
    else if ("mwMW@#%&".includes(ch)) width += fontSize * 0.92;
    else if (ch === ch.toUpperCase() && /[A-Z]/.test(ch)) width += fontSize * 0.72;
    else width += fontSize * 0.56;
  }
  return width;
}

function wrapText(text, maxWidth, fontSize) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, fontSize) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function nameBlock(name) {
  const sizes = [56, 48, 42, 36];
  for (const fontSize of sizes) {
    const lines = wrapText(name, 760, fontSize);
    if (lines.length <= 3) return { fontSize, lines };
  }
  return { fontSize: 32, lines: wrapText(name, 780, 32) };
}

function cardSvg(conf) {
  const year = (conf.startDate || "").slice(0, 4);
  const place = [conf.city, conf.country].filter(Boolean).join(", ");
  const { fontSize, lines } = nameBlock(conf.name);
  const lineHeight = Math.round(fontSize * 1.16);
  const nameY = 292;
  const names = lines.map((line, index) => (
    `<text x="72" y="${nameY + index * lineHeight}" font-family="Georgia, 'Times New Roman', serif" font-size="${fontSize}" fill="#f6f1e8">${esc(line)}</text>`
  )).join("\n  ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675" role="img">
  <title>${esc(conf.name)}</title>
  <defs>
    <radialGradient id="glow" cx="88%" cy="8%" r="65%">
      <stop offset="0%" stop-color="#fd910a" stop-opacity="0.34"/>
      <stop offset="55%" stop-color="#fd910a" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#fd910a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rail" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffb347"/>
      <stop offset="100%" stop-color="#fd910a"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="#090807"/>
  <rect width="1200" height="675" fill="url(#glow)"/>
  <circle cx="1048" cy="168" r="168" fill="none" stroke="#fd910a" stroke-opacity="0.16" stroke-width="18"/>
  <circle cx="1048" cy="168" r="118" fill="none" stroke="#fd910a" stroke-opacity="0.1" stroke-width="2"/>
  <rect x="0" y="0" width="10" height="675" fill="url(#rail)"/>
  <text x="72" y="86" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="3.4" fill="#fd910a">PROOF OF CONFERENCE</text>
  <text x="72" y="118" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" letter-spacing="3.2" fill="#a39b90">HISTORICAL ARCHIVE</text>
  <rect x="72" y="142" width="148" height="3" fill="#fd910a"/>
  <text x="1128" y="196" text-anchor="end" font-family="Georgia, 'Times New Roman', serif" font-size="92" font-style="italic" fill="#fd910a">${esc(year)}</text>
  ${names}
  <rect x="0" y="575" width="1200" height="100" fill="#120f0c"/>
  <rect x="0" y="575" width="1200" height="2" fill="#fd910a" fill-opacity="0.85"/>
  <text x="72" y="622" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="700" fill="#f6f1e8">${esc(place)}</text>
  <text x="72" y="654" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#a39b90">${esc(conf.dateLabel)}</text>
</svg>
`;
}

for (const conf of records) {
  const image = `/images/conferences/${conf.slug}.svg`;
  writeFileSync(resolve(imageDir, `${conf.slug}.svg`), cardSvg(conf));
  conf.image = image;
  conf.imageJpg = null;
}

const jsonPath = resolve(root, "src/data/historical-conferences.json");
writeFileSync(jsonPath, `${JSON.stringify(records, null, 2)}\n`);
console.log(`Wrote ${records.length} historical conferences and card images.`);

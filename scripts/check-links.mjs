#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const dist = resolve("dist");
const htmlFiles = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith(".html")) htmlFiles.push(path);
  }
}
walk(dist);

const missing = [];
const hrefs = new Set();
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  for (const match of html.matchAll(/(?:href|src)=["']([^"']+)["']/g)) {
    hrefs.add(match[1]);
  }
}

for (const href of hrefs) {
  if (!href.startsWith("/") || href.startsWith("//")) continue;
  const clean = href.split("#")[0].split("?")[0];
  if (!clean || clean === "/") continue;
  if (clean === "/api" || clean.startsWith("/api/")) continue;
  const candidates = [
    join(dist, clean),
    join(dist, clean, "index.html"),
    join(dist, `${clean}.html`),
    join(dist, clean.replace(/^\//, "")),
  ];
  if (!candidates.some((path) => existsSync(path))) {
    missing.push(clean);
  }
}

if (missing.length) {
  console.error(`Broken internal links (${missing.length}):`);
  for (const item of [...new Set(missing)].sort()) console.error(`- ${item}`);
  process.exit(1);
}
console.log(`Checked ${htmlFiles.length} HTML files and ${hrefs.size} asset/link targets.`);

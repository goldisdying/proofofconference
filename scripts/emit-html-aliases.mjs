#!/usr/bin/env node
import { cpSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const dist = resolve("dist");

// Astro emits endpoint routes as folders; copy the payloads to the public filenames.
for (const [from, to] of [
  ["llms.txt/index.html", "llms.txt"],
  ["llms-full.txt/index.html", "llms-full.txt"],
  ["conferences.json/index.html", "conferences.json"],
  ["sitemap.xml/index.html", "sitemap.xml"],
]) {
  const source = join(dist, from);
  if (existsSync(source)) cpSync(source, join(dist, to));
}

console.log("Copied endpoint payloads to public filenames. Legacy .html page URLs redirect to clean canonicals.");

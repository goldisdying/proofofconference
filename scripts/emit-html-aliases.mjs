#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const dist = resolve("dist");

function aliasDir(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (!statSync(path).isDirectory()) continue;
    const index = join(path, "index.html");
    if (existsSync(index)) {
      cpSync(index, join(dir, `${name}.html`));
    }
  }
}

aliasDir(join(dist, "conferences"));
aliasDir(join(dist, "blog"));
aliasDir(join(dist, "speakers"));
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

for (const name of ["privacy", "terms", "speakers"]) {
  const index = join(dist, name, "index.html");
  if (existsSync(index)) cpSync(index, join(dist, `${name}.html`));
}

// Keep /blog/ working as a directory index.
if (existsSync(join(dist, "blog.html")) && !existsSync(join(dist, "blog", "index.html"))) {
  mkdirSync(join(dist, "blog"), { recursive: true });
  cpSync(join(dist, "blog.html"), join(dist, "blog", "index.html"));
}

console.log("Wrote legacy .html aliases for conference, blog, speaker, privacy, terms, and speakers URLs.");

import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isoDate(value: string | null | undefined) {
  const date = (value || "").slice(0, 10);
  return ISO_DATE.test(date) ? date : "";
}

export function latestDate(values: Array<string | null | undefined>) {
  return values.map(isoDate).filter(Boolean).sort().at(-1) || "";
}

export function gitLastmod(path: string) {
  try {
    const out = execSync(`git log -1 --format=%cs -- ${JSON.stringify(path)}`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return isoDate(out);
  } catch {
    return "";
  }
}

export function gitHeadDate() {
  try {
    const out = execSync("git log -1 --format=%cs", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return isoDate(out);
  } catch {
    return "";
  }
}

type BlogPostDates = {
  path?: string;
  slug?: string;
  datePublished?: string;
  dateModified?: string;
};

export function blogPostLastmods() {
  const dir = resolve("src/data/posts");
  const lastmods = new Map<string, string>();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    const post = JSON.parse(readFileSync(resolve(dir, name), "utf8")) as BlogPostDates;
    const path = post.path || (post.slug ? `/blog/${post.slug}` : "");
    const lastmod = latestDate([post.dateModified, post.datePublished]);
    if (path && lastmod) lastmods.set(path, lastmod);
  }
  return lastmods;
}

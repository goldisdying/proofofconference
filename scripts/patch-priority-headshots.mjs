#!/usr/bin/env node
/**
 * Targeted follow-up for portraits the first browser pass rejected or mismatched.
 * Does not modify conferences.json or ads.json.
 */
import { execFile } from "node:child_process";
import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = resolve(new URL("..", import.meta.url).pathname);
const imageDir = resolve(root, "public/images/speakers");
const mappingPath = resolve(root, "src/data/speaker-headshots.json");
const SIDE = 220;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PATCHES = [
  { slug: "neil-jacobs", name: "Neil Jacobs", url: "https://bitcoinday.io/uploads/a3e215cc8dbbb3d9b5f08702.jpg", conference: "Bitcoin Day Naples 2027", date: "2027-01-16" },
  { slug: "hodl-tarantula", name: "Hodl Tarantula", url: "https://static.wixstatic.com/media/9a504f_ecb725ed8f2844e6a815770f1466587d~mv2.jpg", conference: "BitBlockBoom 2027", date: "2027-04-01" },
  { slug: "stu-lackey", name: "Stu Lackey", url: "https://images.squarespace-cdn.com/content/v1/5a78dfeacf81e0eb79f099d0/e54e4e73-0eae-4490-b939-eb0717fe927a/Stu+Headshot.JPG?format=1000w", conference: "Bitcoin Day Naples 2027", date: "2027-01-16" },
  { slug: "erick-brimen", name: "Erick Brimen", url: "https://thesovereignsummit.com/images/speakers/brimen.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "ben-sessions", name: "Ben Sessions", url: "https://thesovereignsummit.com/images/speakers/perrin.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "jordan-schachtel", name: "Jordan Schachtel", url: "https://thesovereignsummit.com/images/speakers/schachtel.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "andrew-m-bailey", name: "Andrew M. Bailey", url: "https://thesovereignsummit.com/images/speakers/bailey.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "yianni-psaltis", name: "Yianni Psaltis", url: "https://thesovereignsummit.com/images/speakers/psaltis.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "halana-mediavilla", name: "Halana Mediavilla", url: "https://thesovereignsummit.com/images/speakers/mediavilla.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "maurizio", name: "Maurizio", url: "https://thesovereignsummit.com/images/speakers/grazioli.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
  { slug: "rob-wallace", name: "Rob Wallace", url: "https://thesovereignsummit.com/images/speakers/wallace.webp", conference: "The Sovereign Summit 2027", date: "2027-02-04" },
];

function magicOk(buf) {
  if (buf.length < 16) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return true;
  return false;
}

async function probe(file) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height,codec_name", "-of", "json", file,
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
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length < 1200 || !magicOk(buf)) throw new Error("invalid image bytes");
  const raw = `${dest}.src`;
  await writeFile(raw, buf);
  const info = await probe(raw);
  if (!info) throw new Error("ffprobe failed");
  const ratio = info.width / info.height;
  if (Math.min(info.width, info.height) < 96) throw new Error(`too small ${info.width}x${info.height}`);
  if (ratio > 1.6 || ratio < 0.35) throw new Error(`not a portrait ${info.width}x${info.height}`);
  const side = Math.min(SIDE, info.width, info.height);
  await execFileAsync("ffmpeg", [
    "-y", "-i", raw,
    "-vf", `scale=${side}:${side}:force_original_aspect_ratio=increase,crop=${side}:${side}:(in_w-${side})/2:0`,
    "-frames:v", "1", "-an", "-c:v", "libwebp", "-quality", "78", dest,
  ], { timeout: 20000 });
  await rm(raw, { force: true });
  const out = await readFile(dest);
  if (!magicOk(out) || out.length < 800) throw new Error("webp output invalid");
}

const mapping = JSON.parse(await readFile(mappingPath, "utf8"));
let saved = 0;
for (const patch of PATCHES) {
  const dest = resolve(imageDir, `${patch.slug}.webp`);
  try {
    await downloadVerified(patch.url, dest);
    mapping[patch.slug] = {
      name: patch.name,
      image: `/images/speakers/${patch.slug}.webp`,
      source: patch.url,
      conference: patch.conference,
      conferenceDate: patch.date,
    };
    saved += 1;
    console.log(`saved ${patch.name}`);
  } catch (error) {
    console.log(`FAIL ${patch.name}: ${error.message}`);
    await rm(dest, { force: true });
    await rm(`${dest}.src`, { force: true });
  }
}

const ordered = Object.fromEntries(Object.entries(mapping).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(mappingPath, `${JSON.stringify(ordered, null, 2)}\n`);
console.log(`patched ${saved}; total ${Object.keys(ordered).length}`);

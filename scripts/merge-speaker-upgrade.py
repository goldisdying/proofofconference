#!/usr/bin/env python3
"""Merge pre-verified speaker lineup, alias, headshot, and profile bundles."""

from __future__ import annotations

import json
import re
import shutil
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STORE = Path("/cursor/stores/bot")
BACKFILL = STORE / "poc-speaker-lineups-backfill.json"
PROFILES = STORE / "poc-speaker-profiles.json"
HEADSHOT_DIR = STORE / "poc-speaker-headshots-pass3"
HEADSHOT_MANIFEST = HEADSHOT_DIR / "manifest.json"

CONF_PATH = ROOT / "src/data/conferences.json"
HIST_PATH = ROOT / "src/data/historical-conferences.json"
SPEAKERS_PATH = ROOT / "src/data/speakers.json"
FEATURED_PATH = ROOT / "src/data/featured-speakers.json"
HEADSHOTS_PATH = ROOT / "src/data/speaker-headshots.json"
PROFILES_OUT = ROOT / "src/data/speaker-profiles.json"
ALIASES_OUT = ROOT / "src/data/speaker-aliases.json"
CANONICAL_OUT = ROOT / "src/data/speaker-canonical.json"
PUBLIC_HEADSHOTS = ROOT / "public/images/speakers"


def load(path: Path):
    return json.loads(path.read_text())


def dump(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def collapse(name: str) -> str:
    return re.sub(r"\s+", " ", (name or "").strip())


def fold_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def speaker_slug(name: str) -> str:
    value = fold_accents(name)
    value = value.replace("'", "").replace("’", "").replace("‘", "").replace("`", "").replace("´", "")
    value = value.lower().replace("&", " and ").replace("+", " plus ")
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or "speaker"


def strip_credentials(name: str) -> str:
    value = collapse(name)
    value = re.sub(r"[\"“”][^\"“”]+[\"“”]", " ", value)
    value = re.sub(r"\([^)]*\)", " ", value)
    value = re.sub(r"^(dr|mr|mrs|ms|prof|sen|sir|rep|senator|president)\.?\s+", "", value, flags=re.I)
    value = re.sub(r",?\s+(ph\.?d\.?|m\.?d\.?|cpa)$", "", value, flags=re.I)
    return collapse(value)


def identity_key(name: str) -> str:
    value = fold_accents(collapse(name)).lower()
    value = value.replace("'", "").replace("’", "").replace("‘", "").replace("`", "").replace("´", "")
    value = value.replace("&", " and ").replace("+", " plus ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return collapse(value)


def is_coming_soon(name: str) -> bool:
    return bool(re.match(r"^coming soon\.?\.?\.?$", name.strip(), flags=re.I))


def is_all_caps(name: str) -> bool:
    letters = [ch for ch in name if ch.isalpha()]
    return bool(letters) and all(ch.isupper() for ch in letters)


def has_accents(name: str) -> bool:
    return fold_accents(name) != name


def pick_canonical(names: list[str], counts: Counter, alias_values: set[str]) -> str:
    def score(name: str):
        return (
            1 if name in alias_values else 0,
            0 if is_all_caps(name) else 1,
            0 if name.endswith(".") else 1,
            0 if re.search(r"[\(\)\"“”]", name) else 1,
            0 if re.match(r"^(dr|mr|mrs|ms|prof|sen|sir|rep)\.?\s+", name, flags=re.I) else 1,
            1 if has_accents(name) else 0,
            counts[name],
            -len(name),
            name,
        )

    return sorted(set(names), key=score, reverse=True)[0]


def apply_alias(name: str, alias_exact: dict[str, str], alias_fold: dict[str, str]) -> str:
    raw = collapse(name)
    if raw in alias_exact:
        return alias_exact[raw]
    folded = raw.lower()
    if folded in alias_fold:
        return alias_fold[folded]
    return raw


def merge_speakers(names: list[str], canonicalize) -> list[str]:
    merged: list[str] = []
    seen: set[str] = set()
    for name in names or []:
        raw = collapse(name)
        if not raw:
            continue
        if is_coming_soon(raw):
            if "coming soon" not in seen:
                merged.append(raw)
                seen.add("coming soon")
            continue
        canonical = canonicalize(raw)
        key = canonical.lower()
        if key in seen:
            continue
        seen.add(key)
        merged.append(canonical)
    return merged


def conference_is_credited(conf: dict) -> bool:
    return bool(conf.get("active")) and conf.get("status") != "canceled"


class UnionFind:
    def __init__(self) -> None:
        self.parent: dict[str, str] = {}

    def find(self, name: str) -> str:
        self.parent.setdefault(name, name)
        while self.parent[name] != name:
            self.parent[name] = self.parent[self.parent[name]]
            name = self.parent[name]
        return name

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[rb] = ra


def main() -> None:
    backfill = load(BACKFILL)
    alias_exact: dict[str, str] = {}
    alias_exact.update(backfill.get("aliasMap") or {})
    alias_exact.update(backfill.get("extendedAliasMap") or {})
    alias_fold = {collapse(key).lower(): value for key, value in alias_exact.items()}
    alias_values = set(alias_exact.values())

    conferences = load(CONF_PATH)
    historical = load(HIST_PATH)
    by_slug = {conf["slug"]: conf for conf in conferences + historical}

    already_merged = any(
        (by_slug.get(update["slug"]) or {}).get("speakers")
        and len((by_slug.get(update["slug"]) or {}).get("speakers") or []) >= update.get("totalSpeakersAfter", 0)
        for update in backfill["conferenceUpdates"][:1]
    )
    if already_merged:
        print("Speaker lineup backfill already applied; skipping conference speaker merges.")
    else:
        for update in backfill["conferenceUpdates"]:
            conf = by_slug.get(update["slug"])
            if not conf:
                raise SystemExit(f"Missing conference for backfill slug {update['slug']}")
            actual_file = "historical-conferences.json" if conf in historical else "conferences.json"
            if actual_file != update["file"]:
                raise SystemExit(f"{update['slug']} expected in {update['file']}, found in {actual_file}")
            existing = list(conf.get("speakers") or [])
            existing_keys = {collapse(name).lower() for name in existing}
            for name in update.get("addedSpeakers") or []:
                raw = collapse(name)
                if raw and raw.lower() not in existing_keys:
                    existing.append(raw)
                    existing_keys.add(raw.lower())
            conf["speakers"] = existing

    raw_names: list[str] = []
    for conf in conferences + historical:
        aliased = []
        for name in conf.get("speakers") or []:
            raw = collapse(name)
            if not raw:
                continue
            aliased.append(raw if is_coming_soon(raw) else apply_alias(raw, alias_exact, alias_fold))
        conf["speakers"] = aliased
        raw_names.extend(name for name in aliased if not is_coming_soon(name))

    counts = Counter(raw_names)
    uf = UnionFind()
    by_identity: dict[str, list[str]] = defaultdict(list)
    for name in counts:
        uf.find(name)
        by_identity[identity_key(name)].append(name)

    for names in by_identity.values():
        first = names[0]
        for other in names[1:]:
            uf.union(first, other)

    identity_owner = {}
    for name in counts:
        identity_owner.setdefault(identity_key(name), name)

    for name in list(counts):
        stripped = strip_credentials(name)
        if not stripped or stripped == name:
            continue
        owner = identity_owner.get(identity_key(stripped))
        if owner:
            uf.union(name, owner)

    clusters: dict[str, list[str]] = defaultdict(list)
    for name in counts:
        clusters[uf.find(name)].append(name)

    canonical_for: dict[str, str] = {}
    for members in clusters.values():
        chosen = pick_canonical(members, counts, alias_values)
        for name in members:
            canonical_for[name] = chosen

    def canonicalize(name: str) -> str:
        raw = collapse(name)
        if not raw or is_coming_soon(raw):
            return raw
        aliased = apply_alias(raw, alias_exact, alias_fold)
        if aliased in canonical_for:
            return canonical_for[aliased]
        folded = aliased.lower()
        for original, canonical in canonical_for.items():
            if original.lower() == folded:
                return canonical
        return aliased

    for conf in conferences + historical:
        conf["speakers"] = merge_speakers(conf.get("speakers") or [], canonicalize)

    dump(CONF_PATH, conferences)
    dump(HIST_PATH, historical)

    featured = load(FEATURED_PATH)
    for item in featured:
        item["name"] = canonicalize(item["name"])
    dump(FEATURED_PATH, featured)

    credited = [conf for conf in conferences + historical if conference_is_credited(conf)]
    speaker_index: dict[str, dict] = {}
    dated = sorted(credited, key=lambda conf: conf.get("startDate") or "", reverse=True)
    for conf in dated:
        for name in conf.get("speakers") or []:
            if not name or is_coming_soon(name):
                continue
            key = name.lower()
            record = speaker_index.get(key)
            if not record:
                speaker_index[key] = {"name": name, "conferences": [conf["slug"]], "count": 1}
                continue
            if conf["slug"] not in record["conferences"]:
                record["conferences"].append(conf["slug"])
    speakers = sorted(speaker_index.values(), key=lambda item: (-item["count"], item["name"].lower()))
    for item in speakers:
        item["count"] = len(item["conferences"])
    dump(SPEAKERS_PATH, speakers)

    existing_headshots = load(HEADSHOTS_PATH)
    manifest = load(HEADSHOT_MANIFEST)
    PUBLIC_HEADSHOTS.mkdir(parents=True, exist_ok=True)
    copied = 0
    for slug, entry in manifest.items():
        source = HEADSHOT_DIR / entry["file"]
        if not source.exists():
            raise SystemExit(f"Missing headshot file {source}")
        shutil.copy2(source, PUBLIC_HEADSHOTS / entry["file"])
        copied += 1
        if slug in existing_headshots:
            continue
        existing_headshots[slug] = {
            "name": canonicalize(entry.get("speakerName") or entry.get("name") or slug),
            "image": entry["image"],
            "source": entry.get("source") or entry.get("sourceUrl") or "",
            "conference": entry.get("conference") or "",
            "conferenceDate": entry.get("conferenceDate") or "",
        }
    for entry in existing_headshots.values():
        if entry.get("name"):
            entry["name"] = canonicalize(entry["name"])
    dump(HEADSHOTS_PATH, dict(sorted(existing_headshots.items())))

    raw_profiles = load(PROFILES)["profiles"]
    used_slugs: dict[str, str] = {}
    name_to_slug: dict[str, str] = {}

    def unique_slug(name: str) -> str:
        base = speaker_slug(name)
        slug = base
        n = 2
        while slug in used_slugs and used_slugs[slug] != name:
            slug = f"{base}-{n}"
            n += 1
        used_slugs[slug] = name
        return slug

    for speaker in speakers:
        name_to_slug[speaker["name"]] = unique_slug(speaker["name"])

    profiles_out: dict[str, dict] = {}
    unmatched_profiles = []
    for original_name, profile in raw_profiles.items():
        canonical = canonicalize(profile.get("name") or original_name)
        slug = name_to_slug.get(canonical)
        if not slug:
            unmatched_profiles.append(original_name)
            slug = unique_slug(canonical)
            name_to_slug[canonical] = slug
        record = {"slug": slug, "name": canonical}
        for field in ("role", "location", "bio", "website", "linkedin", "instagram", "tiktok"):
            value = profile.get(field)
            if isinstance(value, str) and collapse(value):
                record[field] = collapse(value)
        source_url = profile.get("sourceUrl")
        if isinstance(source_url, str) and collapse(source_url):
            record["sourceUrl"] = collapse(source_url)
        handle = collapse(str(profile.get("xHandle") or profile.get("x") or profile.get("twitter") or "")).lstrip("@")
        if handle.startswith("http"):
            record["xUrl"] = handle
            handle = handle.rstrip("/").split("/")[-1].lstrip("@")
        if handle:
            record["xHandle"] = handle
            record["xUrl"] = record.get("xUrl") or f"https://x.com/{handle}"
        profiles_out[slug] = record
        profiles_out[canonical] = record

    dump(PROFILES_OUT, profiles_out)
    dump(ALIASES_OUT, {
        "aliasMap": backfill.get("aliasMap") or {},
        "extendedAliasMap": backfill.get("extendedAliasMap") or {},
    })
    canonical_names = {}
    for name in sorted(set(canonical_for) | set(alias_exact) | set(alias_exact.values())):
        canonical_names[name] = canonicalize(name)
    dump(CANONICAL_OUT, {"names": canonical_names, "slugs": name_to_slug})

    print(json.dumps({
        "conferencesUpdated": len(backfill["conferenceUpdates"]),
        "canonicalSpeakers": len(speakers),
        "headshotsCopied": copied,
        "headshotsTotal": len(existing_headshots),
        "profiles": len(raw_profiles),
        "unmatchedProfiles": unmatched_profiles,
        "uniqueSlugs": len(set(name_to_slug.values())),
    }, indent=2))


if __name__ == "__main__":
    main()

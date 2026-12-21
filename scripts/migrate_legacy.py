#!/usr/bin/env python3
"""Migrate the legacy CSV + HTML site into validated structured data."""

from __future__ import annotations

import csv
import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "data"
BLOG_OUT = ROOT / "src" / "data" / "posts"
TODAY = date(2026, 12, 21)

MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
    "july": 7, "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7, "aug": 8,
    "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12,
}

COUNTRY_FIXES = {
    "Taiwain": "Taiwan",
    "England": "United Kingdom",
    "The Netherlands": "Netherlands",
    "New Hampshire": "United States",
}

CITY_FIXES = {
    "olso": "Oslo",
    "Olso": "Oslo",
    "Ft. Worth": "Fort Worth",
    "Asuncion": "Asunción",
    "Medellin": "Medellín",
    "Florianopolis": "Florianópolis",
    "Roatan": "Roatán",
}

EXISTING_SLUGS = {
    "Acelerando Bitcoin": "acelerando-bitcoin-2026",
    "Barcelona Cyphers Conference": "barcelona-cyphers-conference-2026",
    "BitBlockBoom 2027": "bitblockboom",
    "Bitcare Forum": "bitcare-forum-2026",
    "Bitchill s03": "bitchill-s03-2026",
    "Bitcoin 2026": "bitcoin-2026",
    "Bitcoin 2027": "bitcoin-2027",
    "Bitcoin Amsterdam": "bitcoin-amsterdam",
    "Bitcoin Asia": "bitcoin-asia",
    "Bitcoin Beyond 66": "bitcoin-beyond-66-2026",
    "Bitcoin Burgenland 2026": "bitcoin-burgenland-2026",
    "Bitcoin Bush Bash - Busselton": "bitcoin-bush-bash-busselton-2026",
    "Bitcoin Bush Bash - Byron Bay": "bitcoin-bush-bash-byron-bay-2026",
    "Bitcoin Bush Bash - Palm Cove": "bitcoin-bush-bash-palm-cove-2026",
    "Bitcoin Corporate Day 2026 by Bitwise": "bitcoin-corporate-day-2026",
    "Bitcoin Economic Forum 2026": "bitcoin-economic-forum-2026",
    "Bitcoin FilmFest 2026": "bitcoin-film-fest-2026",
    "Bitcoin Helsinki - The Nordic Bitcoin Conference": "bitcoin-helsinki-2026",
    "Bitcoin Infinity Day": "bitcoin-infinity-day-2026",
    "Bitcoin Ireland Conference": "bitcoin-ireland",
    "Bitcoin is for Everyone": "bitcoin-is-for-everyone-2026",
    "Bitcoin MENA 2025": "bitcoin-mena-2025",
    "bitcoin++ - Austria 2026": "bitcoin-plus-plus-austria-2026",
    "bitcoin++ - Canada 2026": "bitcoin-plus-plus-canada-2026",
    "bitcoin++ - Germany 2026": "bitcoin-plus-plus-germany-2026",
    "bitcoin++ - Kenya 2026": "bitcoin-plus-plus-kenya-2026",
    "bitcoin++ - Nevada": "bitcoin-plus-plus-nevada-2026",
    "Bitcoin: A Competitive Advantage 2026": "bitcoin-competitive-advantage-2026",
    "Bitfest 2026": "bitfest-2026",
    "BSE : Bitcoin – Sovereignty – Economics 2026": "bse-2026",
    "BTC Prague": "btc-prague",
    "BTC Prague 2027": "btc-prague-2027",
    "Camp Nakamoto 2026": "camp-nakamoto-2026",
    "CheatCode": "cheatcode-2026",
    "European Mining Summit": "european-mining-summit-2026",
    "Freedom Tech Summit": "freedom-tech-summit-2026",
    "Japan Bitcoin Future Forum": "japan-bitcoin-future-forum-2026",
    "Labitconf 2026": "labitconf-mexico-2026",
    "Lake Satoshi Retreat": "lake-satoshi-retreat-2026",
    "Lugano Plan B Forum": "lugano-plan-b-forum-2026",
    "MAD Bitcoin Summit": "mad-bitcoin-summit-2026",
    "Mallorca Blockchain Days 2026": "mallorca-blockchain-days-2026",
    "Midwest Bitcoin Summit": "midwest-bitcoin-summit-2026",
    "Mining Disrupt": "mining-disrupt-2026",
    "MIT Bitcoin Expo": "mit-bitcoin-expo-2026",
    "Muslim Bitcoin Summit 2026": "muslim-bitcoin-summit-2026",
    "Noderunners Conference 2026": "noderunners-conference-2026",
    "OPNEXT 2026": "opnext-2026",
    "Oslo Freedom Forum": "oslo-freedom-forum-2026",
    "Plan B Forum El Salvador 2027": "plan-b-forum-el-salvador-2027",
    "Strategy World 2027": "strategy-world-2027",
    "Swiss Bitcoin Conference": "swiss-bitcoin-conference-2026",
    "TABConf": "tabconf-2026",
    "The Bitcoin Paradigm 2026": "bitcoin-paradigm-2026",
    "The Bitcoin Rodeo 2026": "bitcoin-rodeo-2026",
    "The Bitcoin Treasuries Unconference": "bitcoin-treasuries-unconference",
    "The Sovereign Summit 2027": "the-sovereign-summit-2027",
    "Tuscany Lightning Summit 2026": "tuscany-lightning-summit-2026",
    "Unconfiscatable": "unconfiscatable-2026",
    "Watch Out, Bitcoin! 2026": "watch-out-bitcoin-2026",
}

BLOG_BY_SLUG = {
    "acelerando-bitcoin-2026": "acelerando-bitcoin-2026-guide",
    "barcelona-cyphers-conference-2026": "barcelona-cyphers-conference-2026-guide",
    "bitcare-forum-2026": "bitcare-forum-2026-guide",
    "bitchill-s03-2026": "bitchill-s03-2026-guide",
    "bitcoin-2026": "bitcoin-2026-las-vegas-guide",
    "bitcoin-2027": "bitcoin-2027-guide",
    "bitcoin-2028": "bitcoin-2028-guide",
    "bitcoin-asia": "bitcoin-asia-hong-kong-2026",
    "bitcoin-beyond-66-2026": "bitcoin-beyond-66-2026-guide",
    "bitcoin-burgenland-2026": "bitcoin-burgenland-2026-guide",
    "bitcoin-bush-bash-busselton-2026": "bitcoin-bush-bash-busselton-2026-guide",
    "bitcoin-bush-bash-byron-bay-2026": "bitcoin-bush-bash-byron-bay-2026-guide",
    "bitcoin-bush-bash-palm-cove-2026": "bitcoin-bush-bash-palm-cove-2026-guide",
    "bitcoin-competitive-advantage-2026": "bitcoin-competitive-advantage-2026-guide",
    "bitcoin-corporate-day-2026": "bitcoin-corporate-day-2026-guide",
    "bitcoin-economic-forum-2026": "bitcoin-economic-forum-2026-guide",
    "bitcoin-film-fest-2026": "bitcoin-film-fest-2026-guide",
    "bitcoin-helsinki-2026": "bitcoin-helsinki-2026-guide",
    "bitcoin-infinity-day-2026": "bitcoin-infinity-day-2026-guide",
    "bitcoin-is-for-everyone-2026": "bitcoin-is-for-everyone-2026-guide",
    "bitcoin-paradigm-2026": "bitcoin-paradigm-2026-guide",
    "bitcoin-plus-plus-austria-2026": "bitcoin-plus-plus-austria-2026-guide",
    "bitcoin-plus-plus-canada-2026": "bitcoin-plus-plus-canada-2026-guide",
    "bitcoin-plus-plus-germany-2026": "bitcoin-plus-plus-germany-2026-guide",
    "bitcoin-plus-plus-kenya-2026": "bitcoin-plus-plus-kenya-2026-guide",
    "bitcoin-plus-plus-nevada-2026": "bitcoin-plus-plus-nevada-2026-guide",
    "bitcoin-rodeo-2026": "bitcoin-rodeo-2026-guide",
    "bitfest-2026": "bitfest-2026-guide",
    "bse-2026": "bse-2026-guide",
    "btc-prague": "btc-prague-2026-guide",
    "btc-prague-2027": "btc-prague-2027-guide",
    "camp-nakamoto-2026": "camp-nakamoto-2026-guide",
    "cheatcode-2026": "cheatcode-2026-guide",
    "european-mining-summit-2026": "european-mining-summit-2026-guide",
    "freedom-tech-summit-2026": "freedom-tech-summit-2026-guide",
    "japan-bitcoin-future-forum-2026": "japan-bitcoin-future-forum-2026-guide",
    "labitconf-mexico-2026": "labitconf-mexico-2026-guide",
    "lake-satoshi-retreat-2026": "lake-satoshi-retreat-2026-guide",
    "lugano-plan-b-forum-2026": "lugano-plan-b-forum-2026-guide",
    "mad-bitcoin-summit-2026": "mad-bitcoin-summit-2026-guide",
    "mallorca-blockchain-days-2026": "mallorca-blockchain-days-2026-guide",
    "midwest-bitcoin-summit-2026": "midwest-bitcoin-summit-2026-guide",
    "mining-disrupt-2026": "mining-disrupt-2026-guide",
    "mit-bitcoin-expo-2026": "mit-bitcoin-expo-2026-guide",
    "muslim-bitcoin-summit-2026": "muslim-bitcoin-summit-2026-guide",
    "noderunners-conference-2026": "noderunners-conference-2026-guide",
    "opnext-2026": "opnext-2026-guide",
    "oslo-freedom-forum-2026": "oslo-freedom-forum-2026-guide",
    "plan-b-forum-el-salvador-2027": "plan-b-forum-el-salvador-2027-guide",
    "strategy-world-2027": "strategy-world-2027-guide",
    "swiss-bitcoin-conference-2026": "swiss-bitcoin-conference-2026-guide",
    "tabconf-2026": "tabconf-2026-guide",
    "the-sovereign-summit-2027": "the-sovereign-summit-2027-guide",
    "tuscany-lightning-summit-2026": "tuscany-lightning-summit-2026-guide",
    "unconfiscatable-2026": "unconfiscatable-2026-guide",
    "watch-out-bitcoin-2026": "watch-out-bitcoin-2026-guide",
}


def slugify(value: str) -> str:
    value = unicodedata.normalize("NFKD", value)
    value = value.replace("++", "-plus-plus-").replace("&", " and ")
    value = re.sub(r"[^\w\s-]", "", value, flags=re.ASCII)
    value = re.sub(r"[-\s]+", "-", value).strip("-").lower()
    return value or "conference"


def normalize_apostrophes(value: str) -> str:
    return (
        value.replace("’", "'")
        .replace("‘", "'")
        .replace("`", "'")
        .replace("´", "'")
    )


def speaker_key(name: str) -> str:
    name = normalize_apostrophes(name).strip().lower()
    name = re.sub(r"\s+", " ", name)
    return name


def parse_attendance(raw: str):
    if not raw:
        return None
    digits = re.sub(r"[^\d]", "", raw)
    return int(digits) if digits else None


def parse_discount(raw: str):
    if not raw:
        return None
    text = raw.strip()
    code = None
    percent = None
    m = re.search(r"code\s+([A-Z0-9]+)", text, re.I)
    if m:
        code = m.group(1).upper()
    m = re.search(r"(\d+)\s*%", text)
    if m:
        percent = int(m.group(1))
    return {"label": text, "code": code, "percent": percent}


def parse_dates(raw: str):
    text = (raw or "").strip()
    result = {
        "dateLabel": text or "Dates TBA",
        "startDate": None,
        "endDate": None,
        "datePrecision": "day",
    }
    if not text:
        result["datePrecision"] = "tba"
        return result

    cleaned = (
        text.replace("–", "-")
        .replace("—", "-")
        .replace("−", "-")
        .replace("Octobe ", "October ")
    )

    # Year only
    if re.fullmatch(r"20\d{2}", cleaned):
        year = int(cleaned)
        result.update(
            startDate=f"{year}-01-01",
            endDate=f"{year}-12-31",
            datePrecision="year",
            dateLabel=str(year),
        )
        return result

    # Month Year
    m = re.fullmatch(r"([A-Za-z]+)\s+(20\d{2})", cleaned)
    if m and m.group(1).lower() in MONTHS:
        month = MONTHS[m.group(1).lower()]
        year = int(m.group(2))
        start = date(year, month, 1)
        if month == 12:
            end = date(year, 12, 31)
        else:
            end = date(year, month + 1, 1).fromordinal(date(year, month + 1, 1).toordinal() - 1)
        result.update(
            startDate=start.isoformat(),
            endDate=end.isoformat(),
            datePrecision="month",
            dateLabel=f"{m.group(1).title()} {year}",
        )
        return result

    year_m = re.search(r"(20\d{2})", cleaned)
    year = int(year_m.group(1)) if year_m else None

    # Cross-month: July 31-August 2, 2026 OR September 30 - October 1, 2025
    m = re.search(
        r"([A-Za-z]+)\s+(\d{1,2})\s*-\s*([A-Za-z]+)\s+(\d{1,2}),?\s*(20\d{2})",
        cleaned,
    )
    if m and m.group(1).lower() in MONTHS and m.group(3).lower() in MONTHS:
        start = date(int(m.group(5)), MONTHS[m.group(1).lower()], int(m.group(2)))
        end = date(int(m.group(5)), MONTHS[m.group(3).lower()], int(m.group(4)))
        result.update(startDate=start.isoformat(), endDate=end.isoformat())
        return result

    # Same month range: October 16-18, 2025
    m = re.search(
        r"([A-Za-z]+)\s+(\d{1,2})\s*-\s*(\d{1,2}),?\s*(20\d{2})",
        cleaned,
    )
    if m and m.group(1).lower() in MONTHS:
        month = MONTHS[m.group(1).lower()]
        year = int(m.group(4))
        start = date(year, month, int(m.group(2)))
        end = date(year, month, int(m.group(3)))
        result.update(startDate=start.isoformat(), endDate=end.isoformat())
        return result

    # Single day: March 8, 2025
    m = re.search(r"([A-Za-z]+)\s+(\d{1,2}),?\s*(20\d{2})", cleaned)
    if m and m.group(1).lower() in MONTHS:
        d = date(int(m.group(3)), MONTHS[m.group(1).lower()], int(m.group(2)))
        result.update(startDate=d.isoformat(), endDate=d.isoformat())
        return result

    if year:
        result.update(
            startDate=f"{year}-01-01",
            endDate=f"{year}-12-31",
            datePrecision="year",
        )
    else:
        result["datePrecision"] = "tba"
    return result


def image_paths(filename: str):
    if not filename:
        return {"image": None, "imageJpg": None}
    stem = Path(filename).stem
    webp = f"/conference-images/{stem}.webp"
    jpg_name = f"{stem}.jpg"
    jpg_path = ROOT / "conference-images" / jpg_name
    image = f"/conference-images/{filename}"
    if (ROOT / "conference-images" / f"{stem}.webp").exists():
        image = webp
    return {
        "image": image if (ROOT / "conference-images" / Path(image).name).exists() or (ROOT / "conference-images" / filename).exists() else None,
        "imageJpg": f"/conference-images/{jpg_name}" if jpg_path.exists() else None,
    }


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self._skip = False

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self._skip = True

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self._skip = False

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)

    def text(self):
        return re.sub(r"\s+", " ", "".join(self.parts)).strip()


def meta_content(html: str, name: str):
    patterns = [
        rf'<meta[^>]+name=["\']{name}["\'][^>]+content=["\'](.*?)["\']',
        rf'<meta[^>]+content=["\'](.*?)["\'][^>]+name=["\']{name}["\']',
        rf'<meta[^>]+property=["\']{name}["\'][^>]+content=["\'](.*?)["\']',
        rf'<meta[^>]+content=["\'](.*?)["\'][^>]+property=["\']{name}["\']',
    ]
    for pat in patterns:
        m = re.search(pat, html, re.I | re.S)
        if m:
            return unescape(m.group(1))
    return ""


def unescape(value: str) -> str:
    return (
        value.replace("&amp;", "&")
        .replace("&quot;", '"')
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
    )


def extract_between(html: str, start: str, end: str):
    i = html.find(start)
    if i < 0:
        return ""
    i += len(start)
    j = html.find(end, i)
    if j < 0:
        return html[i:]
    return html[i:j]


def extract_blog_post(path: Path):
    html = path.read_text(encoding="utf-8")
    slug = path.stem
    title = unescape(re.search(r"<title>(.*?)</title>", html, re.I | re.S).group(1)).replace(" | Proof of Conference", "").strip()
    description = meta_content(html, "description")
    canonical = ""
    m = re.search(r'rel=["\']canonical["\'][^>]+href=["\'](.*?)["\']', html, re.I)
    if not m:
        m = re.search(r'href=["\'](.*?)["\'][^>]+rel=["\']canonical["\']', html, re.I)
    if m:
        canonical = m.group(1)
    image = meta_content(html, "og:image")
    date_published = ""
    m = re.search(r'"datePublished"\s*:\s*"([^"]+)"', html)
    if m:
        date_published = m.group(1)
    lang = "es" if slug in {"codigos-descuento-conferencias-bitcoin-2026", "mejores-conferencias-bitcoin-2026"} else "en"

    body = ""
    heading = title
    meta_line = ""
    hero = image.replace("https://www.proofofconference.com", "") if image else ""

    if 'class="article-body"' in html:
        heading_m = re.search(r'class="article-title">(.*?)</h1>', html, re.S)
        if heading_m:
            heading = unescape(re.sub("<[^>]+>", "", heading_m.group(1))).strip()
        meta_m = re.search(r'class="article-meta">(.*?)</div>', html, re.S)
        if meta_m:
            meta_line = unescape(re.sub("<[^>]+>", " ", meta_m.group(1)))
            meta_line = re.sub(r"\s+", " ", meta_line).strip()
        hero_m = re.search(r'class="article-hero"[^>]+src=["\'](.*?)["\']', html)
        if hero_m:
            hero = hero_m.group(1)
        body = extract_between(html, '<div class="article-body">', '<div class="back-link">')
        if not body:
            body = extract_between(html, '<div class="article-body">', "</div>\n  <div class=\"back-link\">")
        body = body.rsplit("</div>", 1)[0] if body.strip().endswith("</div>") else body
    else:
        # bitcoin-2028-guide fallback
        h1 = re.search(r"<h1>(.*?)</h1>", html, re.S)
        if h1:
            heading = unescape(re.sub("<[^>]+>", "", h1.group(1))).strip()
        hero_m = re.search(r'class="article-hero"[^>]+src=["\'](.*?)["\']', html)
        if hero_m:
            hero = hero_m.group(1)
        container = extract_between(html, '<div class="container">', "<footer>")
        container = re.sub(r'<a href="/blog/" class="back-link">.*?</a>', "", container, flags=re.S)
        container = re.sub(r"<h1>.*?</h1>", "", container, count=1, flags=re.S)
        container = re.sub(r'<img class="article-hero".*?>', "", container, flags=re.S)
        body = container

    body = re.sub(r"<script[\s\S]*?</script>", "", body)
    excerpt = description or TextExtractor()
    if isinstance(excerpt, str):
        excerpt_text = excerpt
    else:
        parser = TextExtractor()
        parser.feed(body)
        excerpt_text = parser.text()[:220]

    if not date_published and meta_line:
        try:
            date_published = datetime.strptime(meta_line.split("·")[0].strip(), "%B %d, %Y").date().isoformat()
        except ValueError:
            date_published = "2026-04-01"

    return {
        "slug": slug,
        "path": f"/blog/{slug}.html",
        "title": heading or title,
        "seoTitle": title,
        "description": description,
        "excerpt": excerpt_text,
        "datePublished": date_published or "2026-04-01",
        "image": hero or "/og-proof-of-conference.jpg",
        "canonical": canonical or f"https://www.proofofconference.com/blog/{slug}.html",
        "lang": lang,
        "bodyHtml": body.strip(),
    }


def extract_conference_page(path: Path):
    html = path.read_text(encoding="utf-8")
    title = ""
    m = re.search(r"<title>(.*?)</title>", html, re.I | re.S)
    if m:
        title = unescape(m.group(1)).strip()
    description = meta_content(html, "description")
    about = ""
    about_m = re.search(r"<h2>About[\s\S]*?</h2>([\s\S]*?)(?:<div class=\"details\">|<div class=\"speakers\">|<h2>|$)", html)
    if about_m:
        about = about_m.group(1).strip()
    faqs = []
    for q, a in re.findall(
        r'"@type"\s*:\s*"Question"\s*,\s*"name"\s*:\s*"(.*?)"\s*,\s*"acceptedAnswer"\s*:\s*\{\s*"@type"\s*:\s*"Answer"\s*,\s*"text"\s*:\s*"(.*?)"',
        html,
        re.S,
    ):
        faqs.append({"question": unescape(q), "answer": unescape(a)})
    if not faqs:
        for q, a in re.findall(
            r'<h3[^>]*>(.*?)</h3>\s*<p[^>]*>(.*?)</p>',
            html,
            re.S,
        ):
            qt = unescape(re.sub("<[^>]+>", "", q)).strip()
            at = unescape(re.sub("<[^>]+>", "", a)).strip()
            if qt.endswith("?") and at:
                faqs.append({"question": qt, "answer": at})
    return {
        "seoTitle": title,
        "description": description,
        "aboutHtml": about,
        "faqs": faqs[:8],
    }


def canonical_speaker_map(names):
    groups = defaultdict(list)
    for name in names:
        groups[speaker_key(name)].append(name)
    mapping = {}
    for key, variants in groups.items():
        counts = Counter(variants)
        # Prefer the variant with the most uppercase letters that still looks like a name,
        # then the most common spelling.
        chosen = sorted(
            counts.items(),
            key=lambda item: (
                item[1],
                sum(1 for ch in item[0] if ch.isupper()),
                -len(item[0]),
            ),
            reverse=True,
        )[0][0]
        chosen = normalize_apostrophes(chosen).strip()
        mapping[key] = chosen
    return mapping


def load_csv():
    path = ROOT / "Bitcoin Conference List - Directory.csv"
    with path.open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    BLOG_OUT.mkdir(parents=True, exist_ok=True)

    rows = load_csv()
    all_speakers = []
    for row in rows:
        for part in (row.get("Speakers/Notable Attendees") or "").split(","):
            name = part.strip()
            if name:
                all_speakers.append(name)
    speaker_map = canonical_speaker_map(all_speakers)

    conferences = []
    used_slugs = set()
    seen_mena_2027 = False

    for row in rows:
        name = row["Conference"].strip()
        inactive = bool((row.get("Not Active") or "").strip())

        # Deduplicate Bitcoin MENA 2027 rows and fix the broken "2027" date.
        if name == "Bitcoin MENA 2027":
            if seen_mena_2027 or inactive:
                continue
            seen_mena_2027 = True
            row = dict(row)
            row["Date Range"] = "Winter 2027"
            row["Main Conference Link"] = "https://mena.b.tc/"

        country = (row.get("Country") or "").strip()
        city = (row.get("City") or "").strip()
        state = (row.get("State") or "").strip()
        if country == "New Hampshire":
            state = state or "New Hampshire"
            country = "United States"
        country = COUNTRY_FIXES.get(country, country)
        city = CITY_FIXES.get(city, city)
        if city.lower() == "olso":
            city = "Oslo"

        dates = parse_dates(row.get("Date Range") or "")
        if name == "Bitcoin MENA 2027":
            dates = {
                "dateLabel": "Winter 2027 · dates TBA",
                "startDate": "2027-12-01",
                "endDate": "2027-12-31",
                "datePrecision": "season",
            }

        speakers = []
        seen_speakers = set()
        for part in (row.get("Speakers/Notable Attendees") or "").split(","):
            raw = part.strip()
            if not raw:
                continue
            canon = speaker_map.get(speaker_key(raw), normalize_apostrophes(raw))
            key = speaker_key(canon)
            if key not in seen_speakers:
                speakers.append(canon)
                seen_speakers.add(key)

        slug = EXISTING_SLUGS.get(name)
        if not slug:
            slug = slugify(name)
            year = None
            if dates["startDate"]:
                year = dates["startDate"][:4]
            elif re.search(r"20\d{2}", name):
                year = re.search(r"20\d{2}", name).group(0)
            if year and year not in slug:
                slug = f"{slug}-{year}"
        base = slug
        n = 2
        while slug in used_slugs:
            slug = f"{base}-{n}"
            n += 1
        used_slugs.add(slug)

        images = image_paths(row.get("Image") or "")
        discount = parse_discount(row.get("Discount") or "")
        ticket = (row.get("Main Conference Link") or "").strip()

        record = {
            "id": slug,
            "slug": slug,
            "path": f"/conferences/{slug}.html",
            "name": name,
            "dateLabel": dates["dateLabel"],
            "startDate": dates["startDate"],
            "endDate": dates["endDate"],
            "datePrecision": dates["datePrecision"],
            "city": city,
            "state": state,
            "country": country,
            "venue": (row.get("Venue") or "").strip(),
            "discount": discount,
            "ticketUrl": ticket,
            "speakers": speakers,
            "attendance": parse_attendance(row.get("Expected Attendance") or ""),
            "attendanceLabel": (row.get("Expected Attendance") or "").strip(),
            "format": (row.get("Format") or "In-Person").strip() or "In-Person",
            "image": images["image"],
            "imageJpg": images["imageJpg"],
            "recentlyAdded": (row.get("Recently Added") or "").strip(),
            "active": not inactive,
            "pinned": bool((row.get("PIN") or "").strip()),
            "blogSlug": BLOG_BY_SLUG.get(slug),
            "summary": "",
            "faqs": [],
        }
        conferences.append(record)

    # Activate / correct the three inbox-confirmed 2027 events.
    by_name = {c["name"]: c for c in conferences}

    ireland = by_name.get("Bitcoin Ireland Conference 2027")
    if ireland:
        ireland.update(
            active=True,
            startDate="2027-05-21",
            endDate="2027-05-23",
            dateLabel="May 21–23, 2027",
            datePrecision="day",
            city="Dublin",
            country="Ireland",
            venue="The Green Isle Hotel",
            ticketUrl="https://fomo21.com/IRELAND",
            discount={"label": "Media partner listing · tickets via FOMO21", "code": None, "percent": None},
            image=ireland["image"] or "/conference-images/bitcoin-ireland-conference-2026-card.webp",
            imageJpg=ireland["imageJpg"] or "/conference-images/bitcoin-ireland-conference-2026-card.jpg",
            summary="Bitcoin Ireland Conference 2027 returns to The Green Isle Hotel in Dublin for three days of Bitcoin-only talks and workshops.",
        )
        used_slugs.add("bitcoin-ireland-2027")
        ireland["slug"] = "bitcoin-ireland-2027"
        ireland["id"] = "bitcoin-ireland-2027"
        ireland["path"] = "/conferences/bitcoin-ireland-2027.html"

    film = by_name.get("Bitcoin FilmFest 2027")
    if film:
        film.update(
            active=True,
            startDate="2027-06-24",
            endDate="2027-06-27",
            dateLabel="June 24–27, 2027",
            datePrecision="day",
            city="Warsaw",
            country="Poland",
            venue="Kinoteka, Palace of Culture and Science (PKiN)",
            ticketUrl="https://bitcoinfilmfest.com/27/",
            discount={"label": "12% off tickets for Proof of Conference readers", "code": None, "percent": 12},
            attendance=400,
            attendanceLabel="Under 500",
            image=film["image"] or "/conference-images/bitcoin-film-fest-2026-card.webp",
            imageJpg=film["imageJpg"] or "/conference-images/bitcoin-film-fest-2026-card.jpg",
            summary="Bitcoin FilmFest 2027 is the fifth edition of Warsaw’s Bitcoin cinema festival, held at Kinoteka in the Palace of Culture and Science.",
        )
        film["slug"] = "bitcoin-film-fest-2027"
        film["id"] = "bitcoin-film-fest-2027"
        film["path"] = "/conferences/bitcoin-film-fest-2027.html"

    # Add Adopting Bitcoin Arnhem if missing.
    if not any(c["name"] == "Adopting Bitcoin Arnhem" for c in conferences):
        conferences.append(
            {
                "id": "adopting-bitcoin-arnhem-2027",
                "slug": "adopting-bitcoin-arnhem-2027",
                "path": "/conferences/adopting-bitcoin-arnhem-2027.html",
                "name": "Adopting Bitcoin Arnhem",
                "dateLabel": "May 28–29, 2027",
                "startDate": "2027-05-28",
                "endDate": "2027-05-29",
                "datePrecision": "day",
                "city": "Arnhem",
                "state": "",
                "country": "Netherlands",
                "venue": "Koepelgevangenis",
                "discount": None,
                "ticketUrl": "https://nl27.adoptingbitcoin.org",
                "speakers": [],
                "attendance": 750,
                "attendanceLabel": "500–1,000",
                "format": "In-Person",
                "image": "/conference-images/noderunners-conference-2026.webp",
                "imageJpg": None,
                "recentlyAdded": "September 3, 2026",
                "active": True,
                "pinned": False,
                "blogSlug": None,
                "summary": "Adopting Bitcoin Arnhem is a two-day gathering focused on using bitcoin as money, hosted in the world’s longest-running local bitcoin economy.",
                "faqs": [],
            }
        )

    # Fix Bitcoin Day Naples 2027 ticket URL, venue, and speakers from the official site.
    naples = next((c for c in conferences if c["name"] == "Bitcoin Day Naples 2027"), None)
    if naples:
        naples.update(
            ticketUrl="https://bitcoinday.io/",
            venue="Naples Beach Club, A Four Seasons Resort",
            city="Naples",
            state="Florida",
            country="United States",
            attendance=200,
            attendanceLabel="~200",
            summary="BitcoinDay Naples 2027 is a one-day, high-signal Bitcoin event at the Naples Beach Club, A Four Seasons Resort.",
        )
        naples["slug"] = "bitcoin-day-naples-2027"
        naples["id"] = "bitcoin-day-naples-2027"
        naples["path"] = "/conferences/bitcoin-day-naples-2027.html"

    # Ensure dedicated slugs for other 2027 events that previously lacked pages.
    rename = {
        "Max & Stacy Golf Invitational 2027": "max-stacy-golf-invitational-2027",
        "Heatpunk Summit 2027": "heatpunk-summit-2027",
        "Sound Money Soiree 2027": "sound-money-soiree-2027",
        "Oslo Freedom Forum 2027": "oslo-freedom-forum-2027",
        "Bitcoin MENA 2027": "bitcoin-mena",
    }
    for conf in conferences:
        if conf["name"] in rename:
            conf["slug"] = rename[conf["name"]]
            conf["id"] = conf["slug"]
            conf["path"] = f"/conferences/{conf['slug']}.html"
        if conf["name"] == "Oslo Freedom Forum 2027":
            conf["image"] = "/conference-images/olso-freedom-forum-2027-card.webp"
            conf["venue"] = conf["venue"] or "Oslo"
        if conf["name"] == "The Sovereign Summit 2027":
            conf["pinned"] = True

    # Preserve the existing Bitcoin MENA URL and Bitcoin 2028 page.
    if not any(c["slug"] == "bitcoin-2028" for c in conferences):
        conferences.append(
            {
                "id": "bitcoin-2028",
                "slug": "bitcoin-2028",
                "path": "/conferences/bitcoin-2028.html",
                "name": "Bitcoin 2028",
                "dateLabel": "2028 · dates TBA",
                "startDate": "2028-01-01",
                "endDate": "2028-12-31",
                "datePrecision": "year",
                "city": "",
                "state": "",
                "country": "United States",
                "venue": "To be announced",
                "discount": {"label": "Use code FOMO for 10% OFF", "code": "FOMO", "percent": 10},
                "ticketUrl": "https://b.tc/conference",
                "speakers": [],
                "attendance": None,
                "attendanceLabel": "",
                "format": "In-Person",
                "image": "/conferences/images/bitcoin-2028.webp",
                "imageJpg": None,
                "recentlyAdded": "",
                "active": True,
                "pinned": False,
                "blogSlug": "bitcoin-2028-guide",
                "summary": "Bitcoin 2028 details have not been announced yet. This page tracks confirmed dates, location, and ticket discounts as they are released.",
                "faqs": [],
            }
        )

    # Attach extracted SEO copy from existing detail pages where the slug already existed.
    existing_pages = {p.stem: p for p in (ROOT / "conferences").glob("*.html")}
    for conf in conferences:
        page = existing_pages.get(conf["slug"])
        if not page and conf["slug"] == "bitcoin-mena":
            page = existing_pages.get("bitcoin-mena")
        if page:
            extra = extract_conference_page(page)
            conf["seoTitle"] = extra["seoTitle"]
            conf["description"] = extra["description"]
            conf["aboutHtml"] = extra["aboutHtml"]
            if extra["faqs"]:
                conf["faqs"] = extra["faqs"]
        if not conf.get("summary"):
            loc = ", ".join([p for p in [conf["city"], conf["state"], conf["country"]] if p])
            conf["summary"] = f"{conf['name']} takes place {conf['dateLabel']}" + (f" in {loc}." if loc else ".")
        if not conf.get("description"):
            conf["description"] = conf["summary"]
        if not conf.get("seoTitle"):
            conf["seoTitle"] = f"{conf['name']} | Proof of Conference"
        if conf["slug"] == "btc-prague":
            # Keep the historical 2026 URL, but make the copy accurate now that the event is past.
            conf["seoTitle"] = "BTC Prague 2026 | Tickets, Speakers & 10% Discount Code"
            conf["description"] = "BTC Prague 2026 ran June 11-13 at PVA Expo Praha. The next edition is BTC Prague 2027 on May 6-8. Use code FOMO for 10% off when tickets are available."

    # Generate default FAQs for pages that lack them.
    for conf in conferences:
        if conf["faqs"]:
            continue
        loc = ", ".join([p for p in [conf["city"], conf["state"], conf["country"]] if p]) or "the announced location"
        faqs = [
            {
                "question": f"When is {conf['name']}?",
                "answer": f"{conf['name']} is scheduled for {conf['dateLabel']}.",
            },
            {
                "question": f"Where is {conf['name']}?",
                "answer": f"{conf['name']} is listed in {loc}"
                + (f" at {conf['venue']}." if conf["venue"] else "."),
            },
        ]
        if conf.get("discount") and conf["discount"].get("code"):
            faqs.append(
                {
                    "question": f"How do I get a discount on {conf['name']} tickets?",
                    "answer": f"Use promo code {conf['discount']['code']} at checkout"
                    + (f" for {conf['discount']['percent']}% off." if conf["discount"].get("percent") else "."),
                }
            )
        elif conf.get("discount") and conf["discount"].get("percent"):
            faqs.append(
                {
                    "question": f"Is there a discount for {conf['name']}?",
                    "answer": conf["discount"]["label"],
                }
            )
        conf["faqs"] = faqs

    conferences.sort(key=lambda c: (c["startDate"] or "9999", c["name"]))

    featured = []
    with (ROOT / "Bitcoin Conference List - Featured Speakers.csv").open(newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            featured.append({"name": row["Speakers"].strip(), "featured": bool(row.get("Featured"))})

    ads = []
    with (ROOT / "poc-ad-list - Sheet1.csv").open(newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            if (row.get("Active") or "").strip().lower() != "yes":
                continue
            image = row["Image URL"].strip()
            ads.append(
                {
                    "name": row["Ad Name"].strip(),
                    "image": f"/{image}" if image and not image.startswith("http") else image,
                    "url": row["Link URL"].strip(),
                    "position": int(row["Position"]),
                }
            )

    posts = []
    for path in sorted((ROOT / "blog").glob("*.html")):
        if path.name == "index.html":
            continue
        post = extract_blog_post(path)
        posts.append(post)
        (BLOG_OUT / f"{post['slug']}.json").write_text(json.dumps(post, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Preserve the midwest guide that lived under /conferences/.
    midwest = ROOT / "conferences" / "midwest-bitcoin-summit-2026-guide.html"
    if midwest.exists():
        extra = extract_blog_post(midwest)
        extra["slug"] = "midwest-bitcoin-summit-2026-guide"
        extra["path"] = "/conferences/midwest-bitcoin-summit-2026-guide.html"
        extra["canonical"] = "https://www.proofofconference.com/blog/midwest-bitcoin-summit-2026-guide.html"
        (DATA / "midwest-conference-guide.json").write_text(json.dumps(extra, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    speakers_index = defaultdict(list)
    for conf in conferences:
        if not conf["active"]:
            continue
        for speaker in conf["speakers"]:
            speakers_index[speaker].append(conf["slug"])

    (DATA / "conferences.json").write_text(json.dumps(conferences, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "ads.json").write_text(json.dumps(ads, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "featured-speakers.json").write_text(json.dumps(featured, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "blog-index.json").write_text(
        json.dumps(
            [
                {
                    "slug": p["slug"],
                    "path": p["path"],
                    "title": p["title"],
                    "description": p["description"],
                    "excerpt": p["excerpt"],
                    "datePublished": p["datePublished"],
                    "image": p["image"],
                    "lang": p["lang"],
                }
                for p in sorted(posts, key=lambda p: p["datePublished"], reverse=True)
            ],
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (DATA / "speakers.json").write_text(
        json.dumps(
            [
                {"name": name, "conferences": slugs, "count": len(slugs)}
                for name, slugs in sorted(speakers_index.items(), key=lambda item: (-len(item[1]), item[0].lower()))
            ],
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print(f"Wrote {len(conferences)} conferences, {len(posts)} posts, {len(ads)} ads, {len(speakers_index)} speakers")


if __name__ == "__main__":
    main()

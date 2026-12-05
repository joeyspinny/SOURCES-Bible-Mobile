#!/usr/bin/env python3
"""
Fetch and compile public-domain Historical English Bible Translations into
compact per-chapter JSON shards under:
  - /home/antigravity/bible-sources-mobile/public/bible-text/history/
  - /home/antigravity/bible-sources-app/public/bible-text/history/ (mirrored)

Chronological English propagation chain (all 100% Public Domain):
  1. tyndale (1526/1530) - William Tyndale Bible (Pentateuch, Jonah, and full NT)
  2. geneva  (1599)      - Geneva Bible (all 66 books)
  3. kjv     (1611/1769) - King James Version (all 66 books / 31,102 verses)
  4. ylt     (1862/1898) - Young's Literal Translation (all 66 books / 31,102 verses)
  5. asv     (1901)      - American Standard Version (all 66 books)

Network note: forces IPv4 (AF_INET) in urllib to avoid IPv6 stalls on VMs.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import socket
import urllib.request
from pathlib import Path
from typing import Any, Dict, List

# Force IPv4 for reliable raw GitHub / getbible downloads
_orig_getaddrinfo = socket.getaddrinfo


def _ipv4_getaddrinfo(
    host: Any, port: Any, family: int = 0, type: int = 0, proto: int = 0, flags: int = 0
) -> Any:
    return _orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)


socket.getaddrinfo = _ipv4_getaddrinfo

MOBILE_ROOT = Path(__file__).resolve().parent.parent
APP_ROOT = Path("/home/antigravity/bible-sources-app")

MANIFEST_PATH = MOBILE_ROOT / "public" / "bible-text" / "manifest.json"
BSB_DIR = MOBILE_ROOT / "public" / "bible-text" / "bsb"

MOBILE_HISTORY_DIR = MOBILE_ROOT / "public" / "bible-text" / "history"
APP_HISTORY_DIR = APP_ROOT / "public" / "bible-text" / "history"

CACHE_DIR = Path("/tmp/hist_bible_cache")
PROBE_DIR = Path("/tmp/hist_bible_probe")

SOURCES = {
    "tyndale": (
        "getbible_tyndale.json",
        "https://api.getbible.net/v2/tyndale.json",
    ),
    "geneva": (
        "Geneva1599.json",
        "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/Geneva1599.json",
    ),
    "kjv": (
        "KJV.json",
        "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/KJV.json",
    ),
    "ylt": (
        "YLT.json",
        "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/YLT.json",
    ),
    "asv": (
        "ASV.json",
        "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/ASV.json",
    ),
}

EDITIONS_MANIFEST = {
    "editions": [
        {
            "id": "tyndale",
            "name": "Tyndale Bible",
            "shortName": "Tyndale",
            "year": 1526,
            "eraNote": "First English NT translated directly from Greek (Erasmus's Textus Receptus) plus Pentateuch & Jonah from Hebrew; shaped ~83% of KJV NT wording.",
            "license": "Public Domain",
        },
        {
            "id": "geneva",
            "name": "Geneva Bible",
            "shortName": "Geneva",
            "year": 1599,
            "eraNote": "Reformation study Bible with chapter & verse numbers; read by Shakespeare and the Pilgrims.",
            "license": "Public Domain",
        },
        {
            "id": "kjv",
            "name": "King James Version",
            "shortName": "KJV",
            "year": 1611,
            "eraNote": "Authorized Version based on Masoretic Hebrew & Byzantine Textus Receptus before Sinaiticus, Vaticanus, or DSS were discovered.",
            "license": "Public Domain",
        },
        {
            "id": "ylt",
            "name": "Young's Literal Translation",
            "shortName": "YLT",
            "year": 1862,
            "eraNote": "Hyper-literal 19th-century rendering preserving Hebrew & Greek verb tenses and grammatical structure.",
            "license": "Public Domain",
        },
        {
            "id": "asv",
            "name": "American Standard Version",
            "shortName": "ASV",
            "year": 1901,
            "eraNote": "First major English revision integrating 4th-century Codex Sinaiticus & Vaticanus — direct parent of RSV (1952) and ESV (2001).",
            "license": "Public Domain",
        },
    ]
}


def download_cached(url: str, filename: str) -> Path:
    probe_candidate = PROBE_DIR / filename
    if probe_candidate.exists() and probe_candidate.stat().st_size > 0:
        return probe_candidate

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    dest = CACHE_DIR / filename
    if dest.exists() and dest.stat().st_size > 0:
        return dest

    print(f"Downloading {url} -> {dest} ...", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "CodexAndScroll/1.0"})
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return dest


def clean_verse_text(edition_id: str, raw: str) -> str:
    text = re.sub(r"\s+", " ", (raw or "")).strip()
    if not text:
        return ""
    if edition_id == "asv":
        # Fix CrossWire/scrollmapper missing closing bracket on [Selah / [Higgaion. Selah
        text = re.sub(r"\[(Selah|Higgaion\. Selah)(?!\])", r"[\1]", text)
    return text


def load_scrollmapper_edition(
    edition_id: str, path: Path, book_ids: List[str]
) -> Dict[str, Dict[str, Dict[str, str]]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    books = raw.get("books", [])
    if len(books) != 66:
        raise ValueError(f"{edition_id}: expected 66 books, got {len(books)}")

    out: Dict[str, Dict[str, Dict[str, str]]] = {}
    for book_id, book_obj in zip(book_ids, books):
        chapters_map: Dict[str, Dict[str, str]] = {}
        for ch_obj in book_obj.get("chapters", []):
            ch_key = str(ch_obj["chapter"])
            verses_map: Dict[str, str] = {}
            for v_obj in ch_obj.get("verses", []):
                cleaned = clean_verse_text(edition_id, v_obj.get("text", ""))
                if cleaned:
                    verses_map[str(v_obj["verse"])] = cleaned
            if verses_map:
                chapters_map[ch_key] = verses_map
        out[book_id] = chapters_map
    return out


def load_tyndale_edition(
    path: Path, book_ids: List[str]
) -> Dict[str, Dict[str, Dict[str, str]]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    out: Dict[str, Dict[str, Dict[str, str]]] = {}
    for book_obj in raw.get("books", []):
        nr = int(book_obj["nr"])
        if not (1 <= nr <= 66):
            continue
        book_id = book_ids[nr - 1]
        chapters_map: Dict[str, Dict[str, str]] = {}
        for ch_obj in book_obj.get("chapters", []):
            ch_key = str(ch_obj["chapter"])
            verses_map: Dict[str, str] = {}
            for v_obj in ch_obj.get("verses", []):
                cleaned = clean_verse_text("tyndale", v_obj.get("text", ""))
                if cleaned:
                    verses_map[str(v_obj["verse"])] = cleaned
            if verses_map:
                chapters_map[ch_key] = verses_map
        out[book_id] = chapters_map
    return out


def dump_compact_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(obj, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def build_history_corpus(mirror_to_app: bool = True) -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    book_ids: List[str] = list(manifest["books"].keys())
    if len(book_ids) != 66:
        raise ValueError(f"Expected 66 books in {MANIFEST_PATH}, got {len(book_ids)}")

    # Download all 5 historical editions
    edition_paths = {
        ed_id: download_cached(url, fname)
        for ed_id, (fname, url) in SOURCES.items()
    }

    editions_data: Dict[str, Dict[str, Dict[str, Dict[str, str]]]] = {
        "tyndale": load_tyndale_edition(edition_paths["tyndale"], book_ids),
        "geneva": load_scrollmapper_edition("geneva", edition_paths["geneva"], book_ids),
        "kjv": load_scrollmapper_edition("kjv", edition_paths["kjv"], book_ids),
        "ylt": load_scrollmapper_edition("ylt", edition_paths["ylt"], book_ids),
        "asv": load_scrollmapper_edition("asv", edition_paths["asv"], book_ids),
    }

    edition_order = [e["id"] for e in EDITIONS_MANIFEST["editions"]]

    if MOBILE_HISTORY_DIR.exists():
        shutil.rmtree(MOBILE_HISTORY_DIR)
    MOBILE_HISTORY_DIR.mkdir(parents=True, exist_ok=True)

    dump_compact_json(MOBILE_HISTORY_DIR / "manifest.json", EDITIONS_MANIFEST)

    total_chapters = 0
    total_verses = 0
    edition_verse_counts = {ed_id: 0 for ed_id in edition_order}
    min_editions_per_verse = 99
    max_chapter_bytes = 0

    for book_id in book_ids:
        bsb_book = json.loads((BSB_DIR / f"{book_id}.json").read_text(encoding="utf-8"))
        bsb_chapters: Dict[str, Dict[str, str]] = bsb_book["chapters"]

        for ch_key, bsb_verses in bsb_chapters.items():
            ch_num = int(ch_key)
            merged_verses: Dict[str, Dict[str, str]] = {}

            for v_key in bsb_verses.keys():
                v_entry: Dict[str, str] = {}
                for ed_id in edition_order:
                    txt = (
                        editions_data[ed_id]
                        .get(book_id, {})
                        .get(ch_key, {})
                        .get(v_key, "")
                    )
                    if txt:
                        v_entry[ed_id] = txt
                        edition_verse_counts[ed_id] += 1
                if not v_entry:
                    raise ValueError(f"No historical verses found for {book_id} {ch_key}:{v_key}")
                min_editions_per_verse = min(min_editions_per_verse, len(v_entry))
                merged_verses[v_key] = v_entry
                total_verses += 1

            payload = {
                "bookId": book_id,
                "chapter": ch_num,
                "verses": merged_verses,
            }
            out_path = MOBILE_HISTORY_DIR / book_id / f"{ch_num}.json"
            dump_compact_json(out_path, payload)
            max_chapter_bytes = max(max_chapter_bytes, out_path.stat().st_size)
            total_chapters += 1

    print(
        f"Built {total_chapters} chapters / {total_verses} verses across {len(book_ids)} books "
        f"(min editions/verse={min_editions_per_verse}, max chapter file={max_chapter_bytes / 1024:.1f} KB)"
    )
    for ed_id in edition_order:
        print(f"  - {ed_id}: {edition_verse_counts[ed_id]} verses")

    if mirror_to_app and APP_ROOT.exists():
        if APP_HISTORY_DIR.exists():
            shutil.rmtree(APP_HISTORY_DIR)
        shutil.copytree(MOBILE_HISTORY_DIR, APP_HISTORY_DIR)
        print(f"Mirrored identically to {APP_HISTORY_DIR}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build historical English Bible translation corpus")
    parser.add_argument(
        "--no-mirror",
        action="store_true",
        help="Skip mirroring to /home/antigravity/bible-sources-app/public/bible-text/history/",
    )
    args = parser.parse_args()
    build_history_corpus(mirror_to_app=not args.no_mirror)


if __name__ == "__main__":
    main()

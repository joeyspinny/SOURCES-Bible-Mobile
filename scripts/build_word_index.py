#!/usr/bin/env python3
"""Build sharded English & Strong's word-concordance search indices for Codex & Scroll mobile."""

from __future__ import annotations

import json
import re
import string
from collections import Counter, defaultdict
from pathlib import Path

SOURCE_APP_DIR = Path("/home/antigravity/bible-sources-app")
MOBILE_APP_DIR = Path("/home/antigravity/bible-sources-mobile")

DATASET_PATH = SOURCE_APP_DIR / "src" / "data" / "bibleDataset.json"
BSB_DIR = SOURCE_APP_DIR / "public" / "bible-text" / "bsb"
ORIGINAL_DIR = SOURCE_APP_DIR / "public" / "bible-text" / "original"
OUT_DIR = MOBILE_APP_DIR / "public" / "search-index"

# Ultra-common function words capped at MAX_FUNCTION_WORD_HITS to keep shards small and fast,
# while every meaningful noun, verb, adjective, name, and theological term retains 100% of hits.
MAX_FUNCTION_WORD_HITS = 400
FUNCTION_WORDS = {
    "the", "and", "of", "to", "in", "you", "a", "he", "for", "will", "i", "is",
    "his", "that", "they", "not", "with", "your", "from", "all", "be", "but",
    "who", "him", "it", "them", "on", "so", "as", "my", "have", "are", "by",
    "their", "this", "were", "was", "when", "had", "or", "at", "me", "we",
    "she", "her", "an", "if", "has", "out", "up", "there", "then", "no", "do",
    "one", "what", "into", "been", "our", "us", "its", "which", "would",
    "shall", "may", "can", "could", "did", "does", "am", "being", "those",
    "these", "than", "about", "over", "also", "now", "more", "before", "after",
    "because", "through", "against", "upon", "unto", "among", "let", "o", "yet",
}

TOKEN_SPLIT_RE = re.compile(r"[^A-Za-z'’]+")
POSSESSIVE_RE = re.compile(r"['’]s?$")
STRONGS_PREFIX_RE = re.compile(r"^([HG])(\d)")


def normalize_english_token(raw: str) -> str:
    cleaned = POSSESSIVE_RE.sub("", raw).replace("'", "").replace("’", "").lower()
    if not cleaned or not cleaned.isalpha():
        return ""
    return cleaned


def strongs_shard_key(code: str) -> str:
    m = STRONGS_PREFIX_RE.match(code)
    if m:
        return f"{m.group(1)}{m.group(2)}"
    return "other"


def main() -> None:
    with DATASET_PATH.open("r", encoding="utf-8") as f:
        dataset = json.load(f)

    books_sorted = sorted(dataset["books"], key=lambda b: b["order"])
    if len(books_sorted) != 66:
        raise RuntimeError(f"Expected 66 books in bibleDataset.json, found {len(books_sorted)}")

    meta_books = []
    en_hits: dict[str, list[list[int]]] = defaultdict(list)

    strongs_hits: dict[str, list[list[int]]] = defaultdict(list)
    strongs_counts: Counter[str] = Counter()
    strongs_forms: dict[str, Counter[tuple[str, str, str]]] = defaultdict(Counter)
    strongs_glosses: dict[str, Counter[str]] = defaultdict(Counter)

    total_verses = 0

    for idx, book in enumerate(books_sorted):
        book_id = book["id"]
        meta_books.append(
            {
                "idx": idx,
                "id": book_id,
                "name": book["name"],
                "abbr": book["abbreviation"],
                "testament": book["testament"],
            }
        )

        # 1. Index BSB English text
        bsb_path = BSB_DIR / f"{book_id}.json"
        with bsb_path.open("r", encoding="utf-8") as f:
            bsb_data = json.load(f)

        chapters = bsb_data.get("chapters", {})
        for ch_key in sorted(chapters.keys(), key=lambda x: int(x)):
            ch_num = int(ch_key)
            verses = chapters[ch_key]
            for v_key in sorted(verses.keys(), key=lambda x: int(x)):
                v_num = int(v_key)
                total_verses += 1
                text = verses[v_key] or ""
                seen_words: set[str] = set()
                for raw_tok in TOKEN_SPLIT_RE.split(text):
                    word = normalize_english_token(raw_tok)
                    if word and word not in seen_words:
                        seen_words.add(word)
                        en_hits[word].append([idx, ch_num, v_num])

        # 2. Index Original Hebrew / Aramaic / Greek Strong's corpus
        orig_path = ORIGINAL_DIR / f"{book_id}.json"
        with orig_path.open("r", encoding="utf-8") as f:
            orig_data = json.load(f)

        orig_chapters = orig_data.get("chapters", {})
        for ch_key in sorted(orig_chapters.keys(), key=lambda x: int(x)):
            ch_num = int(ch_key)
            verses = orig_chapters[ch_key]
            for v_key in sorted(verses.keys(), key=lambda x: int(x)):
                v_num = int(v_key)
                v_data = verses[v_key] or {}
                seen_strongs: set[str] = set()
                for w in v_data.get("words", []):
                    code = (w.get("strongs") or "").strip()
                    if not code:
                        continue
                    strongs_counts[code] += 1
                    orig_form = (w.get("orig") or "").strip()
                    ancient_form = (w.get("ancient") or "").strip()
                    translit_form = (w.get("translit") or "").strip()
                    gloss_form = (w.get("gloss") or "").strip().rstrip(".,;:")
                    strongs_forms[code][(orig_form, ancient_form, translit_form)] += 1
                    if gloss_form:
                        strongs_glosses[code][gloss_form] += 1
                    if code not in seen_strongs:
                        seen_strongs.add(code)
                        strongs_hits[code].append([idx, ch_num, v_num])

    # Prepare output directories
    en_out_dir = OUT_DIR / "en"
    strongs_out_dir = OUT_DIR / "strongs"
    en_out_dir.mkdir(parents=True, exist_ok=True)
    strongs_out_dir.mkdir(parents=True, exist_ok=True)

    # Shard English words by first lowercase letter a-z
    en_shards: dict[str, dict[str, object]] = {ch: {} for ch in string.ascii_lowercase}
    for word in sorted(en_hits.keys()):
        hits = en_hits[word]
        first = word[0]
        if first not in en_shards:
            continue
        if word in FUNCTION_WORDS and len(hits) > MAX_FUNCTION_WORD_HITS:
            en_shards[first][word] = {
                "truncatedTotal": len(hits),
                "hits": hits[:MAX_FUNCTION_WORD_HITS],
            }
        else:
            en_shards[first][word] = hits

    for letter, payload in en_shards.items():
        out_path = en_out_dir / f"{letter}.json"
        with out_path.open("w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    # Shard Strong's lemmas by H0..H9, G0..G9, other
    strongs_shards: dict[str, dict[str, object]] = defaultdict(dict)
    # Ensure standard shards always exist even if sparse
    for prefix in [*(f"H{i}" for i in range(10)), *(f"G{i}" for i in range(10)), "other"]:
        strongs_shards[prefix] = {}

    for code in sorted(strongs_hits.keys()):
        shard = strongs_shard_key(code)
        top_form = strongs_forms[code].most_common(1)[0][0]
        top_gloss = strongs_glosses[code].most_common(1)[0][0] if strongs_glosses[code] else ""
        strongs_shards[shard][code] = {
            "orig": top_form[0],
            "ancient": top_form[1],
            "translit": top_form[2],
            "gloss": top_gloss,
            "count": strongs_counts[code],
            "hits": strongs_hits[code],
        }

    for shard_name, payload in strongs_shards.items():
        out_path = strongs_out_dir / f"{shard_name}.json"
        with out_path.open("w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    # Write meta.json
    meta = {
        "books": meta_books,
        "totalVerses": total_verses,
        "indexedEnglishWords": len(en_hits),
        "indexedStrongsCount": len(strongs_hits),
    }
    meta_path = OUT_DIR / "meta.json"
    with meta_path.open("w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"Built search index in {OUT_DIR}: "
        f"{len(meta_books)} books, {total_verses} verses, "
        f"{len(en_hits)} English words, {len(strongs_hits)} Strong's lemmas."
    )


if __name__ == "__main__":
    main()

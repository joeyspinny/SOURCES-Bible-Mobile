#!/usr/bin/env python3
"""Fetch & compile complete Hebrew, Aramaic & Greek Strong's Lexicon shards.

Sources (open-licensed):
- STEPBible TBESH (CC BY 4.0) — Hebrew & Aramaic Extended Strong's Lexicon
- STEPBible TBESG (CC BY 4.0) — Greek Extended Strong's Lexicon
- OpenScriptures Strong's Dictionaries (Public Domain / CC-BY-SA) — pronunciation & derivation metadata

Outputs sharded JSON files H0.json..H9.json and G0.json..G9.json to:
- /home/antigravity/bible-sources-mobile/public/lexicon/
- /home/antigravity/bible-sources-app/public/lexicon/
"""

from __future__ import annotations

import argparse
import glob
import html
import json
import re
import shutil
import subprocess
import unicodedata
from collections import defaultdict
from pathlib import Path
from typing import Any

MOBILE_LEXICON_DIR = Path("/home/antigravity/bible-sources-mobile/public/lexicon")
APP_LEXICON_DIR = Path("/home/antigravity/bible-sources-app/public/lexicon")
ORIGINAL_CORPUS_DIR = Path("/home/antigravity/bible-sources-mobile/public/bible-text/original")
CACHE_DIR = Path("/tmp/lexicon_sources")

SOURCES = {
    "TBESH.txt": "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/TBESH%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Hebrew%20-%20STEPBible.org%20CC%20BY.txt",
    "TBESG.txt": "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Lexicons/TBESG%20-%20Translators%20Brief%20lexicon%20of%20Extended%20Strongs%20for%20Greek%20-%20STEPBible.org%20CC%20BY.txt",
    "strongs-hebrew.js": "https://raw.githubusercontent.com/openscriptures/strongs/master/hebrew/strongs-hebrew-dictionary.js",
    "strongs-greek.js": "https://raw.githubusercontent.com/openscriptures/strongs/master/greek/strongs-greek-dictionary.js",
}

ESTRONG_RE = re.compile(r"^([HG])(\d+)([a-zA-Z]?)$")
BR_TAG_RE = re.compile(r"<\s*(?:br|lb)\s*/?\s*>", re.IGNORECASE)
HTML_TAG_RE = re.compile(r"</?(?:ref|b|i|re|author|date|a|greek|note|def|corr|span|p)\b[^>]*>", re.IGNORECASE)
OUTLINE_PREFIX_RE = re.compile(r"(?:^|\n)\s*__+")
TRAILING_MARKER_RE = re.compile(r"(?:\s*†\s*|\s*\((?:AS|ML|LSJ|MD)\)\s*)+$")
MULTI_SPACE_RE = re.compile(r"[ \t]{2,}")
MULTI_NL_RE = re.compile(r"\n{3,}")


def fetch_sources(refresh: bool = False) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    for filename, url in SOURCES.items():
        dest = CACHE_DIR / filename
        if dest.exists() and dest.stat().st_size > 0 and not refresh:
            continue
        print(f"Fetching {filename} via curl -4...")
        subprocess.run(
            ["curl", "-4", "-fsSL", url, "-o", str(dest)],
            check=True,
        )


def strip_marks(text: str) -> str:
    """Strip Hebrew niqqud/cantillation & Greek diacritics for fuzzy lemma matching."""
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) not in ("Mn", "Cf"))


def canonical_strongs(prefix: str, num: int) -> str:
    return f"{prefix}{num:04d}"


def shard_name(prefix: str, num: int) -> str:
    # 0000..0999 -> 0, 1000..1999 -> 1, ..., 9000..9999 -> 9, 10000+ wraps mod 10
    return f"{prefix}{(num // 1000) % 10}"


def parse_step_tsv(path: Path) -> dict[str, list[dict[str, str]]]:
    grouped: dict[str, list[dict[str, str]]] = defaultdict(list)
    with path.open("r", encoding="utf-8-sig") as f:
        header_seen = False
        for raw_line in f:
            line = raw_line.rstrip("\r\n")
            if line.startswith("eStrong#\tdStrong") or line.startswith("eStrong\tdStrong"):
                header_seen = True
                continue
            if not header_seen or not line.strip() or line.startswith("$") or line.startswith("="):
                continue
            parts = line.split("\t")
            if len(parts) < 7:
                continue
            estrong = parts[0].strip()
            m = ESTRONG_RE.match(estrong)
            if not m:
                continue
            prefix = m.group(1)
            num = int(m.group(2))
            suffix = m.group(3)
            canon = canonical_strongs(prefix, num)
            dstrong = parts[1].strip()
            ustrong = parts[2].strip()
            lemma = parts[3].strip()
            translit = parts[4].strip()
            morph = parts[5].strip()
            gloss = parts[6].strip()
            meaning = parts[7].strip() if len(parts) > 7 else ""
            if len(meaning) >= 2 and meaning.startswith('"') and meaning.endswith('"') and meaning.count('"') == 2:
                meaning = meaning[1:-1].strip()
            grouped[canon].append(
                {
                    "eStrong": estrong,
                    "suffix": suffix,
                    "dStrong": dstrong,
                    "uStrong": ustrong,
                    "lemma": lemma,
                    "translit": translit,
                    "morph": morph,
                    "gloss": gloss,
                    "meaning": meaning,
                    "num": str(num),
                    "prefix": prefix,
                }
            )
    return grouped


def parse_openscriptures(path: Path, prefix: str) -> dict[str, dict[str, Any]]:
    text = path.read_text(encoding="utf-8")
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError(f"Could not find JSON object in {path}")
    raw = json.loads(text[start : end + 1])
    out: dict[str, dict[str, Any]] = {}
    for key, val in raw.items():
        m = re.match(r"^[HG](\d+)", key)
        if not m:
            continue
        canon = canonical_strongs(prefix, int(m.group(1)))
        out[canon] = val
    return out


def clean_html_definition(raw: str) -> str:
    if not raw:
        return ""
    s = raw.strip()
    s = BR_TAG_RE.sub("\n", s)
    s = HTML_TAG_RE.sub("", s)
    s = html.unescape(s)
    # Clean STEP outline markers like __1., __I., __(a)
    lines: list[str] = []
    for line in s.splitlines():
        cleaned = re.sub(r"^\s*__+", "", line).strip()
        cleaned = re.sub(r"^§\s*", "", cleaned)
        cleaned = MULTI_SPACE_RE.sub(" ", cleaned)
        if cleaned:
            lines.append(cleaned)
    s = "\n".join(lines)
    # Remove trailing Abbott-Smith / LSJ source markers
    s = TRAILING_MARKER_RE.sub("", s).strip()
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = MULTI_NL_RE.sub("\n\n", s)
    return s.strip()


def clean_os_text(raw: str) -> str:
    if not raw:
        return ""
    s = raw.strip()
    s = s.replace("{", "").replace("}", "")
    s = re.sub(r"\bGalilea\b", "Galilee", s)
    s = re.sub(r"\[(?:idiom|phrase)\]\s*", "", s)
    s = re.sub(r"\bX\s+", "", s)
    s = MULTI_SPACE_RE.sub(" ", s).strip()
    return s


def map_single_morph(code: str) -> str:
    c = code.strip()
    if not c:
        return ""
    if c == "Prefix":
        return "Prefix"
    if c == "Suffix":
        return "Suffix"
    if c == "Punct.":
        return "Punctuation"
    if re.match(r"^[OPSp][ps][123][cmf]$", c):
        return "Pronominal Suffix"
    if c.startswith("Os") or c.startswith("Op") or c.startswith("Ps") or c.startswith("Pp") or c.startswith("Ss") or c.startswith("Sp"):
        return "Pronominal Suffix"

    # Strip language prefix H:, A:, G:, N:
    lang_prefix = ""
    rest = c
    if ":" in c:
        lang_prefix, rest = c.split(":", 1)

    if lang_prefix == "N":
        if rest.endswith("G") or "LG" in rest or "PG" in rest or "TG" in rest:
            return "Adjective / Proper Noun"
        if rest.endswith("-P") or rest == "N-P":
            return "Proper Noun (Person)"
        if rest.endswith("-L") or rest == "N-L":
            return "Proper Noun (Location)"
        if rest.endswith("-T") or rest == "N-T":
            return "Proper Noun (Title)"
        if rest.startswith("A"):
            return "Adjective / Proper Noun"
        return "Proper Noun"

    # Non-N tags
    base = rest.upper()
    if base == "V":
        return "Verb"
    if base.startswith("N-M/F"):
        return "Noun (Masculine/Feminine)"
    if base.startswith("N-M/N"):
        return "Noun (Masculine/Neuter)"
    if base.startswith("N-M"):
        return "Noun (Masculine)"
    if base.startswith("N-F"):
        return "Noun (Feminine)"
    if base.startswith("N-N"):
        return "Noun (Neuter)"
    if base.startswith("N"):
        return "Noun"
    if base == "A-NUI":
        return "Adjective / Numeral"
    if base == "A--C":
        return "Adjective (Comparative)"
    if base == "A--S":
        return "Adjective (Superlative)"
    if base.startswith("A"):
        return "Adjective"
    if base.startswith("ADV"):
        return "Adverb"
    if base.startswith("PREP"):
        return "Preposition"
    if base.startswith("CONJ"):
        return "Conjunction"
    if base in ("INJ", "INTJ"):
        return "Interjection"
    if base in ("INTG", "PRT-I", "I"):
        return "Interrogative"
    if base in ("NEG", "PRT-N"):
        return "Negative Particle"
    if base in ("PART", "PRT"):
        return "Particle"
    if base.startswith("COND"):
        return "Conditional Particle"
    if base in ("DEMP", "D"):
        return "Demonstrative Pronoun"
    if base in ("RELP", "R"):
        return "Relative Pronoun"
    if base in ("INDP", "X"):
        return "Indefinite Pronoun"
    if base == "C-":
        return "Reciprocal Pronoun"
    if base.startswith("F-"):
        return "Reflexive Pronoun"
    if base.startswith("S-"):
        return "Possessive Pronoun"
    if base in ("K", "Q"):
        return "Correlative Pronoun"
    if base.startswith("PERP") or base == "P" or base.startswith("P-"):
        return "Personal Pronoun"
    if base == "T":
        return "Definite Article"
    return ""


def map_part_of_speech(morph: str) -> str:
    m = morph.strip()
    if not m:
        return ""
    if " / " in m or "/ " in m:
        parts = [map_single_morph(p) for p in re.split(r"\s*/\s*", m)]
        seen: list[str] = []
        for p in parts:
            if p and p not in seen:
                seen.append(p)
        return " / ".join(seen)
    if " + " in m or "+" in m:
        parts = [map_single_morph(p) for p in re.split(r"\s*\+\s*", m)]
        seen = []
        for p in parts:
            if p and p not in seen:
                seen.append(p)
        if len(seen) <= 2:
            return " + ".join(seen)
        return "Phrase / Compound"
    return map_single_morph(m)


def detect_language(prefix: str, primary: dict[str, str], all_rows: list[dict[str, str]], os_entry: dict[str, Any] | None) -> str:
    if prefix == "G":
        return "Greek"
    morph = primary["morph"]
    if morph.startswith("A:"):
        return "Aramaic"
    if morph.startswith("H:"):
        return "Hebrew"
    # Proper nouns (N:...) or prefixes: check other rows or definition/OS derivation
    if any(r["morph"].startswith("A:") for r in all_rows):
        return "Aramaic"
    meaning_l = primary["meaning"].lower()
    if meaning_l.startswith("aramaic of") or ("aramaic equivalent" not in meaning_l and "(aramaic)" in meaning_l):
        return "Aramaic"
    if os_entry:
        deriv = os_entry.get("derivation", "")
        if deriv.startswith("(Aramaic)") or deriv.startswith("(Chaldee)"):
            return "Aramaic"
    return "Hebrew"


def select_primary_row(rows: list[dict[str, str]], os_entry: dict[str, Any] | None) -> dict[str, str]:
    if len(rows) == 1:
        return rows[0]

    candidates = rows
    if os_entry and os_entry.get("lemma"):
        os_skel = strip_marks(os_entry["lemma"])
        matched = []
        for r in rows:
            lem_parts = [strip_marks(p.strip()) for p in r["lemma"].split(",")]
            if os_skel in lem_parts or strip_marks(r["lemma"]) == os_skel:
                matched.append(r)
        if matched:
            candidates = matched

    def sort_key(r: dict[str, str]) -> tuple[int, int, int]:
        is_part_of = 1 if "a Part of" in r["dStrong"] else 0
        has_suffix = 1 if r["suffix"] else 0
        is_place = 1 if r["morph"].startswith("N:N--L") else 0
        return (is_part_of, has_suffix, is_place)

    return sorted(candidates, key=sort_key)[0]


def build_short_def(primary: dict[str, str], full_def: str, os_entry: dict[str, Any] | None) -> str:
    gloss = primary["gloss"].strip().rstrip(".,;")
    os_def = clean_os_text(os_entry.get("strongs_def", "")) if os_entry else ""
    os_def = os_def.strip(" .;:")

    if not gloss:
        if os_def:
            return os_def[:120]
        # Fallback: extract concise English text from full_def (e.g. "= πλάνης, a wanderer")
        for line in full_def.splitlines():
            clean_ln = re.sub(r"^=\s*[^\s,]+,?\s*", "", line).strip()
            if clean_ln and re.search(r"[A-Za-z]{2,}", clean_ln) and not clean_ln.startswith("[in LXX"):
                # Take text after the first lemma/grammar line or up to colon/period
                if re.match(r"^[\u0370-\u03ff\u1f00-\u1fff,\s-]+$", clean_ln):
                    continue
                first = re.split(r"[:.;]", clean_ln)[0].strip()
                if re.search(r"[A-Za-z]{2,}", first):
                    return first[:90]
        return full_def[:90]

    # Proper nouns with etymological meaning in § line (e.g. Joshua = "Jehovah is salvation")
    if primary["morph"].startswith("N:"):
        m_eq = re.search(r'=\s*"([^"]{2,48})"', full_def)
        if m_eq:
            etym = m_eq.group(1)
            candidate = f'{gloss} ("{etym}")'
            if len(candidate) <= 84:
                return candidate

    # If gloss is short (1-2 words), enrich cleanly from numbered sense 1) or OS strongs_def
    if len(gloss.split()) <= 2:
        m_num = re.search(r"(?:^|\n)1\)\s+([^\n(]{3,65})", full_def)
        if m_num:
            sense1 = m_num.group(1).strip(" .,;:")
            if sense1.lower().startswith(gloss.lower()) and len(sense1) > len(gloss):
                return sense1
        if os_def:
            gloss_l = gloss.lower().lstrip("to ")
            os_l = os_def.lower()
            if os_l != gloss.lower() and os_l != gloss_l:
                if (os_l.startswith(gloss.lower()) or os_l.startswith(gloss_l)) and len(os_def) <= 72:
                    return os_def[0].upper() + os_def[1:] if gloss[0].isupper() else os_def
                first_clause = re.split(r"[;]", os_def)[0].strip(" .,")
                combined = f"{gloss}; {first_clause}"
                if len(combined) <= 84 and "\n" not in combined:
                    return combined
        # Fallback for Greek entries with numbered senses "1. ... 2. ..."
        senses = re.findall(r"(?:^|\n)(?:[123]\.|[I]+\.)\s+([^\n:]{3,40})", full_def)
        if len(senses) >= 2:
            cleaned_senses = []
            for sn in senses[:3]:
                part = re.split(r"[,:;]", sn)[0].strip()
                if part and part.lower() not in [c.lower() for c in cleaned_senses]:
                    cleaned_senses.append(part)
            if cleaned_senses:
                joined = "; ".join(cleaned_senses)
                if len(joined) <= 84:
                    return joined

    return gloss


def build_full_def(
    primary: dict[str, str],
    rows: list[dict[str, str]],
    os_entry: dict[str, Any] | None,
) -> str:
    blocks: list[str] = []
    seen_blocks: set[str] = set()

    def add_block(text: str) -> None:
        norm = re.sub(r"\s+", " ", text).strip().lower()
        if norm and norm not in seen_blocks:
            seen_blocks.add(norm)
            blocks.append(text.strip())

    primary_clean = clean_html_definition(primary["meaning"])
    if primary_clean:
        add_block(primary_clean)

    # Merge distinct senses from sibling rows that share the same lemma (e.g. H7462b/c/d, G0001G/H)
    primary_skel = strip_marks(primary["lemma"])
    for r in rows:
        if r is primary:
            continue
        if strip_marks(r["lemma"]) != primary_skel:
            continue
        sub_clean = clean_html_definition(r["meaning"])
        if not sub_clean:
            continue
        sub_lines = [ln for ln in sub_clean.splitlines() if ln.strip()]
        unique_lines: list[str] = []
        existing_text = "\n".join(blocks).lower()
        for ln in sub_lines:
            if ln.strip().lower() not in existing_text:
                unique_lines.append(ln)
        if unique_lines and len(blocks) < 4:
            add_block("\n".join(unique_lines))

    # If OpenScriptures strongs_def adds helpful plain-English nuance not already covered
    if os_entry and os_entry.get("strongs_def"):
        os_def = clean_os_text(os_entry["strongs_def"]).strip(" .;")
        if os_def:
            existing_lower = "\n".join(blocks).lower()
            if os_def.lower() not in existing_lower and len(os_def) > 12:
                if len("\n".join(blocks)) < 360:
                    add_block(f"Strong's: {os_def}.")

    return unicodedata.normalize("NFC", "\n\n".join(blocks).strip())


def clean_derivation(os_entry: dict[str, Any] | None) -> str | None:
    if not os_entry:
        return None
    raw = os_entry.get("derivation", "")
    if not raw:
        return None
    s = clean_os_text(raw).strip().rstrip(";").strip()
    return unicodedata.normalize("NFC", s) if s else None


def compile_lexicon() -> dict[str, dict[str, dict[str, Any]]]:
    tbesh = parse_step_tsv(CACHE_DIR / "TBESH.txt")
    tbesg = parse_step_tsv(CACHE_DIR / "TBESG.txt")
    osh = parse_openscriptures(CACHE_DIR / "strongs-hebrew.js", "H")
    osg = parse_openscriptures(CACHE_DIR / "strongs-greek.js", "G")

    shards: dict[str, dict[str, dict[str, Any]]] = {
        f"{p}{d}": {} for p in ("H", "G") for d in range(10)
    }

    for prefix, step_map, os_map in (("H", tbesh, osh), ("G", tbesg, osg)):
        all_keys = sorted(set(step_map.keys()) | set(os_map.keys()))
        for canon in all_keys:
            num = int(canon[1:])
            rows = step_map.get(canon, [])
            os_entry = os_map.get(canon)
            if not rows and os_entry:
                lemma = os_entry.get("lemma", "")
                translit = os_entry.get("xlit") or os_entry.get("translit") or ""
                short_def = clean_os_text(os_entry.get("strongs_def", ""))[:100]
                full_def = clean_os_text(os_entry.get("strongs_def", ""))
                lang = "Greek" if prefix == "G" else "Hebrew"
                pos = ""
            else:
                primary = select_primary_row(rows, os_entry)
                lemma = primary["lemma"]
                translit = primary["translit"] or (
                    (os_entry.get("xlit") or os_entry.get("translit") or "") if os_entry else ""
                )
                lang = detect_language(prefix, primary, rows, os_entry)
                pos = map_part_of_speech(primary["morph"])
                full_def = build_full_def(primary, rows, os_entry)
                short_def = build_short_def(primary, full_def, os_entry)

            entry: dict[str, Any] = {
                "strongs": canon,
                "language": lang,
                "lemma": unicodedata.normalize("NFC", lemma),
                "translit": unicodedata.normalize("NFC", translit),
            }
            if os_entry and os_entry.get("pron"):
                entry["pronunciation"] = os_entry["pron"].strip()
            if pos:
                entry["partOfSpeech"] = pos
            entry["shortDef"] = unicodedata.normalize("NFC", short_def)
            entry["fullDef"] = full_def or unicodedata.normalize("NFC", short_def)
            deriv = clean_derivation(os_entry)
            if deriv:
                entry["derivation"] = deriv

            sname = shard_name(prefix, num)
            shards[sname][canon] = entry

    return shards


def write_and_mirror(shards: dict[str, dict[str, dict[str, Any]]]) -> None:
    for target_dir in (MOBILE_LEXICON_DIR, APP_LEXICON_DIR):
        target_dir.mkdir(parents=True, exist_ok=True)
        for old_file in target_dir.glob("*.json"):
            old_file.unlink()

    for sname, entries in sorted(shards.items()):
        payload = json.dumps(entries, ensure_ascii=False, separators=(",", ":"))
        (MOBILE_LEXICON_DIR / f"{sname}.json").write_text(payload, encoding="utf-8")

    # Mirror identically to bible-sources-app/public/lexicon/
    for src_file in MOBILE_LEXICON_DIR.glob("*.json"):
        shutil.copy2(src_file, APP_LEXICON_DIR / src_file.name)


def verify_corpus_and_spotchecks(shards: dict[str, dict[str, dict[str, Any]]]) -> None:
    flat: dict[str, dict[str, Any]] = {}
    for sdata in shards.values():
        flat.update(sdata)

    lang_counts = {"Hebrew": 0, "Aramaic": 0, "Greek": 0}
    for entry in flat.values():
        lang_counts[entry["language"]] += 1

    print(
        f"Total compiled lemmas: {len(flat)} "
        f"(Hebrew={lang_counts['Hebrew']}, Aramaic={lang_counts['Aramaic']}, Greek={lang_counts['Greek']})"
    )

    # Verify 100% coverage of all Strong's codes in bible-text/original
    corpus_codes: set[str] = set()
    for p in glob.glob(str(ORIGINAL_CORPUS_DIR / "*" / "*.json")):
        with open(p, "r", encoding="utf-8") as f:
            d = json.load(f)
        for v in d.get("verses", {}).values():
            for w in v.get("words", []):
                s = w.get("strongs")
                if s:
                    corpus_codes.add(s)

    missing = sorted(corpus_codes - set(flat.keys()))
    print(f"Bible corpus unique Strong's: {len(corpus_codes)} | Missing: {len(missing)}")
    if missing:
        raise RuntimeError(f"Missing Strong's codes from lexicon: {missing[:20]}")

    # Integrity checks across all entries
    empty_fields = [
        k for k, v in flat.items()
        if not v.get("lemma") or not v.get("shortDef") or not v.get("fullDef")
    ]
    leftover_html = [
        k for k, v in flat.items()
        if re.search(r"</?(?:br|lb|ref|b|i|re|author|date|a|greek|note|def|corr|span|p)\b", v.get("fullDef", ""), re.I)
    ]
    print(f"Integrity check: empty_fields={len(empty_fields)}, leftover_html={len(leftover_html)}")
    if empty_fields or leftover_html:
        raise RuntimeError(f"Integrity check failed: empty={empty_fields[:5]}, html={leftover_html[:5]}")

    # Print shard sizes
    total_bytes = 0
    for sname in sorted(shards):
        p = MOBILE_LEXICON_DIR / f"{sname}.json"
        sz = p.stat().st_size
        total_bytes += sz
        print(f"  {sname}.json: {len(shards[sname]):4d} entries, {sz / 1024:6.1f} KB")
    print(f"Total lexicon size: {total_bytes / (1024 * 1024):.2f} MB")

    # Spot-checks
    for code in ("G1057", "G3056", "H3091", "H7462", "H0216"):
        e = flat.get(code)
        print(f"\n--- Spot-check {code} ---")
        print(json.dumps(e, ensure_ascii=False, indent=2)[:700])


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch & compile sharded Strong's lexicon.")
    parser.add_argument("--refresh", action="store_true", help="Re-download source lexicons.")
    args = parser.parse_args()

    fetch_sources(refresh=args.refresh)
    shards = compile_lexicon()
    write_and_mirror(shards)
    verify_corpus_and_spotchecks(shards)


if __name__ == "__main__":
    main()

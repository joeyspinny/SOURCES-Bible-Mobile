/**
 * Zero-dependency Koine / Erasmian Greek phonetic syllable pronunciation guide.
 * Produces readable stress-marked syllable guides (e.g. λόγου -> "LO-goo", Θεός -> "theh-OS").
 */

const GREEK_CHAR_RE = /[\u0370-\u03ff\u1f00-\u1fff]/;

const COMBINING_ACUTE = '\u0301';
const COMBINING_GRAVE = '\u0300';
const COMBINING_CIRCUMFLEX = '\u0342';
const COMBINING_CIRCUMFLEX_ALT = '\u0302';
const COMBINING_ROUGH = '\u0314';
const COMBINING_DIAERESIS = '\u0308';
const COMBINING_IOTA_SUB = '\u0345';

const VOWELS = new Set(['α', 'ε', 'η', 'ι', 'ο', 'υ', 'ω']);
const DIPHTHONGS = new Set(['αι', 'ει', 'οι', 'υι', 'αυ', 'ευ', 'ηυ', 'ου']);

// Greek consonant clusters that stay together as a syllable onset
const ONSET_CLUSTERS = new Set([
  'βλ', 'βρ', 'γλ', 'γν', 'γρ', 'δρ', 'θλ', 'θν', 'θρ',
  'κλ', 'κν', 'κρ', 'κτ', 'μν', 'πλ', 'πν', 'πρ', 'πτ',
  'σβ', 'σγ', 'σθ', 'σκ', 'σμ', 'σπ', 'στ', 'σφ', 'σχ',
  'τλ', 'τμ', 'τρ', 'φθ', 'φλ', 'φρ', 'χθ', 'χλ', 'χρ',
  'στρ', 'σπρ', 'σκρ', 'σκλ', 'σπλ',
]);

interface ParsedLetter {
  base: string;
  isVowel: boolean;
  hasStress: boolean;
  hasRough: boolean;
  hasDiaeresis: boolean;
  hasIotaSub: boolean;
}

interface NucleusToken {
  kind: 'vowel';
  key: string; // e.g. 'α', 'ου', 'ει'
  hasStress: boolean;
  hasRough: boolean;
}

interface ConsonantToken {
  kind: 'cons';
  ch: string;
  hasRough: boolean;
}

type PhonToken = NucleusToken | ConsonantToken;

function parseGreekWord(raw: string): ParsedLetter[] {
  const nfd = raw.normalize('NFD');
  const letters: ParsedLetter[] = [];

  for (const ch of nfd) {
    if (ch >= '\u0300' && ch <= '\u036f') {
      const last = letters[letters.length - 1];
      if (!last) continue;
      if (
        ch === COMBINING_ACUTE ||
        ch === COMBINING_GRAVE ||
        ch === COMBINING_CIRCUMFLEX ||
        ch === COMBINING_CIRCUMFLEX_ALT
      ) {
        last.hasStress = true;
      } else if (ch === COMBINING_ROUGH) {
        last.hasRough = true;
      } else if (ch === COMBINING_DIAERESIS) {
        last.hasDiaeresis = true;
      } else if (ch === COMBINING_IOTA_SUB) {
        last.hasIotaSub = true;
      }
      continue;
    }

    const lower = ch.toLowerCase().replace(/[ςϲ]/g, 'σ');
    if (!GREEK_CHAR_RE.test(lower)) continue;

    // Map archaic sigma/stigma/digamma if encountered, ignore non-letters
    letters.push({
      base: lower,
      isVowel: VOWELS.has(lower),
      hasStress: false,
      hasRough: false,
      hasDiaeresis: false,
      hasIotaSub: false,
    });
  }

  return letters;
}

function tokenizeLetters(letters: ParsedLetter[]): PhonToken[] {
  const tokens: PhonToken[] = [];
  let i = 0;

  while (i < letters.length) {
    const cur = letters[i];
    if (!cur.isVowel) {
      tokens.push({ kind: 'cons', ch: cur.base, hasRough: cur.hasRough });
      i += 1;
      continue;
    }

    const next = letters[i + 1];
    if (
      next &&
      next.isVowel &&
      !next.hasDiaeresis &&
      !cur.hasIotaSub &&
      // In Greek, a real diphthong never puts breathing/stress on its first vowel
      !cur.hasStress &&
      !cur.hasRough &&
      DIPHTHONGS.has(cur.base + next.base)
    ) {
      tokens.push({
        kind: 'vowel',
        key: cur.base + next.base,
        hasStress: next.hasStress,
        hasRough: next.hasRough,
      });
      i += 2;
      continue;
    }

    tokens.push({
      kind: 'vowel',
      key: cur.base,
      hasStress: cur.hasStress,
      hasRough: cur.hasRough,
    });
    i += 1;
  }

  return tokens;
}

interface Syllable {
  onset: string;
  nucleus: string;
  coda: string;
  hasStress: boolean;
  hasRough: boolean;
}

function syllabify(tokens: PhonToken[]): Syllable[] {
  const vowelIndices: number[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].kind === 'vowel') vowelIndices.push(i);
  }

  if (vowelIndices.length === 0) {
    const cons = tokens.map((t) => (t.kind === 'cons' ? t.ch : '')).join('');
    return [{ onset: cons, nucleus: '', coda: '', hasStress: false, hasRough: false }];
  }

  const syllables: Syllable[] = vowelIndices.map((vIdx) => {
    const vt = tokens[vIdx] as NucleusToken;
    return {
      onset: '',
      nucleus: vt.key,
      coda: '',
      hasStress: vt.hasStress,
      hasRough: vt.hasRough,
    };
  });

  // Leading consonants before first vowel
  const firstV = vowelIndices[0];
  let lead = '';
  let leadRough = false;
  for (let i = 0; i < firstV; i += 1) {
    const ct = tokens[i] as ConsonantToken;
    lead += ct.ch;
    if (ct.hasRough) leadRough = true;
  }
  syllables[0].onset = lead;
  if (leadRough) syllables[0].hasRough = true;

  // Intervocalic consonants
  for (let s = 0; s < vowelIndices.length - 1; s += 1) {
    const start = vowelIndices[s] + 1;
    const end = vowelIndices[s + 1];
    let cluster = '';
    for (let i = start; i < end; i += 1) {
      cluster += (tokens[i] as ConsonantToken).ch;
    }

    if (cluster.length === 0) {
      continue;
    } else if (cluster.length === 1) {
      syllables[s + 1].onset = cluster;
    } else if (ONSET_CLUSTERS.has(cluster)) {
      syllables[s + 1].onset = cluster;
    } else if (cluster.length === 3 && ONSET_CLUSTERS.has(cluster.slice(1))) {
      syllables[s].coda = cluster[0];
      syllables[s + 1].onset = cluster.slice(1);
    } else {
      syllables[s].coda = cluster.slice(0, cluster.length - 1);
      syllables[s + 1].onset = cluster.slice(cluster.length - 1);
    }
  }

  // Trailing consonants after last vowel
  const lastV = vowelIndices[vowelIndices.length - 1];
  let trail = '';
  for (let i = lastV + 1; i < tokens.length; i += 1) {
    trail += (tokens[i] as ConsonantToken).ch;
  }
  syllables[syllables.length - 1].coda = trail;

  return syllables;
}

function renderConsonants(cluster: string, isOnset: boolean, nextCodaChar = ''): string {
  if (!cluster) return '';
  let out = '';
  for (let i = 0; i < cluster.length; i += 1) {
    const ch = cluster[i];
    const next = cluster[i + 1] || nextCodaChar;

    if (ch === 'γ' && (next === 'γ' || next === 'κ' || next === 'ξ' || next === 'χ')) {
      out += 'ng';
      continue;
    }

    switch (ch) {
      case 'β':
        out += 'b';
        break;
      case 'γ':
        out += 'g';
        break;
      case 'δ':
        out += 'd';
        break;
      case 'ζ':
        out += 'z';
        break;
      case 'θ':
        out += 'th';
        break;
      case 'κ':
        out += 'k';
        break;
      case 'λ':
        out += 'l';
        break;
      case 'μ':
        out += 'm';
        break;
      case 'ν':
        out += 'n';
        break;
      case 'ξ':
        out += 'ks';
        break;
      case 'π':
        out += 'p';
        break;
      case 'ρ':
        out += 'r';
        break;
      case 'σ':
        out += 's';
        break;
      case 'τ':
        out += 't';
        break;
      case 'φ':
        out += 'f';
        break;
      case 'χ':
        out += 'kh';
        break;
      case 'ψ':
        out += 'ps';
        break;
      default:
        if (isOnset || ch) out += ch;
        break;
    }
  }
  return out;
}

function renderVowel(key: string, hasCoda: boolean, isFinalSyllable: boolean): string {
  switch (key) {
    case 'αι':
      return 'ay';
    case 'ει':
      return 'ay';
    case 'οι':
      return 'oy';
    case 'υι':
      return 'wee';
    case 'αυ':
      return 'ow';
    case 'ευ':
    case 'ηυ':
      return hasCoda ? 'ef' : 'yoo';
    case 'ου':
      return 'oo';
    case 'α':
      return hasCoda ? 'a' : 'ah';
    case 'ε':
      return 'eh';
    case 'η':
      return 'ay';
    case 'ι':
      return 'ee';
    case 'ο':
      if (hasCoda) return 'o';
      return isFinalSyllable ? 'oh' : 'o';
    case 'υ':
      return hasCoda ? 'u' : 'oo';
    case 'ω':
      return 'oh';
    default:
      return key;
  }
}

function singleWordToPhonetic(word: string): string {
  const letters = parseGreekWord(word);
  if (letters.length === 0) return '';

  const tokens = tokenizeLetters(letters);
  const syllables = syllabify(tokens);

  const rendered = syllables.map((syl, idx) => {
    const isFinal = idx === syllables.length - 1;
    const nextOnsetFirst = syllables[idx + 1]?.onset[0] ?? '';

    let onsetStr = renderConsonants(syl.onset, true);
    if (syl.hasRough) {
      if (syl.onset === 'ρ') {
        onsetStr = 'rh';
      } else if (!onsetStr.startsWith('h')) {
        onsetStr = `h${onsetStr}`;
      }
    }

    const vowelStr = renderVowel(syl.nucleus, syl.coda.length > 0, isFinal);
    const codaStr = renderConsonants(syl.coda, false, nextOnsetFirst);

    const joined = `${onsetStr}${vowelStr}${codaStr}`;
    return syl.hasStress ? joined.toUpperCase() : joined.toLowerCase();
  });

  return rendered.filter(Boolean).join('-');
}

/**
 * Convert an accented Greek word (or multi-word phrase) into a readable
 * Koine/Erasmian phonetic pronunciation guide with stressed syllables capitalized.
 *
 * Examples:
 * - `λόγου` -> `LO-goo`
 * - `Θεός` -> `theh-OS`
 * - `Ἰησοῦ` -> `ee-ay-SOO`
 * - `ἐγένετο` -> `eh-GEH-neh-toh`
 * - `ἀρχῇ` -> `ar-KHAY`
 */
export function greekToPhonetic(orig: string, translit?: string): string {
  const raw = String(orig || '').trim();
  if (!raw || !GREEK_CHAR_RE.test(raw)) {
    return String(translit || raw || '').trim();
  }

  const parts = raw
    .split(/[\s·,;:.!?()[\]«»"']+/)
    .map((p) => singleWordToPhonetic(p))
    .filter(Boolean);

  if (parts.length > 0) {
    return parts.join(' ');
  }

  return String(translit || raw).trim();
}

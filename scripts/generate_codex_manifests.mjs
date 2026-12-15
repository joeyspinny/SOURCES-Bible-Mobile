#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DATASET_PATH = path.join(ROOT, 'src/data/bibleDataset.json');
const PIXEL_MAP_DIR = path.join(ROOT, 'public/pixel-map');
const VAT_IMG_DIR = path.join(ROOT, 'public/images/vaticanus');
const LEN_IMG_DIR = path.join(ROOT, 'public/images/leningrad');
const SIN_IMG_DIR = path.join(ROOT, 'public/images/sinaiticus');
const OUT_VAT_PATH = path.join(ROOT, 'public/bible-text/codex-vaticanus-folios.json');
const OUT_LEN_PATH = path.join(ROOT, 'public/bible-text/leningrad-codex-folios.json');
const OUT_SIN_PATH = path.join(ROOT, 'public/bible-text/codex-sinaiticus-folios.json');

const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf8'));
const bookMetaById = new Map();
for (const b of dataset.books || []) {
  bookMetaById.set(b.id, {
    id: b.id,
    name: b.name,
    abbr: b.abbreviation || b.name,
  });
}

const VATICANUS_SECTIONS = [
  {
    id: 'gospels',
    label: 'Gospels',
    books: ['matthew', 'mark', 'luke', 'john'],
  },
  {
    id: 'acts',
    label: 'Acts',
    books: ['acts'],
  },
  {
    id: 'catholic-epistles',
    label: 'Catholic Epistles',
    books: ['james', '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude'],
  },
  {
    id: 'pauline-epistles',
    label: 'Pauline Epistles',
    books: [
      'romans',
      '1-corinthians',
      '2-corinthians',
      'galatians',
      'ephesians',
      'philippians',
      'colossians',
      '1-thessalonians',
      '2-thessalonians',
      'hebrews',
      '1-timothy',
      '2-timothy',
      'titus',
      'philemon',
    ],
  },
  {
    id: 'apocalypse',
    label: 'Revelation',
    books: ['revelation'],
  },
];

const VATICANUS_LACUNAE = {
  '1-timothy':
    'Lost in antiquity after p.1518 (Pastoral Epistles perished with the final quires of Vat.gr.1209).',
  '2-timothy':
    'Lost in antiquity after p.1518 (Pastoral Epistles perished with the final quires of Vat.gr.1209).',
  titus:
    'Lost in antiquity after p.1518 (Pastoral Epistles perished with the final quires of Vat.gr.1209).',
  philemon:
    'Lost in antiquity after p.1518 (Philemon perished with the final quires of Vat.gr.1209).',
  revelation:
    'Lost in antiquity after p.1518 (supplied later in Vat.gr.1209 by a 15th-century minuscule supplement).',
};

const LENINGRAD_SECTIONS = [
  {
    id: 'torah',
    label: 'Torah',
    books: ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy'],
  },
  {
    id: 'neviim',
    label: "Nevi'im (Prophets)",
    books: [
      'joshua',
      'judges',
      '1-samuel',
      '2-samuel',
      '1-kings',
      '2-kings',
      'isaiah',
      'jeremiah',
      'ezekiel',
      'hosea',
      'joel',
      'amos',
      'obadiah',
      'jonah',
      'micah',
      'nahum',
      'habakkuk',
      'zephaniah',
      'haggai',
      'zechariah',
      'malachi',
    ],
  },
  {
    id: 'ketuvim',
    label: 'Ketuvim (Writings)',
    books: [
      '1-chronicles',
      '2-chronicles',
      'psalms',
      'job',
      'proverbs',
      'ruth',
      'song-of-solomon',
      'ecclesiastes',
      'lamentations',
      'esther',
      'daniel',
      'ezra',
      'nehemiah',
    ],
  },
];

const SINAITICUS_SECTIONS = [
  {
    id: 'gospels',
    label: 'Gospels',
    books: ['matthew', 'mark', 'luke', 'john'],
  },
  {
    id: 'pauline-epistles',
    label: 'Pauline Epistles',
    books: [
      'romans',
      '1-corinthians',
      '2-corinthians',
      'galatians',
      'ephesians',
      'philippians',
      'colossians',
      '1-thessalonians',
      '2-thessalonians',
      'hebrews',
      '1-timothy',
      '2-timothy',
      'titus',
      'philemon',
    ],
  },
  {
    id: 'acts',
    label: 'Acts',
    books: ['acts'],
  },
  {
    id: 'catholic-epistles',
    label: 'Catholic Epistles',
    books: ['james', '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude'],
  },
  {
    id: 'revelation',
    label: 'Revelation',
    books: ['revelation'],
  },
];

const vatPhysicalBookOrder = new Map();
{
  let idx = 0;
  for (const sec of VATICANUS_SECTIONS) {
    for (const b of sec.books) {
      vatPhysicalBookOrder.set(b, idx++);
    }
  }
}

const lenPhysicalBookOrder = new Map();
{
  let idx = 0;
  for (const sec of LENINGRAD_SECTIONS) {
    for (const b of sec.books) {
      lenPhysicalBookOrder.set(b, idx++);
    }
  }
}

const sinPhysicalBookOrder = new Map();
{
  let idx = 0;
  for (const sec of SINAITICUS_SECTIONS) {
    for (const b of sec.books) {
      sinPhysicalBookOrder.set(b, idx++);
    }
  }
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function median(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function parseVaticanusFolioOrder(folio) {
  const m = /^p\.(\d+)$/i.exec(folio);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

function parseLeningradFolioOrder(folio) {
  const m = /^(\d+)([rv])$/i.exec(folio);
  if (!m) return Number.MAX_SAFE_INTEGER;
  return Number(m[1]) * 2 + (m[2].toLowerCase() === 'v' ? 1 : 0);
}

function computeColBoundsPct(witnesses, isRtl) {
  const byCol = new Map();
  for (const w of witnesses) {
    const col = Number(w.column);
    if (!Number.isFinite(col) || col <= 0) continue;
    if (!byCol.has(col)) byCol.set(col, []);
    byCol.get(col).push(w);
  }

  const medians = new Map();
  for (const [col, ws] of byCol) {
    const centers = [];
    for (const w of ws) {
      for (const wd of w.words || []) {
        if (wd?.pct && Number.isFinite(wd.pct.x) && Number.isFinite(wd.pct.w)) {
          centers.push(wd.pct.x + wd.pct.w / 2);
        }
      }
    }
    if (centers.length > 0) medians.set(col, median(centers));
  }

  const bounds = [];
  const colsSorted = [...byCol.keys()].sort((a, b) => a - b);

  for (const col of colsSorted) {
    const ws = byCol.get(col);
    const myMed = medians.get(col);
    const xs = [];
    const x2s = [];

    for (const w of ws) {
      for (const wd of w.words || []) {
        if (!wd?.pct || !Number.isFinite(wd.pct.x) || !Number.isFinite(wd.pct.w)) continue;
        const cx = wd.pct.x + wd.pct.w / 2;
        let closestCol = col;
        let bestDist = myMed !== undefined ? Math.abs(cx - myMed) : 0;
        for (const [otherCol, otherMed] of medians) {
          const d = Math.abs(cx - otherMed);
          if (d < bestDist) {
            bestDist = d;
            closestCol = otherCol;
          }
        }
        if (closestCol === col) {
          xs.push(wd.pct.x);
          x2s.push(wd.pct.x + wd.pct.w);
        }
      }
    }

    if (xs.length > 0) {
      xs.sort((a, b) => a - b);
      x2s.sort((a, b) => a - b);
      const xMin = xs.length >= 16 ? percentile(xs, 0.02) : xs[0];
      const xMax = x2s.length >= 16 ? percentile(x2s, 0.98) : x2s[x2s.length - 1];
      bounds.push({
        col,
        xMin: round1(Math.max(0, xMin)),
        xMax: round1(Math.min(100, xMax)),
      });
    }
  }

  // Ensure adjacent reading-order columns remain cleanly non-overlapping at their gutter midpoint
  for (let i = 0; i < bounds.length - 1; i += 1) {
    const curr = bounds[i];
    const next = bounds[i + 1];
    if (isRtl) {
      // RTL: col 1 (right) has larger x than col 2 (left)
      if (curr.xMin <= next.xMax) {
        const mid = round1((curr.xMin + next.xMax) / 2);
        curr.xMin = round1(mid + 0.2);
        next.xMax = round1(mid - 0.2);
      }
    } else {
      // LTR: col 1 (left) has smaller x than col 2 (right)
      if (curr.xMax >= next.xMin) {
        const mid = round1((curr.xMax + next.xMin) / 2);
        curr.xMax = round1(mid - 0.2);
        next.xMin = round1(mid + 0.2);
      }
    }
  }

  return bounds;
}

function buildSpans(records, bookOrderMap) {
  // Deduplicate verses and sort in authentic physical reading order
  const uniqueVerses = new Map();
  for (const r of records) {
    const key = `${r.bookId}:${r.chapter}:${r.verse}`;
    if (!uniqueVerses.has(key)) {
      uniqueVerses.set(key, {
        bookId: r.bookId,
        bookName: r.bookName,
        chapter: r.chapter,
        verse: r.verse,
      });
    }
  }

  const sorted = [...uniqueVerses.values()].sort((a, b) => {
    const ba = bookOrderMap.get(a.bookId) ?? 999;
    const bb = bookOrderMap.get(b.bookId) ?? 999;
    if (ba !== bb) return ba - bb;
    if (a.chapter !== b.chapter) return a.chapter - b.chapter;
    return a.verse - b.verse;
  });

  const spans = [];
  for (const item of sorted) {
    const last = spans[spans.length - 1];
    if (
      last &&
      last.bookId === item.bookId &&
      last.chapter === item.chapter &&
      item.verse <= last.endVerse + 1
    ) {
      last.endVerse = Math.max(last.endVerse, item.verse);
    } else {
      spans.push({
        bookId: item.bookId,
        bookName: item.bookName,
        chapter: item.chapter,
        startVerse: item.verse,
        endVerse: item.verse,
      });
    }
  }

  return { spans, uniqueVerseCount: sorted.length };
}

function formatSummaryRef(spans) {
  if (spans.length === 0) return '';
  const first = spans[0];
  const last = spans[spans.length - 1];

  const firstMeta = bookMetaById.get(first.bookId);
  const lastMeta = bookMetaById.get(last.bookId);
  const firstFull = firstMeta?.name || first.bookName;
  const firstAbbr = firstMeta?.abbr || firstFull;
  const lastAbbr = lastMeta?.abbr || last.bookName;

  if (first.bookId === last.bookId) {
    if (first.chapter === last.chapter) {
      if (first.startVerse === last.endVerse) {
        return `${firstFull} ${first.chapter}:${first.startVerse}`;
      }
      return `${firstFull} ${first.chapter}:${first.startVerse}–${last.endVerse}`;
    }
    return `${firstFull} ${first.chapter}:${first.startVerse}–${last.chapter}:${last.endVerse}`;
  }

  return `${firstAbbr} ${first.chapter}:${first.startVerse}–${lastAbbr} ${last.chapter}:${last.endVerse}`;
}

function buildManifest({
  codexId,
  title,
  subtitle,
  direction,
  language,
  sectionsSpec,
  lacunaNotes,
  endLacuna,
  bookOrderMap,
  imgDir,
  folioMap,
  folioSortFn,
  labelFn,
}) {
  const isRtl = direction === 'rtl';
  const sortedFolios = [...folioMap.entries()].sort((a, b) => folioSortFn(a[0], b[0]));

  const folios = sortedFolios.map(([folio, bucket], index) => {
    const { witnesses, verseRecords, shardSet, imagePath, imageWidth, imageHeight, wordCount } =
      bucket;

    // Verify imagePath exists on disk
    const diskPath = path.join(ROOT, 'public', imagePath.replace(/^\/+/, ''));
    if (!fs.existsSync(diskPath)) {
      throw new Error(`Missing image on disk for ${codexId} ${folio}: ${diskPath}`);
    }
    const baseName = path.basename(imagePath);
    if (!fs.existsSync(path.join(imgDir, baseName))) {
      throw new Error(`Image ${baseName} not in expected dir ${imgDir}`);
    }

    const colBoundsPct = computeColBoundsPct(witnesses, isRtl);
    const columns = colBoundsPct.length;
    const { spans, uniqueVerseCount } = buildSpans(verseRecords, bookOrderMap);

    // Sort pixelMapShards in physical book + chapter order
    const pixelMapShards = [...shardSet].sort((a, b) => {
      const [ba, ca] = a.split('/');
      const [bb, cb] = b.split('/');
      const oa = bookOrderMap.get(ba) ?? 999;
      const ob = bookOrderMap.get(bb) ?? 999;
      if (oa !== ob) return oa - ob;
      return Number(ca) - Number(cb);
    });

    return {
      folio,
      label: labelFn(folio),
      index,
      imagePath,
      imageWidth,
      imageHeight,
      columns,
      colBoundsPct,
      spans,
      pixelMapShards,
      verseCount: uniqueVerseCount,
      wordCount,
      summaryRef: formatSummaryRef(spans),
    };
  });

  // Compute section book folio ranges directly from sorted physical folios
  const bookFolioRange = new Map();
  for (const f of folios) {
    const booksOnFolio = new Set(f.spans.map((s) => s.bookId));
    for (const bookId of booksOnFolio) {
      if (!bookFolioRange.has(bookId)) {
        bookFolioRange.set(bookId, {
          firstFolio: f.folio,
          lastFolio: f.folio,
          folioCount: 1,
        });
      } else {
        const rec = bookFolioRange.get(bookId);
        rec.lastFolio = f.folio;
        rec.folioCount += 1;
      }
    }
  }

  const sections = sectionsSpec.map((sec) => ({
    id: sec.id,
    label: sec.label,
    books: sec.books.map((bookId) => {
      const meta = bookMetaById.get(bookId);
      const bookName = meta?.name || bookId;
      const range = bookFolioRange.get(bookId);
      if (!range) {
        return {
          bookId,
          bookName,
          firstFolio: null,
          lastFolio: null,
          folioCount: 0,
          isLacuna: true,
          lacunaNote:
            lacunaNotes?.[bookId] || `${bookName} is absent from surviving leaves of ${title}.`,
        };
      }
      return {
        bookId,
        bookName,
        firstFolio: range.firstFolio,
        lastFolio: range.lastFolio,
        folioCount: range.folioCount,
      };
    }),
  }));

  const manifest = {
    codexId,
    title,
    subtitle,
    direction,
    language,
    totalFolios: folios.length,
    sections,
    ...(endLacuna ? { endLacuna } : {}),
    folios,
  };

  return manifest;
}

function main() {
  const vatFolios = new Map();
  const lenFolios = new Map();
  const sinFolios = new Map();

  const bookDirs = fs
    .readdirSync(PIXEL_MAP_DIR)
    .filter((d) => fs.statSync(path.join(PIXEL_MAP_DIR, d)).isDirectory());

  for (const bookId of bookDirs) {
    const bookDir = path.join(PIXEL_MAP_DIR, bookId);
    const meta = bookMetaById.get(bookId);
    const bookName = meta?.name || bookId;
    const files = fs.readdirSync(bookDir).filter((f) => f.endsWith('.json'));

    for (const file of files) {
      const chapter = Number(file.replace('.json', ''));
      const shardKey = `${bookId}/${chapter}`;
      const data = JSON.parse(fs.readFileSync(path.join(bookDir, file), 'utf8'));

      for (const [verseStr, witnesses] of Object.entries(data.verses || {})) {
        if (!Array.isArray(witnesses)) continue;
        const verse = Number(verseStr);

        for (const w of witnesses) {
          let targetMap = null;
          if (w.manuscriptId === 'codex-vaticanus') targetMap = vatFolios;
          else if (w.manuscriptId === 'leningrad-codex') targetMap = lenFolios;
          else if (w.manuscriptId === 'codex-sinaiticus') targetMap = sinFolios;
          else continue;

          if (!targetMap.has(w.folio)) {
            targetMap.set(w.folio, {
              witnesses: [],
              verseRecords: [],
              shardSet: new Set(),
              imagePath: w.imagePath,
              imageWidth: w.imageWidth,
              imageHeight: w.imageHeight,
              wordCount: 0,
            });
          }
          const bucket = targetMap.get(w.folio);
          bucket.witnesses.push(w);
          bucket.verseRecords.push({ bookId, bookName, chapter, verse });
          bucket.shardSet.add(shardKey);
          bucket.wordCount += Array.isArray(w.words) ? w.words.length : 0;

          if (bucket.imagePath !== w.imagePath) {
            throw new Error(
              `Conflicting imagePath for ${w.manuscriptId} ${w.folio}: ${bucket.imagePath} vs ${w.imagePath}`,
            );
          }
        }
      }
    }
  }

  // Derive Sinaiticus physical book order directly from sorted folios (folioOrder, minColumn)
  const sinBookFirstPos = new Map();
  const sortedSinEntries = [...sinFolios.entries()].sort(
    (a, b) => parseLeningradFolioOrder(a[0]) - parseLeningradFolioOrder(b[0]),
  );
  for (const [folio, bucket] of sortedSinEntries) {
    const fOrder = parseLeningradFolioOrder(folio);
    for (let i = 0; i < bucket.verseRecords.length; i += 1) {
      const rec = bucket.verseRecords[i];
      const col = Number(bucket.witnesses[i]?.column ?? 99);
      const prev = sinBookFirstPos.get(rec.bookId);
      if (!prev || fOrder < prev.fOrder || (fOrder === prev.fOrder && col < prev.col)) {
        sinBookFirstPos.set(rec.bookId, { fOrder, col });
      }
    }
  }
  const derivedSinBooks = [...sinBookFirstPos.entries()]
    .sort((a, b) => a[1].fOrder - b[1].fOrder || a[1].col - b[1].col)
    .map(([bookId]) => bookId);
  const derivedSinBookOrder = new Map(derivedSinBooks.map((b, i) => [b, i]));
  const expectedSinBooks = SINAITICUS_SECTIONS.flatMap((s) => s.books);
  if (
    derivedSinBooks.length !== expectedSinBooks.length ||
    derivedSinBooks.some((b, i) => b !== expectedSinBooks[i])
  ) {
    throw new Error(
      `Sinaiticus derived physical book order mismatch.\nDerived: ${derivedSinBooks.join(', ')}\nExpected: ${expectedSinBooks.join(', ')}`,
    );
  }

  const vatManifest = buildManifest({
    codexId: 'codex-vaticanus',
    title: 'Codex Vaticanus',
    subtitle: 'Vat.gr.1209 · c. 325 CE',
    direction: 'ltr',
    language: 'greek',
    sectionsSpec: VATICANUS_SECTIONS,
    lacunaNotes: VATICANUS_LACUNAE,
    endLacuna: {
      afterRef: 'Hebrews 9:14',
      note: 'Codex Vaticanus breaks off mid-sentence at Hebrews 9:14; the remaining leaves were lost in antiquity.',
      bridgeCodexId: 'codex-sinaiticus',
    },
    bookOrderMap: vatPhysicalBookOrder,
    imgDir: VAT_IMG_DIR,
    folioMap: vatFolios,
    folioSortFn: (a, b) => parseVaticanusFolioOrder(a) - parseVaticanusFolioOrder(b),
    labelFn: (folio) => folio.replace(/^p\./i, 'p. '),
  });

  const lenManifest = buildManifest({
    codexId: 'leningrad-codex',
    title: 'Leningrad Codex',
    subtitle: 'Firkovich B 19A · 1008 CE',
    direction: 'rtl',
    language: 'hebrew',
    sectionsSpec: LENINGRAD_SECTIONS,
    lacunaNotes: {},
    endLacuna: null,
    bookOrderMap: lenPhysicalBookOrder,
    imgDir: LEN_IMG_DIR,
    folioMap: lenFolios,
    folioSortFn: (a, b) => parseLeningradFolioOrder(a) - parseLeningradFolioOrder(b),
    labelFn: (folio) => `f. ${folio}`,
  });

  const sinManifest = buildManifest({
    codexId: 'codex-sinaiticus',
    title: 'Codex Sinaiticus',
    subtitle: 'א / 01 · c. 330–360 CE',
    direction: 'ltr',
    language: 'greek',
    sectionsSpec: SINAITICUS_SECTIONS,
    lacunaNotes: {},
    endLacuna: null,
    bookOrderMap: derivedSinBookOrder,
    imgDir: SIN_IMG_DIR,
    folioMap: sinFolios,
    folioSortFn: (a, b) => parseLeningradFolioOrder(a) - parseLeningradFolioOrder(b),
    labelFn: (folio) => `f. ${folio}`,
  });

  const vatJson = JSON.stringify(vatManifest);
  const lenJson = JSON.stringify(lenManifest);
  const sinJson = JSON.stringify(sinManifest);

  fs.writeFileSync(OUT_VAT_PATH, vatJson, 'utf8');
  fs.writeFileSync(OUT_LEN_PATH, lenJson, 'utf8');
  fs.writeFileSync(OUT_SIN_PATH, sinJson, 'utf8');

  console.log(
    `Generated ${OUT_VAT_PATH}: ${vatManifest.totalFolios} folios, ${(vatJson.length / 1024).toFixed(1)} KB`,
  );
  console.log(
    `Generated ${OUT_LEN_PATH}: ${lenManifest.totalFolios} folios, ${(lenJson.length / 1024).toFixed(1)} KB`,
  );
  console.log(
    `Generated ${OUT_SIN_PATH}: ${sinManifest.totalFolios} folios, ${(sinJson.length / 1024).toFixed(1)} KB`,
  );
}

main();

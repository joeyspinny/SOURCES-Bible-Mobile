#!/usr/bin/env node
/**
 * Repeatable UX & Functional QA Gate Script for Source-First Continuous Codex Reader
 * (Codex Vaticanus LTR + Leningrad Codex RTL + Journey A + Journey B)
 *
 * Usage:
 *   node scripts/qa_codex_reader.mjs
 *   node scripts/qa_codex_reader.mjs --dist=/path/to/dist --screenshots=/path/to/out
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOBILE_ROOT = path.resolve(__dirname, '..');
const DEFAULT_DIST = path.join(MOBILE_ROOT, 'dist');
const DEFAULT_SCREENSHOTS = '/home/antigravity/scrollseek-cinematic/v2_qa';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};

function parseArgs(argv) {
  const opts = {
    distDir: DEFAULT_DIST,
    screenshotsDir: DEFAULT_SCREENSHOTS,
    jsonOut: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--dist=')) opts.distDir = path.resolve(arg.slice('--dist='.length));
    else if (arg.startsWith('--screenshots=')) opts.screenshotsDir = path.resolve(arg.slice('--screenshots='.length));
    else if (arg.startsWith('--json=')) opts.jsonOut = path.resolve(arg.slice('--json='.length));
  }
  return opts;
}

async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const pkg of ['playwright', 'playwright-core']) {
    try {
      const resolved = require.resolve(pkg, { paths: [MOBILE_ROOT, process.cwd()] });
      const mod = await import(pathToFileURL(resolved).href);
      return mod.default ?? mod;
    } catch {
      // try next
    }
  }
  const pyenvDriver =
    '/opt/pyenv/versions/3.12.16/lib/python3.12/site-packages/playwright/driver/package/index.mjs';
  if (fs.existsSync(pyenvDriver)) {
    const mod = await import(pathToFileURL(pyenvDriver).href);
    return mod.default ?? mod;
  }
  throw new Error('Unable to locate Playwright or playwright-core.');
}

function findChromiumExecutable() {
  const directCandidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  if (fs.existsSync('/opt/ms-playwright')) {
    const entries = fs.readdirSync('/opt/ms-playwright').sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith('chromium-')) {
        directCandidates.unshift(path.join('/opt/ms-playwright', entry, 'chrome-linux64', 'chrome'));
      }
      if (entry.startsWith('chromium_headless_shell-')) {
        directCandidates.push(
          path.join('/opt/ms-playwright', entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
        );
      }
    }
  }

  for (const candidate of directCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

async function startStaticServer(distDir) {
  if (!fs.existsSync(distDir)) {
    throw new Error(`dist directory does not exist: ${distDir}`);
  }
  const resolvedRoot = path.resolve(distDir);
  const indexPath = path.join(resolvedRoot, 'index.html');
  if (!fs.existsSync(indexPath)) {
    throw new Error(`Missing index.html in ${resolvedRoot}`);
  }

  const server = http.createServer((req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      let filePath = path.resolve(resolvedRoot, relPath);

      if (!filePath.startsWith(resolvedRoot)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }

      if (relPath === '' || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = indexPath;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.statusCode = 500;
      res.end(String(err));
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

async function stopStaticServer(server) {
  if (!server) return;
  try {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise((resolve) => server.close(() => resolve()));
  } catch {
    // ignore
  }
}

function roundRect(r) {
  if (!r) return null;
  return {
    top: Number(r.top.toFixed(1)),
    left: Number(r.left.toFixed(1)),
    right: Number(r.right.toFixed(1)),
    bottom: Number(r.bottom.toFixed(1)),
    width: Number(r.width.toFixed(1)),
    height: Number(r.height.toFixed(1)),
  };
}

function rectsOverlap(a, b, tolerance = 1) {
  if (!a || !b) return false;
  const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return xOverlap > tolerance && yOverlap > tolerance;
}

function attachErrorListeners(page) {
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  return { pageErrors, consoleErrors };
}

async function waitForCodexReaderReady(page, expectedFolio) {
  await page.waitForSelector('[data-testid="codex-reader-view"]', { state: 'visible', timeout: 25000 });
  await page.waitForSelector('[data-testid="codex-header"]', { state: 'visible', timeout: 15000 });
  await page.waitForSelector('[data-testid="codex-canvas"]', { state: 'visible', timeout: 15000 });
  await page.waitForSelector('[data-testid="codex-tray"]', { state: 'visible', timeout: 15000 });
  await page.waitForSelector('[data-testid="codex-flip-dock"]', { state: 'visible', timeout: 15000 });

  await page.waitForFunction(
    (expFolio) => {
      const img = document.querySelector('[data-testid="codex-canvas"] img.codex-folio-img');
      if (!img || !img.complete || img.naturalWidth <= 0) return false;
      const wordBoxCount = document.querySelectorAll('.codex-word-box').length;
      if (wordBoxCount < 1) return false;
      const script = document.querySelector('.codex-spotlight-script')?.textContent?.trim() || '';
      const eng = document.querySelector('.codex-passage-english-line')?.textContent?.trim() || '';
      if (!script || !eng) return false;
      if (expFolio) {
        const counter = document.querySelector('[data-testid="codex-folio-counter"]')?.textContent || '';
        if (!counter.includes(expFolio)) return false;
      }
      return true;
    },
    expectedFolio || null,
    { timeout: 25000 },
  );

  // Allow initial framing / fade-in animation to settle
  await page.waitForTimeout(420);
}

async function measureCodexReaderLayout(page, vw, vh) {
  return page.evaluate(({ vw, vh }) => {
    const rectOf = (el) => {
      if (!el) return null;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0.5 || r.height <= 0.5) return null;
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };

    const headerEl = document.querySelector('[data-testid="codex-header"]');
    const canvasEl = document.querySelector('[data-testid="codex-canvas"]');
    const trayEl = document.querySelector('[data-testid="codex-tray"]');
    const spotlightEl = document.querySelector('[data-testid="codex-word-spotlight"]');
    const passageBodyEl = document.querySelector('[data-testid="codex-passage-body"]');
    const flipDockEl = document.querySelector('[data-testid="codex-flip-dock"]');
    const prevBtnEl = document.querySelector('[data-testid="codex-prev-btn"]');
    const nextBtnEl = document.querySelector('[data-testid="codex-next-btn"]');
    const fbEl = document.querySelector('[data-testid="feedback-open-btn"], .fb-trigger-btn');
    const imgEl = document.querySelector('[data-testid="codex-canvas"] img.codex-folio-img');

    const spotlightScriptEl = document.querySelector('.codex-spotlight-script');
    const spotlightPhoneticEl = document.querySelector('.codex-spotlight-phonetic');
    const spotlightGlossEl = document.querySelector('.codex-spotlight-gloss');
    const passageWordCount = document.querySelectorAll('.codex-passage-source-line .codex-passage-word-btn').length;
    const passageEnglishEl = document.querySelector('.codex-passage-english-line');

    return {
      vw,
      vh,
      scrollY: window.scrollY,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      codexId: document.querySelector('[data-testid="codex-reader-view"]')?.getAttribute('data-codex-id') || null,
      detent: trayEl?.getAttribute('data-detent') || null,
      header: rectOf(headerEl),
      canvas: rectOf(canvasEl),
      tray: rectOf(trayEl),
      spotlight: rectOf(spotlightEl),
      passageBody: rectOf(passageBodyEl),
      flipDock: rectOf(flipDockEl),
      prevBtn: rectOf(prevBtnEl),
      nextBtn: rectOf(nextBtnEl),
      feedbackBtn: rectOf(fbEl),
      imageNaturalWidth: imgEl ? imgEl.naturalWidth : 0,
      imageNaturalHeight: imgEl ? imgEl.naturalHeight : 0,
      wordBoxCount: document.querySelectorAll('.codex-word-box').length,
      spotlightScript: spotlightScriptEl?.textContent?.trim() || '',
      spotlightPhonetic: spotlightPhoneticEl?.textContent?.trim() || '',
      spotlightGloss: spotlightGlossEl?.textContent?.trim() || '',
      spotlightDir: spotlightScriptEl?.getAttribute('dir') || null,
      passageWordCount,
      passageEnglishText: passageEnglishEl?.textContent?.trim() || '',
      passageEnglishRect: rectOf(passageEnglishEl),
      trayRefText: document.querySelector('.codex-tray-ref')?.textContent?.trim() || '',
      folioCounterText: document.querySelector('[data-testid="codex-folio-counter"]')?.textContent?.trim() || '',
      jumpBtnText: document.querySelector('[data-testid="codex-jump-btn"]')?.textContent?.trim() || '',
      backBtnText: document.querySelector('[data-testid="codex-back-btn"]')?.textContent?.trim() || '',
    };
  }, { vw, vh });
}

function assertAboveTheFoldGate(m, { minCanvasHeight = 240, isRtl = false } = {}) {
  const failures = [];
  const vh = m.vh;
  const vw = m.vw;

  if (m.scrollY !== 0) failures.push(`scrollY=${m.scrollY} !== 0`);
  if (m.overflowX > 0) failures.push(`overflowX=${m.overflowX}px (scrollWidth=${m.scrollWidth} > innerWidth=${m.innerWidth})`);

  if (!m.header) {
    failures.push('Header [data-testid="codex-header"] not visible');
  } else {
    if (m.header.height > 60) failures.push(`header.height=${m.header.height.toFixed(1)}px > 60px`);
    if (m.header.top < -0.5 || m.header.bottom > vh + 0.5) {
      failures.push(`header out of fold [${m.header.top.toFixed(1)}, ${m.header.bottom.toFixed(1)}]`);
    }
  }

  if (!m.canvas) {
    failures.push('Canvas [data-testid="codex-canvas"] not visible');
  } else {
    if (m.canvas.height < minCanvasHeight) {
      failures.push(`canvas.height=${m.canvas.height.toFixed(1)}px < ${minCanvasHeight}px`);
    }
    if (m.canvas.top < -0.5 || m.canvas.bottom > vh + 0.5) {
      failures.push(`canvas out of fold [${m.canvas.top.toFixed(1)}, ${m.canvas.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
  }

  if (m.imageNaturalWidth <= 0) failures.push('Folio image naturalWidth <= 0');
  if (m.wordBoxCount <= 0) failures.push('Expected > 0 .codex-word-box overlays');

  if (!m.tray) {
    failures.push('Tray [data-testid="codex-tray"] not visible');
  } else {
    if (m.tray.top < -0.5 || m.tray.bottom > vh + 0.5) {
      failures.push(`tray out of fold [${m.tray.top.toFixed(1)}, ${m.tray.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
  }

  if (!m.spotlight) {
    failures.push('Word Spotlight [data-testid="codex-word-spotlight"] not visible');
  } else {
    if (m.spotlight.top < -0.5 || m.spotlight.bottom > vh + 0.5) {
      failures.push(`spotlight out of fold [${m.spotlight.top.toFixed(1)}, ${m.spotlight.bottom.toFixed(1)}]`);
    }
    if (!m.spotlightScript) failures.push('Word Spotlight missing script text');
    if (!/^\/.+\/$/.test(m.spotlightPhonetic)) {
      failures.push(`Word Spotlight missing /.../ phonetic pronunciation (got "${m.spotlightPhonetic}")`);
    }
    if (!m.spotlightGloss) failures.push('Word Spotlight missing gloss');
  }

  if (!m.passageBody) {
    failures.push('Passage body [data-testid="codex-passage-body"] not visible');
  } else {
    if (m.passageBody.top < -0.5 || m.passageBody.bottom > vh + 0.5) {
      failures.push(`passageBody out of fold [${m.passageBody.top.toFixed(1)}, ${m.passageBody.bottom.toFixed(1)}]`);
    }
    if (m.passageWordCount < 1) failures.push('Paired digital source words count < 1');
    if (!m.passageEnglishText) failures.push('Paired English translation text is empty');
    if (!m.passageEnglishRect) failures.push('Paired English translation element not visible');
  }

  if (!m.flipDock) {
    failures.push('Flip Dock [data-testid="codex-flip-dock"] not visible');
  } else {
    if (m.flipDock.top < -0.5 || m.flipDock.bottom > vh + 0.5) {
      failures.push(`flipDock out of fold [${m.flipDock.top.toFixed(1)}, ${m.flipDock.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
    if (m.flipDock.left < -0.5 || m.flipDock.right > vw + 0.5) {
      failures.push(`flipDock exceeds horizontal bounds [${m.flipDock.left.toFixed(1)}, ${m.flipDock.right.toFixed(1)}] vs [0, ${vw}]`);
    }
  }

  if (m.header && m.canvas && rectsOverlap(m.header, m.canvas, 1)) {
    failures.push('header overlaps canvas');
  }
  if (m.canvas && m.tray && rectsOverlap(m.canvas, m.tray, 1)) {
    failures.push('canvas overlaps tray');
  }
  if (m.tray && m.flipDock && rectsOverlap(m.tray, m.flipDock, 1)) {
    failures.push('tray overlaps flipDock');
  }

  if (m.feedbackBtn) {
    failures.push(`FeedbackComposer trigger button IS visible at ${JSON.stringify(roundRect(m.feedbackBtn))} (expected hidden)`);
  }

  if (isRtl) {
    if (m.spotlightDir !== 'rtl') {
      failures.push(`Expected RTL spotlight dir="rtl", got "${m.spotlightDir}"`);
    }
    if (!m.nextBtn || !m.prevBtn) {
      failures.push('Missing RTL flip dock next/prev buttons');
    } else if (!(m.nextBtn.right <= m.prevBtn.left + 0.5 && m.nextBtn.left < m.prevBtn.left)) {
      failures.push(
        `RTL Flip Dock ordering violation: codex-next-btn (${m.nextBtn.left.toFixed(1)}..${m.nextBtn.right.toFixed(1)}) is NOT to the left of codex-prev-btn (${m.prevBtn.left.toFixed(1)}..${m.prevBtn.right.toFixed(1)})`,
      );
    }
  }

  return failures;
}

async function testWordTapAcrossVerseBoundaries(page) {
  const failures = [];
  const before = await page.evaluate(() => ({
    ref: document.querySelector('.codex-tray-ref')?.textContent?.trim() || '',
    script: document.querySelector('.codex-spotlight-script')?.textContent?.trim() || '',
    english: document.querySelector('.codex-passage-english-line')?.textContent?.trim() || '',
  }));

  // Find a .codex-word-box NOT in the active verse, strictly inside the unobscured canvas center area
  const tapCandidate = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="codex-canvas"]');
    if (!canvas) return null;
    const cRect = canvas.getBoundingClientRect();
    const safeTop = cRect.top + 42;
    const safeBottom = cRect.bottom - 42;
    const safeLeft = cRect.left + 12;
    const safeRight = cRect.right - 12;

    const boxes = Array.from(document.querySelectorAll('.codex-word-box:not(.is-in-verse)'));
    for (const el of boxes) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx >= safeLeft && cx <= safeRight && cy >= safeTop && cy <= safeBottom) {
        return { cx, cy, box: { left: r.left, top: r.top, width: r.width, height: r.height } };
      }
    }
    return null;
  });

  let method = 'canvas-word-box-tap';
  if (tapCandidate) {
    await page.mouse.click(tapCandidate.cx, tapCandidate.cy);
    await page.waitForTimeout(250);
  } else {
    // Fallback: click another verse button in tray nav if no non-active-verse box was in initial zoom window
    method = 'tray-next-verse-fallback';
    const nextVerseBtn = page.locator('.codex-verse-nav-row .codex-mini-link-btn:not(.codex-mini-link-btn--gold)').first();
    if (await nextVerseBtn.isVisible().catch(() => false)) {
      await nextVerseBtn.click();
      await page.waitForTimeout(250);
    } else {
      failures.push('No non-active-verse word box visible on canvas and no adjacent verse button found');
      return { method, before, after: before, failures };
    }
  }

  const after = await page.evaluate(() => ({
    ref: document.querySelector('.codex-tray-ref')?.textContent?.trim() || '',
    script: document.querySelector('.codex-spotlight-script')?.textContent?.trim() || '',
    english: document.querySelector('.codex-passage-english-line')?.textContent?.trim() || '',
  }));

  if (after.ref === before.ref) {
    failures.push(`Cross-verse tap did not change verse reference (stayed "${before.ref}")`);
  }
  if (!after.script) {
    failures.push('Cross-verse tap resulted in empty spotlight script');
  }
  if (!after.english || after.english === before.english) {
    failures.push(`Cross-verse tap did not update English translation cleanly`);
  }

  return { method, tapCandidate, before, after, failures };
}

async function testTrayDetents(page, vw, vh, whisperScreenshotPath = null) {
  const failures = [];
  const toggleBtn = page.locator('[data-testid="codex-tray-toggle"]');
  const expandBtn = page.locator('[data-testid="codex-tray-expand-btn"]');

  // 1. Split -> Whisper
  await toggleBtn.click();
  await page.waitForTimeout(320);

  const whisper = await page.evaluate(() => {
    const tray = document.querySelector('[data-testid="codex-tray"]');
    const canvas = document.querySelector('[data-testid="codex-canvas"]');
    const tRect = tray?.getBoundingClientRect();
    const cRect = canvas?.getBoundingClientRect();
    return {
      detent: tray?.getAttribute('data-detent') || null,
      trayHeight: tRect ? Number(tRect.height.toFixed(1)) : 0,
      canvasHeight: cRect ? Number(cRect.height.toFixed(1)) : 0,
      whisperScript: document.querySelector('.codex-whisper-script')?.textContent?.trim() || '',
      whisperMeta: document.querySelector('.codex-whisper-meta')?.textContent?.trim() || '',
    };
  });

  if (whisper.detent !== 'whisper') {
    failures.push(`Expected whisper detent, got "${whisper.detent}"`);
  }
  if (whisper.trayHeight < 44 || whisper.trayHeight > 60) {
    failures.push(`Whisper tray height=${whisper.trayHeight}px outside ~52px range [44, 60]`);
  }
  if (vw === 360 && vh === 640 && whisper.canvasHeight < 480) {
    failures.push(`On 360x640 whisper mode, expected canvas.height >= 480px, got ${whisper.canvasHeight}px`);
  }
  if (!whisper.whisperScript || !whisper.whisperMeta) {
    failures.push('Whisper pill missing script or phonetic/gloss metadata');
  }

  if (whisperScreenshotPath) {
    await page.screenshot({ path: whisperScreenshotPath });
  }

  // 2. Whisper -> Split
  await toggleBtn.click();
  await page.waitForTimeout(320);

  const split = await page.evaluate(() => {
    const tray = document.querySelector('[data-testid="codex-tray"]');
    const canvas = document.querySelector('[data-testid="codex-canvas"]');
    return {
      detent: tray?.getAttribute('data-detent') || null,
      trayHeight: tray ? Number(tray.getBoundingClientRect().height.toFixed(1)) : 0,
      canvasHeight: canvas ? Number(canvas.getBoundingClientRect().height.toFixed(1)) : 0,
    };
  });

  if (split.detent !== 'split') {
    failures.push(`Expected split detent after toggle from whisper, got "${split.detent}"`);
  }
  if (split.trayHeight < 170 || split.trayHeight > 210) {
    failures.push(`Split tray height=${split.trayHeight}px outside ~188px range [170, 210]`);
  }

  // 3. Split -> Expanded Interlinear (~70%)
  await expandBtn.click();
  await page.waitForTimeout(350);

  const expanded = await page.evaluate(({ vh }) => {
    const tray = document.querySelector('[data-testid="codex-tray"]');
    const interlinearChips = document.querySelectorAll('.codex-interlinear-chip').length;
    const lexiconBox = document.querySelector('.codex-lexicon-box');
    const lexiconDef = document.querySelector('.codex-lexicon-def')?.textContent?.trim() || '';
    const insightCards = document.querySelectorAll('.codex-insight-card').length;
    const sectionLabels = Array.from(document.querySelectorAll('.codex-section-label')).map((el) =>
      el.textContent?.trim(),
    );
    return {
      detent: tray?.getAttribute('data-detent') || null,
      trayHeight: tray ? Number(tray.getBoundingClientRect().height.toFixed(1)) : 0,
      vh,
      interlinearChips,
      hasLexiconBox: Boolean(lexiconBox),
      lexiconDefLen: lexiconDef.length,
      insightCards,
      sectionLabels,
    };
  }, { vh });

  if (expanded.detent !== 'expanded') {
    failures.push(`Expected expanded detent, got "${expanded.detent}"`);
  }
  if (expanded.trayHeight < vh * 0.58) {
    failures.push(`Expanded tray height=${expanded.trayHeight}px < 58% of ${vh}px`);
  }
  if (expanded.interlinearChips < 1) {
    failures.push('Expanded tray rendered 0 interlinear word chips');
  }
  if (!expanded.hasLexiconBox || expanded.lexiconDefLen < 5) {
    failures.push('Expanded tray missing Lexicon box or definition');
  }

  // 4. Escape collapses Expanded -> Split without closing reader
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  const afterEsc = await page.evaluate(() => ({
    readerOpen: Boolean(document.querySelector('[data-testid="codex-reader-view"]')),
    detent: document.querySelector('[data-testid="codex-tray"]')?.getAttribute('data-detent') || null,
  }));

  if (!afterEsc.readerOpen) {
    failures.push('Escape in Expanded tray closed the entire CodexReaderView');
  }
  if (afterEsc.detent !== 'split') {
    failures.push(`Escape in Expanded tray expected detent="split", got "${afterEsc.detent}"`);
  }

  return { whisper, split, expanded, afterEsc, failures };
}

async function testVaticanusFlipAndJumpSheet(page, jumpScreenshotPath = null) {
  const failures = [];

  // Next page p.1349 -> p.1350
  await page.locator('[data-testid="codex-next-btn"]').click();
  await page.waitForFunction(
    () => {
      const counter = document.querySelector('[data-testid="codex-folio-counter"]')?.textContent || '';
      const img = document.querySelector('[data-testid="codex-canvas"] img.codex-folio-img');
      return counter.includes('p.1350') && Boolean(img && img.complete && img.naturalWidth > 0);
    },
    { timeout: 20000 },
  );
  await page.waitForTimeout(320);

  const afterFlip = await page.evaluate(() => {
    const img = document.querySelector('[data-testid="codex-canvas"] img.codex-folio-img');
    return {
      counter: document.querySelector('[data-testid="codex-folio-counter"]')?.textContent?.trim() || '',
      jumpLabel: document.querySelector('[data-testid="codex-jump-btn"]')?.textContent?.trim() || '',
      naturalWidth: img ? img.naturalWidth : 0,
    };
  });

  if (!afterFlip.counter.includes('p.1350') || afterFlip.naturalWidth <= 0) {
    failures.push(`Flip p.1349 -> p.1350 failed: ${JSON.stringify(afterFlip)}`);
  }

  // Open Jump Sheet
  await page.locator('[data-testid="codex-jump-btn"]').click();
  await page.waitForSelector('[data-testid="codex-jump-sheet"]', { state: 'visible', timeout: 8000 });
  await page.waitForTimeout(250);

  const jumpData = await page.evaluate(() => {
    const sheet = document.querySelector('[data-testid="codex-jump-sheet"]');
    const sections = Array.from(sheet?.querySelectorAll('.codex-jump-section-title') || []).map((el) =>
      el.textContent?.trim() || '',
    );
    const lacunaBooks = Array.from(sheet?.querySelectorAll('.codex-jump-book-btn.is-lacuna') || []).map((el) => ({
      name: el.querySelector('.codex-jump-book-name')?.textContent?.trim() || '',
      badge: el.querySelector('.codex-jump-lacuna-badge')?.textContent?.trim() || '',
    }));
    const sheetRect = sheet?.querySelector('.codex-modal-sheet')?.getBoundingClientRect() || null;
    return { sections, lacunaBooks, sheetRect };
  });

  const catholicIdx = jumpData.sections.findIndex((s) => /catholic/i.test(s));
  const paulIdx = jumpData.sections.findIndex((s) => /paul/i.test(s));
  if (catholicIdx < 0 || paulIdx < 0 || !(catholicIdx < paulIdx)) {
    failures.push(
      `Vaticanus physical order violation: Catholic Epistles (${catholicIdx}) must appear BEFORE Paul (${paulIdx}); sections=${JSON.stringify(jumpData.sections)}`,
    );
  }
  const has1TimLacuna = jumpData.lacunaBooks.some((b) => /1\s*Timothy/i.test(b.name) && /lacuna/i.test(b.badge));
  const hasRevLacuna = jumpData.lacunaBooks.some((b) => /Revelation/i.test(b.name) && /lacuna/i.test(b.badge));
  if (!has1TimLacuna || !hasRevLacuna) {
    failures.push(`Expected 1 Timothy and Revelation marked as lacunae, got ${JSON.stringify(jumpData.lacunaBooks)}`);
  }

  if (jumpScreenshotPath) {
    await page.screenshot({ path: jumpScreenshotPath });
  }

  // Press Escape to close Jump Sheet cleanly
  await page.keyboard.press('Escape');
  await page.waitForTimeout(220);
  const jumpStillOpen = await page.locator('[data-testid="codex-jump-sheet"]').count();
  const readerStillOpen = await page.locator('[data-testid="codex-reader-view"]').count();
  if (jumpStillOpen > 0) failures.push('Escape did not close [data-testid="codex-jump-sheet"]');
  if (readerStillOpen === 0) failures.push('Escape on Jump Sheet closed CodexReaderView');

  return { afterFlip, jumpData, failures };
}

async function testVaticanusLacunaEndplate(browser, baseUrl, screenshotsDir) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  const { pageErrors, consoleErrors } = attachErrorListeners(page);
  const failures = [];

  try {
    await page.goto(`${baseUrl}/?codex=codex-vaticanus&folio=p.1518`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await waitForCodexReaderReady(page, 'p.1518');

    await page.locator('[data-testid="codex-next-btn"]').click();
    await page.waitForSelector('[data-testid="codex-lacuna-endplate"]', { state: 'visible', timeout: 8000 });
    await page.waitForTimeout(250);

    const endplate = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="codex-lacuna-endplate"]');
      const card = el?.querySelector('.codex-lacuna-card');
      const r = card?.getBoundingClientRect() || null;
      return {
        eyebrow: el?.querySelector('.codex-lacuna-eyebrow')?.textContent?.trim() || '',
        title: el?.querySelector('.codex-lacuna-title')?.textContent?.trim() || '',
        note: el?.querySelector('.codex-lacuna-note')?.textContent?.trim() || '',
        cardRect: r ? { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null,
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      };
    });

    if (!/HEBREWS 9:14/i.test(endplate.eyebrow)) {
      failures.push(`Lacuna endplate eyebrow missing Hebrews 9:14 ("${endplate.eyebrow}")`);
    }
    if (!endplate.title || !endplate.note) {
      failures.push('Lacuna endplate missing title or note');
    }
    if (!endplate.cardRect || endplate.cardRect.top < 0 || endplate.cardRect.bottom > 667) {
      failures.push(`Lacuna endplate card out of fold: ${JSON.stringify(endplate.cardRect)}`);
    }
    if (endplate.overflowX > 0) failures.push(`Lacuna endplate overflowX=${endplate.overflowX}px`);

    if (screenshotsDir) {
      await page.screenshot({ path: path.join(screenshotsDir, 'codex_04_vaticanus_lacuna_375x667.png') });
    }

    // Escape dismisses endplate back to p.1518
    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);
    const endplateCount = await page.locator('[data-testid="codex-lacuna-endplate"]').count();
    if (endplateCount > 0) failures.push('Escape did not dismiss lacuna endplate back to p.1518');

    if (pageErrors.length > 0) failures.push(`pageErrors: ${pageErrors.join(' | ')}`);
    if (consoleErrors.length > 0) failures.push(`consoleErrors: ${consoleErrors.join(' | ')}`);

    return { endplate, pageErrors, consoleErrors, failures };
  } finally {
    await ctx.close();
  }
}

async function testLeningradRtl375x667(browser, baseUrl, screenshotsDir) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  const { pageErrors, consoleErrors } = attachErrorListeners(page);
  const failures = [];

  try {
    await page.goto(`${baseUrl}/?codex=leningrad-codex&folio=312v`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await waitForCodexReaderReady(page, '312v');

    const layout = await measureCodexReaderLayout(page, 375, 667);
    failures.push(...assertAboveTheFoldGate(layout, { minCanvasHeight: 260, isRtl: true }));

    if (screenshotsDir) {
      await page.screenshot({ path: path.join(screenshotsDir, 'codex_05_leningrad_rtl_375x667.png') });
    }

    // Flip forward 312v -> 313r via codex-next-btn
    await page.locator('[data-testid="codex-next-btn"]').click();
    await page.waitForFunction(
      () => {
        const counter = document.querySelector('[data-testid="codex-folio-counter"]')?.textContent || '';
        const img = document.querySelector('[data-testid="codex-canvas"] img.codex-folio-img');
        return counter.includes('313r') && Boolean(img && img.complete && img.naturalWidth > 0);
      },
      { timeout: 20000 },
    );
    await page.waitForTimeout(300);

    const afterFlip = await page.evaluate(() => {
      const img = document.querySelector('[data-testid="codex-canvas"] img.codex-folio-img');
      return {
        counter: document.querySelector('[data-testid="codex-folio-counter"]')?.textContent?.trim() || '',
        naturalWidth: img ? img.naturalWidth : 0,
      };
    });
    if (!afterFlip.counter.includes('313r') || afterFlip.naturalWidth <= 0) {
      failures.push(`Leningrad flip 312v -> 313r failed: ${JSON.stringify(afterFlip)}`);
    }

    // Open Jump Sheet and verify authentic Tanakh order (Torah -> Nevi'im -> Ketuvim: 1 Chronicles .. Ezra, Nehemiah)
    await page.locator('[data-testid="codex-jump-btn"]').click();
    await page.waitForSelector('[data-testid="codex-jump-sheet"]', { state: 'visible', timeout: 8000 });
    await page.waitForTimeout(220);

    const tanakh = await page.evaluate(() => {
      const sheet = document.querySelector('[data-testid="codex-jump-sheet"]');
      const sectionTitles = Array.from(sheet?.querySelectorAll('.codex-jump-section-title') || []).map((el) =>
        el.textContent?.trim() || '',
      );
      const grids = Array.from(sheet?.querySelectorAll('.codex-jump-books-grid') || []);
      const ketuvimIdx = sectionTitles.findIndex((s) => /ketuvim/i.test(s));
      const ketuvimBooks =
        ketuvimIdx >= 0 && grids[ketuvimIdx]
          ? Array.from(grids[ketuvimIdx].querySelectorAll('.codex-jump-book-name')).map((el) =>
              el.textContent?.trim() || '',
            )
          : [];
      return { sectionTitles, ketuvimBooks };
    });

    const torahIdx = tanakh.sectionTitles.findIndex((s) => /torah/i.test(s));
    const neviimIdx = tanakh.sectionTitles.findIndex((s) => /nevi/i.test(s));
    const ketuvimIdx = tanakh.sectionTitles.findIndex((s) => /ketuvim/i.test(s));
    if (!(torahIdx === 0 && neviimIdx === 1 && ketuvimIdx === 2)) {
      failures.push(`Tanakh section order mismatch: ${JSON.stringify(tanakh.sectionTitles)}`);
    }
    const firstK = tanakh.ketuvimBooks[0] || '';
    const lastTwoK = tanakh.ketuvimBooks.slice(-2).join(' + ');
    if (!/1\s*Chronicles/i.test(firstK)) {
      failures.push(`Ketuvim should start with 1 Chronicles, got "${firstK}"`);
    }
    if (!/Ezra/i.test(lastTwoK) || !/Nehemiah/i.test(lastTwoK)) {
      failures.push(`Ketuvim should end with Ezra–Nehemiah, got "${lastTwoK}"`);
    }

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    if ((await page.locator('[data-testid="codex-jump-sheet"]').count()) > 0) {
      failures.push('Escape did not close Leningrad Jump Sheet');
    }

    if (pageErrors.length > 0) failures.push(`pageErrors: ${pageErrors.join(' | ')}`);
    if (consoleErrors.length > 0) failures.push(`consoleErrors: ${consoleErrors.join(' | ')}`);

    return { layout, afterFlip, tanakh, pageErrors, consoleErrors, failures };
  } finally {
    await ctx.close();
  }
}

async function testJourneyBCodexOverview(browser, baseUrl, screenshotsDir) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  const { pageErrors, consoleErrors } = attachErrorListeners(page);
  const failures = [];

  try {
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('[data-testid="nav-tab-sources"]').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('[data-testid="nav-tab-sources"]').click();

    const row = page.locator('[data-testid="intermediary-source-row-codex-vaticanus"]');
    await row.waitFor({ state: 'visible', timeout: 10000 });
    await row.click();

    await page.waitForSelector('[data-testid="isv-overlay"]', { state: 'visible', timeout: 10000 });
    const openBtn = page.locator('[data-testid="source-open-codex-btn"]');
    await openBtn.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(700); // Allow 3D Codex Overview camera & transition to settle

    const overviewMetrics = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid="source-open-codex-btn"]');
      const r = btn?.getBoundingClientRect() || null;
      const title = document.querySelector('#isv-book-title')?.textContent?.trim() || '';
      return {
        title,
        btnText: btn?.textContent?.trim() || '',
        btnRect: r ? { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null,
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      };
    });

    if (!/Open & Read Codex/i.test(overviewMetrics.btnText)) {
      failures.push(`Expected "Open & Read Codex" CTA text, got "${overviewMetrics.btnText}"`);
    }
    if (overviewMetrics.overflowX > 0) {
      failures.push(`Journey B overview overflowX=${overviewMetrics.overflowX}px`);
    }

    if (screenshotsDir) {
      await page.screenshot({ path: path.join(screenshotsDir, 'codex_06_overview_cta_375x667.png') });
    }

    // Open CodexReaderView from Overview CTA
    await openBtn.click();
    await waitForCodexReaderReady(page, null);

    const readerOpened = await page.evaluate(() => ({
      codexId: document.querySelector('[data-testid="codex-reader-view"]')?.getAttribute('data-codex-id') || null,
      backBtnText: document.querySelector('[data-testid="codex-back-btn"]')?.textContent?.trim() || '',
    }));

    if (readerOpened.codexId !== 'codex-vaticanus') {
      failures.push(`Journey B expected codex-vaticanus reader, got "${readerOpened.codexId}"`);
    }

    // Click codex-back-btn -> clean return to Codex Overview
    await page.locator('[data-testid="codex-back-btn"]').click();
    await page.waitForFunction(
      () => !document.querySelector('[data-testid="codex-reader-view"]'),
      { timeout: 8000 },
    );
    await page.waitForTimeout(250);

    const returnedToOverview = await page.evaluate(() => ({
      isvVisible: Boolean(document.querySelector('[data-testid="isv-overlay"]')),
      openBtnVisible: Boolean(document.querySelector('[data-testid="source-open-codex-btn"]')),
      title: document.querySelector('#isv-book-title')?.textContent?.trim() || '',
    }));

    if (!returnedToOverview.isvVisible || !returnedToOverview.openBtnVisible) {
      failures.push(`Journey B did not return cleanly to Codex Overview: ${JSON.stringify(returnedToOverview)}`);
    }

    if (pageErrors.length > 0) failures.push(`pageErrors: ${pageErrors.join(' | ')}`);
    if (consoleErrors.length > 0) failures.push(`consoleErrors: ${consoleErrors.join(' | ')}`);

    return { overviewMetrics, readerOpened, returnedToOverview, pageErrors, consoleErrors, failures };
  } finally {
    await ctx.close();
  }
}

async function testJourneyAVersePivot(browser, baseUrl) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  const { pageErrors, consoleErrors } = attachErrorListeners(page);
  const failures = [];

  try {
    await page.goto(`${baseUrl}/?book=john&chapter=1&verse=14`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await page.waitForSelector('.rps-sheet', { state: 'visible', timeout: 25000 });
    await page.waitForSelector('[data-testid="rps-manuscript-carousel"]', { state: 'visible', timeout: 20000 });
    await page.waitForTimeout(450);

    // Ensure a Vaticanus slide is selected if not already active
    let pivotVisible = await page.locator('[data-testid="rps-open-codex-folio-btn"]').isVisible().catch(() => false);
    if (!pivotVisible) {
      const vatDot = page.locator('[data-testid^="rps-carousel-dot-"][aria-label*="Vaticanus" i]').first();
      if ((await vatDot.count()) > 0) {
        await vatDot.click();
        await page.waitForTimeout(350);
      }
    }

    const pivotBtn = page.locator('[data-testid="rps-open-codex-folio-btn"]');
    await pivotBtn.waitFor({ state: 'visible', timeout: 10000 });
    const pivotBtnText = (await pivotBtn.textContent())?.trim() || '';

    await pivotBtn.click();
    await waitForCodexReaderReady(page, null);

    const readerState = await page.evaluate(() => ({
      codexId: document.querySelector('[data-testid="codex-reader-view"]')?.getAttribute('data-codex-id') || null,
      counter: document.querySelector('[data-testid="codex-folio-counter"]')?.textContent?.trim() || '',
      backBtnText: document.querySelector('[data-testid="codex-back-btn"]')?.textContent?.trim() || '',
      backAria: document.querySelector('[data-testid="codex-back-btn"]')?.getAttribute('aria-label') || '',
      trayRef: document.querySelector('.codex-tray-ref')?.textContent?.trim() || '',
    }));

    if (!/(p\.1349|p\.1350)/.test(readerState.counter)) {
      failures.push(`Journey A expected p.1349 or p.1350, got "${readerState.counter}"`);
    }
    if (!/John 1:14/i.test(readerState.backBtnText)) {
      failures.push(`Journey A expected return pill containing "John 1:14", got "${readerState.backBtnText}"`);
    }
    if (!/John 1:14/i.test(readerState.trayRef)) {
      failures.push(`Journey A expected active verse John 1:14 in tray, got "${readerState.trayRef}"`);
    }

    // Click ← John 1:14 return pill
    await page.locator('[data-testid="codex-back-btn"]').click();
    await page.waitForFunction(
      () => !document.querySelector('[data-testid="codex-reader-view"]'),
      { timeout: 8000 },
    );
    await page.waitForTimeout(250);

    const returned = await page.evaluate(() => ({
      rpsVisible: Boolean(document.querySelector('.rps-sheet')),
      verseTitle: document.querySelector('.rps-verse-title')?.textContent?.trim() || '',
      pivotBtnVisible: Boolean(document.querySelector('[data-testid="rps-open-codex-folio-btn"]')),
    }));

    if (!returned.rpsVisible || !/John 1:14/i.test(returned.verseTitle) || !returned.pivotBtnVisible) {
      failures.push(`Journey A clean return to ReverseProvenanceSheet failed: ${JSON.stringify(returned)}`);
    }

    if (pageErrors.length > 0) failures.push(`pageErrors: ${pageErrors.join(' | ')}`);
    if (consoleErrors.length > 0) failures.push(`consoleErrors: ${consoleErrors.join(' | ')}`);

    return { pivotBtnText, readerState, returned, pageErrors, consoleErrors, failures };
  } finally {
    await ctx.close();
  }
}

async function runVaticanusViewportSuite(browser, baseUrl, vp, screenshotsDir) {
  const ctx = await browser.newContext({
    viewport: { width: vp.vw, height: vp.vh },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  const { pageErrors, consoleErrors } = attachErrorListeners(page);
  const failures = [];

  try {
    await page.goto(`${baseUrl}/?codex=codex-vaticanus&folio=p.1349`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await waitForCodexReaderReady(page, 'p.1349');

    const fold = await measureCodexReaderLayout(page, vp.vw, vp.vh);
    failures.push(...assertAboveTheFoldGate(fold, { minCanvasHeight: 240, isRtl: false }));

    if (screenshotsDir && vp.vw === 360 && vp.vh === 640) {
      await page.screenshot({ path: path.join(screenshotsDir, 'codex_01_vaticanus_360x640.png') });
    }

    // Tapping a different word across verse boundaries
    const crossVerseTap = await testWordTapAcrossVerseBoundaries(page);
    failures.push(...crossVerseTap.failures);

    // 3-Detent Companion Tray
    const whisperShot =
      screenshotsDir && vp.vw === 375 && vp.vh === 667
        ? path.join(screenshotsDir, 'codex_02_vaticanus_whisper_375x667.png')
        : null;
    const detents = await testTrayDetents(page, vp.vw, vp.vh, whisperShot);
    failures.push(...detents.failures);

    // Page Flipping + Physical-Order Jump Sheet
    const jumpShot =
      screenshotsDir && vp.vw === 375 && vp.vh === 667
        ? path.join(screenshotsDir, 'codex_03_vaticanus_jump_375x667.png')
        : null;
    const flipJump = await testVaticanusFlipAndJumpSheet(page, jumpShot);
    failures.push(...flipJump.failures);

    if (pageErrors.length > 0) failures.push(`pageErrors: ${pageErrors.join(' | ')}`);
    if (consoleErrors.length > 0) failures.push(`consoleErrors: ${consoleErrors.join(' | ')}`);

    return {
      viewport: `${vp.vw}x${vp.vh}`,
      fold: {
        header: roundRect(fold.header),
        canvas: roundRect(fold.canvas),
        tray: roundRect(fold.tray),
        spotlight: roundRect(fold.spotlight),
        passageBody: roundRect(fold.passageBody),
        flipDock: roundRect(fold.flipDock),
        feedbackBtn: roundRect(fold.feedbackBtn),
        overflowX: fold.overflowX,
        scrollY: fold.scrollY,
        imageNaturalSize: `${fold.imageNaturalWidth}x${fold.imageNaturalHeight}`,
        wordBoxCount: fold.wordBoxCount,
        spotlightScript: fold.spotlightScript,
        spotlightPhonetic: fold.spotlightPhonetic,
        spotlightGloss: fold.spotlightGloss,
        passageWordCount: fold.passageWordCount,
        trayRefText: fold.trayRefText,
      },
      crossVerseTap,
      detents,
      flipJump,
      pageErrors,
      consoleErrors,
      failures,
    };
  } finally {
    await ctx.close();
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.screenshotsDir) {
    fs.mkdirSync(opts.screenshotsDir, { recursive: true });
  }

  const { server, baseUrl } = await startStaticServer(opts.distDir);
  const pw = await loadPlaywright();
  const executablePath = findChromiumExecutable();
  const browser = await pw.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const report = {
    distDir: opts.distDir,
    screenshotsDir: opts.screenshotsDir,
    vaticanusViewports: [],
    vaticanusLacunaEndplate: null,
    leningradRtl375x667: null,
    journeyBOverview: null,
    journeyAVersePivot: null,
    passed: true,
  };

  try {
    const viewports = [
      { vw: 360, vh: 640 },
      { vw: 375, vh: 667 },
      { vw: 390, vh: 700 },
    ];

    for (const vp of viewports) {
      const res = await runVaticanusViewportSuite(browser, baseUrl, vp, opts.screenshotsDir);
      report.vaticanusViewports.push(res);
      if (res.failures.length > 0) report.passed = false;
    }

    report.vaticanusLacunaEndplate = await testVaticanusLacunaEndplate(browser, baseUrl, opts.screenshotsDir);
    if (report.vaticanusLacunaEndplate.failures.length > 0) report.passed = false;

    report.leningradRtl375x667 = await testLeningradRtl375x667(browser, baseUrl, opts.screenshotsDir);
    if (report.leningradRtl375x667.failures.length > 0) report.passed = false;

    report.journeyBOverview = await testJourneyBCodexOverview(browser, baseUrl, opts.screenshotsDir);
    if (report.journeyBOverview.failures.length > 0) report.passed = false;

    report.journeyAVersePivot = await testJourneyAVersePivot(browser, baseUrl);
    if (report.journeyAVersePivot.failures.length > 0) report.passed = false;
  } finally {
    await browser.close();
    await stopStaticServer(server);
  }

  console.log('\n==================== CODEX READER QA REPORT ====================');
  for (const vp of report.vaticanusViewports) {
    const f = vp.fold;
    const status = vp.failures.length === 0 ? 'PASS' : 'FAIL';
    console.log(
      `[${status}] Vaticanus p.1349 (${vp.viewport}): ` +
        `header=${f.header?.height}px, canvas=${f.canvas?.height}px [${f.canvas?.top}..${f.canvas?.bottom}], ` +
        `tray=${f.tray?.height}px [${f.tray?.top}..${f.tray?.bottom}], ` +
        `flipDock=${f.flipDock?.height}px [${f.flipDock?.top}..${f.flipDock?.bottom}], ` +
        `fbBtn=${f.feedbackBtn ? 'VISIBLE' : 'hidden'}, overflowX=${f.overflowX}px, ` +
        `whisper(tray=${vp.detents.whisper.trayHeight}px, canvas=${vp.detents.whisper.canvasHeight}px), ` +
        `expanded(tray=${vp.detents.expanded.trayHeight}px, chips=${vp.detents.expanded.interlinearChips}), ` +
        `crossVerse=${vp.crossVerseTap.before.ref}->${vp.crossVerseTap.after.ref}`,
    );
    for (const err of vp.failures) console.error(`   FAIL: ${err}`);
  }

  const lac = report.vaticanusLacunaEndplate;
  console.log(
    `[${lac.failures.length === 0 ? 'PASS' : 'FAIL'}] Vaticanus p.1518 Lacuna Endplate (375x667): eyebrow="${lac.endplate.eyebrow}", overflowX=${lac.endplate.overflowX}px`,
  );
  for (const err of lac.failures) console.error(`   FAIL: ${err}`);

  const len = report.leningradRtl375x667;
  const ll = len.layout;
  console.log(
    `[${len.failures.length === 0 ? 'PASS' : 'FAIL'}] Leningrad 312v RTL (375x667): ` +
      `header=${ll.header?.height}px, canvas=${ll.canvas?.height}px, tray=${ll.tray?.height}px, ` +
      `nextBtn=[${ll.nextBtn?.left}..${ll.nextBtn?.right}], prevBtn=[${ll.prevBtn?.left}..${ll.prevBtn?.right}], ` +
      `flip=${len.afterFlip.counter}, overflowX=${ll.overflowX}px`,
  );
  for (const err of len.failures) console.error(`   FAIL: ${err}`);

  const jb = report.journeyBOverview;
  console.log(
    `[${jb.failures.length === 0 ? 'PASS' : 'FAIL'}] Journey B (3D Overview -> Open & Read Codex -> Back): cta="${jb.overviewMetrics.btnText}", codexId=${jb.readerOpened.codexId}, returned=${jb.returnedToOverview.isvVisible}`,
  );
  for (const err of jb.failures) console.error(`   FAIL: ${err}`);

  const ja = report.journeyAVersePivot;
  console.log(
    `[${ja.failures.length === 0 ? 'PASS' : 'FAIL'}] Journey A (John 1:14 -> Read Full Folio -> Back): cta="${ja.pivotBtnText}", counter="${ja.readerState.counter}", backPill="${ja.readerState.backBtnText}", returned=${ja.returned.rpsVisible}`,
  );
  for (const err of ja.failures) console.error(`   FAIL: ${err}`);

  if (opts.jsonOut) {
    fs.writeFileSync(opts.jsonOut, JSON.stringify(report, null, 2));
  }

  process.exit(report.passed ? 0 : 1);
}

main().catch((err) => {
  console.error('qa_codex_reader fatal error:', err);
  process.exit(1);
});

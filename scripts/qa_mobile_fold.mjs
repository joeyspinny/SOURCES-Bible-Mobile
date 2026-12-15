#!/usr/bin/env node
/**
 * Repeatable Normal-Mobile Above-the-Fold & UX Gate Script
 *
 * Audits built `dist/` bundles with headless Chromium (Playwright) against
 * real mobile & desktop viewports without scrolling (`scrollY === 0`).
 *
 * Usage:
 *   node scripts/qa_mobile_fold.mjs
 *   node scripts/qa_mobile_fold.mjs --target=mobile
 *   node scripts/qa_mobile_fold.mjs --target=web
 *   node scripts/qa_mobile_fold.mjs --target=both --screenshots=/home/antigravity/scrollseek-cinematic/v2_qa
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOBILE_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MOBILE_DIST = path.join(MOBILE_ROOT, 'dist');
const DEFAULT_WEB_DIST = path.resolve(MOBILE_ROOT, '..', 'SOURCES-Bible-Web', 'dist');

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
    target: 'both',
    mobileDist: DEFAULT_MOBILE_DIST,
    webDist: DEFAULT_WEB_DIST,
    screenshotsDir: null,
    jsonOut: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--target=')) opts.target = arg.slice('--target='.length);
    else if (arg.startsWith('--mobile-dist=')) opts.mobileDist = path.resolve(arg.slice('--mobile-dist='.length));
    else if (arg.startsWith('--web-dist=')) opts.webDist = path.resolve(arg.slice('--web-dist='.length));
    else if (arg.startsWith('--screenshots=')) opts.screenshotsDir = path.resolve(arg.slice('--screenshots='.length));
    else if (arg.startsWith('--json=')) opts.jsonOut = path.resolve(arg.slice('--json='.length));
  }
  return opts;
}

async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const pkgCandidates = ['playwright', 'playwright-core'];
  for (const pkg of pkgCandidates) {
    try {
      const resolved = require.resolve(pkg, { paths: [MOBILE_ROOT, process.cwd()] });
      const mod = await import(pathToFileURL(resolved).href);
      return mod.default ?? mod;
    } catch {
      // try next candidate
    }
  }

  const pyenvDriver =
    '/opt/pyenv/versions/3.12.16/lib/python3.12/site-packages/playwright/driver/package/index.mjs';
  if (fs.existsSync(pyenvDriver)) {
    const mod = await import(pathToFileURL(pyenvDriver).href);
    return mod.default ?? mod;
  }

  throw new Error(
    'Unable to locate Playwright or playwright-core. Install playwright or playwright-core in node_modules.',
  );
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
    // ignore close errors
  }
}

function rectsOverlap(a, b, tolerance = 2) {
  if (!a || !b) return false;
  const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return xOverlap > tolerance && yOverlap > tolerance;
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

async function waitForCampaignVerifyReady(page) {
  await page.waitForSelector('[data-testid="campaign-hub"]', { state: 'visible', timeout: 25000 });
  await page.waitForSelector('[data-testid="ch-manuscript-viewport"]', {
    state: 'visible',
    timeout: 25000,
  });
  await page.waitForSelector('[data-testid="ch-action-dock"]', { state: 'visible', timeout: 25000 });
  await page.waitForSelector('[data-testid="ch-verse-header"]', { state: 'visible', timeout: 25000 });
  await page.waitForSelector('[data-testid="ch-active-word-box"]', { state: 'visible', timeout: 25000 });

  await page.waitForFunction(
    () => {
      const img = document.querySelector('[data-testid="ch-manuscript-viewport"] img.ch-pixel-img');
      if (!img) return false;
      return img.complete && img.naturalWidth > 0;
    },
    { timeout: 25000 },
  );
  await page.waitForTimeout(350);
}

async function measureVerifyFold(page, appKind, vw, vh) {
  return page.evaluate(({ appKind, vw, vh }) => {
    const isVisibleRect = (el) => {
      if (!el) return null;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
        return null;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0.5 || r.height <= 0.5) return null;
      return {
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    };

    const headerEl = document.querySelector('.ch-header');
    const tabsEl =
      document.querySelector('[data-testid="ch-tabs"]')?.closest('.ch-tabs-strip') ||
      document.querySelector('[data-testid="ch-tabs"]');
    const zoneAEl = document.querySelector('.ch-verify-status-strip, .ch-verify-zone-a');
    const canvasEl = document.querySelector('[data-testid="ch-manuscript-viewport"]');
    const wordCardEl = document.querySelector('[data-testid="ch-verse-header"]');
    const targetScriptEl = document.querySelector('[data-testid="ch-verse-header"] .ch-target-script');
    const dockEl = document.querySelector('[data-testid="ch-action-dock"]');
    const wordBoxEl = document.querySelector('[data-testid="ch-active-word-box"]');
    const fbEl = document.querySelector('[data-testid="feedback-open-btn"], .fb-trigger-btn');
    const appHeaderEl = appKind === 'web' ? document.querySelector('.app-header') : null;

    const headerRect = isVisibleRect(headerEl);
    const tabsRect = isVisibleRect(tabsEl);
    const appHeaderRect = isVisibleRect(appHeaderEl);
    const zoneARect = isVisibleRect(zoneAEl);
    const canvasRect = isVisibleRect(canvasEl);
    const wordCardRect = isVisibleRect(wordCardEl);
    const targetScriptRect = isVisibleRect(targetScriptEl);
    const dockRect = isVisibleRect(dockEl);
    const wordBoxRect = isVisibleRect(wordBoxEl);
    const fbRect = isVisibleRect(fbEl);

    let pinnedTopChromeHeight = 0;
    if (headerRect && tabsRect) {
      pinnedTopChromeHeight = tabsRect.bottom - headerRect.top;
    } else if (headerRect) {
      pinnedTopChromeHeight = headerRect.height;
    }
    if (appHeaderRect && vw >= 768) {
      // On desktop web, top site header is separate from ch-header
    }

    return {
      vw,
      vh,
      scrollY: window.scrollY,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      scrollHeight: document.documentElement.scrollHeight,
      pinnedTopChromeHeight: Number(pinnedTopChromeHeight.toFixed(1)),
      appHeader: appHeaderRect,
      header: headerRect,
      tabs: tabsRect,
      zoneA: zoneARect,
      canvas: canvasRect,
      wordCard: wordCardRect,
      targetScript: targetScriptRect,
      dock: dockRect,
      wordBox: wordBoxRect,
      feedbackBtn: fbRect,
      targetScriptText: targetScriptEl?.textContent?.trim() || null,
      verseRefText: document.querySelector('[data-testid="ch-verse-ref"]')?.textContent?.trim() || null,
    };
  }, { appKind, vw, vh });
}

function evaluateVerifyAssertions(m, { isDesktop = false } = {}) {
  const failures = [];
  const vh = m.vh;

  if (m.scrollY !== 0) {
    failures.push(`scrollY expected 0, got ${m.scrollY}`);
  }
  if (m.overflowX > 0) {
    failures.push(`Horizontal overflow ${m.overflowX}px (scrollWidth=${m.scrollWidth} > innerWidth=${m.innerWidth})`);
  }

  if (!isDesktop) {
    if (!(m.pinnedTopChromeHeight > 0 && m.pinnedTopChromeHeight <= 100)) {
      failures.push(`pinnedTopChromeHeight=${m.pinnedTopChromeHeight}px exceeds 100px budget`);
    }
  } else {
    if (!(m.pinnedTopChromeHeight > 0 && m.pinnedTopChromeHeight <= 120)) {
      failures.push(`desktop pinnedTopChromeHeight=${m.pinnedTopChromeHeight}px exceeds 120px`);
    }
  }

  if (!m.canvas) {
    failures.push('Manuscript canvas (.ch-manuscript-viewport) not visible');
  } else {
    if (m.canvas.height < 150) {
      failures.push(`Canvas height=${m.canvas.height.toFixed(1)}px < 150px`);
    }
    if (m.canvas.top < -0.5 || m.canvas.bottom > vh + 0.5) {
      failures.push(`Canvas out of fold [${m.canvas.top.toFixed(1)}, ${m.canvas.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
  }

  if (!m.wordCard || !m.targetScript) {
    failures.push('Target Hebrew/Greek word card or .ch-target-script not visible');
  } else {
    if (m.wordCard.top < -0.5 || m.wordCard.bottom > vh + 0.5) {
      failures.push(`Word card out of fold [${m.wordCard.top.toFixed(1)}, ${m.wordCard.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
    if (m.targetScript.top < -0.5 || m.targetScript.bottom > vh + 0.5) {
      failures.push(`Target script out of fold [${m.targetScript.top.toFixed(1)}, ${m.targetScript.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
  }

  if (!m.dock) {
    failures.push('Pinned Action Dock (.ch-action-dock) not visible');
  } else {
    if (m.dock.top < -0.5 || m.dock.bottom > vh + 0.5) {
      failures.push(`Action dock out of fold [${m.dock.top.toFixed(1)}, ${m.dock.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
    if (!isDesktop && m.canvas && m.dock.top < m.canvas.bottom - 2) {
      failures.push(`Action dock overlaps canvas (dock.top=${m.dock.top.toFixed(1)} < canvas.bottom=${m.canvas.bottom.toFixed(1)})`);
    }
  }

  if (!isDesktop) {
    if (m.feedbackBtn) {
      const overlapsCanvas = rectsOverlap(m.feedbackBtn, m.canvas, 1);
      const overlapsDock = rectsOverlap(m.feedbackBtn, m.dock, 1);
      failures.push(
        `FeedbackComposer trigger button IS visible on mobile at ${JSON.stringify(roundRect(m.feedbackBtn))} (overlapsCanvas=${overlapsCanvas}, overlapsDock=${overlapsDock})`,
      );
    }
  } else if (m.feedbackBtn) {
    if (rectsOverlap(m.feedbackBtn, m.canvas, 1) || rectsOverlap(m.feedbackBtn, m.dock, 1)) {
      failures.push(
        `FeedbackComposer trigger overlaps workspace on desktop: ${JSON.stringify(roundRect(m.feedbackBtn))}`,
      );
    }
  }

  return failures;
}

async function checkFixMode(page, vw, vh, screenshotPath) {
  const fixBtn = page.locator('[data-testid="ch-propose-fix-btn"], [data-testid="ch-adjust-proposal-btn"]').first();
  await fixBtn.waitFor({ state: 'visible', timeout: 8000 });
  await fixBtn.click();
  await page.waitForSelector('[data-testid="ch-edit-box"]', { state: 'visible', timeout: 8000 });
  await page.waitForSelector('[data-testid="ch-save-proposal-btn"]', { state: 'visible', timeout: 8000 });
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(({ vh }) => {
    const rectOf = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    return {
      vh,
      scrollY: window.scrollY,
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      canvas: rectOf('[data-testid="ch-manuscript-viewport"]'),
      editBox: rectOf('[data-testid="ch-edit-box"]'),
      saveBtn: rectOf('[data-testid="ch-save-proposal-btn"]'),
      dock: rectOf('[data-testid="ch-action-dock"]'),
    };
  }, { vh });

  const failures = [];
  if (metrics.scrollY !== 0) failures.push(`FixMode scrollY=${metrics.scrollY}`);
  if (metrics.overflowX > 0) failures.push(`FixMode overflowX=${metrics.overflowX}px`);
  if (!metrics.editBox) {
    failures.push('FixMode .ch-edit-box not visible');
  } else if (metrics.editBox.top < -0.5 || metrics.editBox.bottom > vh + 0.5) {
    failures.push(`FixMode .ch-edit-box out of fold [${metrics.editBox.top.toFixed(1)}, ${metrics.editBox.bottom.toFixed(1)}] vs [0, ${vh}]`);
  }
  if (!metrics.saveBtn) {
    failures.push('FixMode Save Fix/Proposal button not visible');
  } else if (metrics.saveBtn.top < -0.5 || metrics.saveBtn.bottom > vh + 0.5) {
    failures.push(`FixMode Save button out of fold [${metrics.saveBtn.top.toFixed(1)}, ${metrics.saveBtn.bottom.toFixed(1)}] vs [0, ${vh}]`);
  }
  if (metrics.editBox && metrics.dock && metrics.dock.top < metrics.canvas.bottom - 2) {
    failures.push(`FixMode dock overlaps canvas`);
  }

  if (screenshotPath) {
    await page.screenshot({ path: screenshotPath });
  }

  // Test Escape exits Fix Mode cleanly without closing CampaignHub
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const stillEditing = await page.locator('[data-testid="ch-edit-box"]').count();
  const hubStillOpen = await page.locator('[data-testid="campaign-hub"]').count();
  if (stillEditing > 0) {
    // fallback check Cancel if Escape didn't close
    failures.push('Pressing Escape in Fix Mode did not exit Fix Mode');
    const cancelBtn = page.locator('[data-testid="ch-cancel-proposal-btn"]');
    if (await cancelBtn.count()) await cancelBtn.click();
  }
  if (hubStillOpen === 0) {
    failures.push('Pressing Escape in Fix Mode closed the entire CampaignHub');
  }

  return { metrics, failures };
}

async function checkVerseInsightDrawer(page, vw, vh) {
  const trigger = page
    .locator('[data-testid="ch-open-verse-insight-btn"], [data-testid="ch-mobile-verse-trigger"]')
    .first();
  await trigger.waitFor({ state: 'visible', timeout: 8000 });
  await trigger.click();

  const popover = page.locator('[data-testid="ch-insight-popover"]');
  await popover.waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForTimeout(200);

  const sheetRect = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="ch-insight-popover"] .ch-modal-sheet');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  });

  const failures = [];
  if (!sheetRect) {
    failures.push('Insight sheet .ch-modal-sheet missing');
  } else {
    if (sheetRect.top < -0.5 || sheetRect.bottom > vh + 0.5) {
      failures.push(`Insight sheet exceeds viewport height [${sheetRect.top.toFixed(1)}, ${sheetRect.bottom.toFixed(1)}] vs [0, ${vh}]`);
    }
    if (sheetRect.left < -0.5 || sheetRect.right > vw + 0.5) {
      failures.push(`Insight sheet exceeds viewport width [${sheetRect.left.toFixed(1)}, ${sheetRect.right.toFixed(1)}] vs [0, ${vw}]`);
    }
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const openCountAfterEsc = await popover.count();
  const hubStillOpen = await page.locator('[data-testid="campaign-hub"]').count();
  if (openCountAfterEsc > 0) {
    failures.push('Pressing Escape did not close Verse & Insight drawer');
  }
  if (hubStillOpen === 0) {
    failures.push('Pressing Escape on Verse & Insight drawer closed CampaignHub');
  }

  return { sheetRect, failures };
}

async function checkVersesAndStewardsTabs(page, vw, versesScreenshotPath) {
  const failures = [];

  // Verses Tab
  await page.locator('[data-testid="ch-tab-verses"]').click();
  await page.waitForSelector('[data-testid="ch-verses-board"]', { state: 'visible', timeout: 10000 });
  await page.waitForSelector('[data-testid="ch-verse-card"]', { state: 'visible', timeout: 10000 });
  await page.waitForTimeout(250);

  const versesMetrics = await page.evaluate(() => {
    const summaryEl = document.querySelector(
      '[data-testid="ch-hero-strip"], [data-testid="ch-coverage-summary"]',
    );
    const legendEl = document.querySelector('[data-testid="ch-coverage-legend"]');
    const verseCards = document.querySelectorAll('[data-testid="ch-verse-card"]').length;
    const summaryRect = summaryEl ? summaryEl.getBoundingClientRect() : null;
    return {
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasSummary: Boolean(summaryEl && summaryRect && summaryRect.height > 20),
      hasLegend: Boolean(legendEl),
      verseCards,
      summaryHeight: summaryRect ? Number(summaryRect.height.toFixed(1)) : 0,
    };
  });

  if (versesMetrics.overflowX > 0) {
    failures.push(`Verses tab horizontal overflow: ${versesMetrics.overflowX}px`);
  }
  if (!versesMetrics.hasSummary || !versesMetrics.hasLegend) {
    failures.push(`Verses tab missing 3-layer coverage summary/legend (hasSummary=${versesMetrics.hasSummary}, hasLegend=${versesMetrics.hasLegend})`);
  }
  if (versesMetrics.verseCards < 1) {
    failures.push('Verses tab rendered 0 verse cards');
  }

  if (versesScreenshotPath) {
    await page.screenshot({ path: versesScreenshotPath });
  }

  // Stewards Tab
  await page.locator('[data-testid="ch-tab-stewards"]').click();
  await page.waitForSelector('[data-testid="ch-stewards-board"]', { state: 'visible', timeout: 10000 });
  await page.waitForSelector('[data-testid="ch-leaderboard"]', { state: 'visible', timeout: 10000 });
  await page.waitForSelector('[data-testid="ch-spix-download-link"]', { state: 'visible', timeout: 10000 });
  await page.waitForTimeout(250);

  const stewardsMetrics = await page.evaluate(() => {
    const lb = document.querySelector('[data-testid="ch-leaderboard"]');
    const spixBtn = document.querySelector('[data-testid="ch-spix-download-link"]');
    const lbRect = lb ? lb.getBoundingClientRect() : null;
    const spixRect = spixBtn ? spixBtn.getBoundingClientRect() : null;
    return {
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasLeaderboard: Boolean(lb && lbRect && lbRect.height > 20),
      hasSpixExport: Boolean(spixBtn && spixRect && spixRect.height > 15 && spixBtn.getAttribute('href')?.includes('export-spix-patch')),
      spixHref: spixBtn?.getAttribute('href') || null,
    };
  });

  if (stewardsMetrics.overflowX > 0) {
    failures.push(`Stewards tab horizontal overflow: ${stewardsMetrics.overflowX}px`);
  }
  if (!stewardsMetrics.hasLeaderboard) {
    failures.push('Stewards tab leaderboard missing or empty height');
  }
  if (!stewardsMetrics.hasSpixExport) {
    failures.push('Stewards tab .spix.json export button missing or invalid');
  }

  // Return to Verify tab cleanly
  await page.locator('[data-testid="ch-tab-verify"]').click();
  await page.waitForSelector('[data-testid="ch-manuscript-viewport"]', { state: 'visible', timeout: 10000 });

  return { versesMetrics, stewardsMetrics, failures };
}

async function auditApp({ appKind, distDir, browser, screenshotsDir }) {
  const { server, baseUrl } = await startStaticServer(distDir);
  const report = {
    app: appKind,
    distDir,
    viewports: [],
    extraChecks: {},
    pageErrors: [],
    consoleErrors: [],
    passed: true,
  };

  const viewports =
    appKind === 'mobile'
      ? [
          { name: 'android-360x640', vw: 360, vh: 640, isMobile: true, isDesktop: false, screenshot: 'audit_after_mobile_360x640.png' },
          { name: 'iphone-se-375x667', vw: 375, vh: 667, isMobile: true, isDesktop: false, screenshot: 'audit_after_mobile_375x667.png' },
          { name: 'iphone-urlbar-390x700', vw: 390, vh: 700, isMobile: true, isDesktop: false, screenshot: 'audit_after_mobile_390x700.png' },
          { name: 'iphone-full-390x844', vw: 390, vh: 844, isMobile: true, isDesktop: false, screenshot: null },
        ]
      : [
          { name: 'android-360x640', vw: 360, vh: 640, isMobile: true, isDesktop: false, screenshot: null },
          { name: 'iphone-se-375x667', vw: 375, vh: 667, isMobile: true, isDesktop: false, screenshot: 'audit_after_web_mobile_375x667.png' },
          { name: 'desktop-1280x800', vw: 1280, vh: 800, isMobile: false, isDesktop: true, screenshot: 'audit_after_web_desktop_1280x800.png' },
        ];

  try {
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.vw, height: vp.vh },
        deviceScaleFactor: vp.isMobile ? 2 : 1,
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
      });
      const page = await context.newPage();
      const vpPageErrors = [];
      const vpConsoleErrors = [];

      page.on('pageerror', (err) => {
        vpPageErrors.push(err?.message || String(err));
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          vpConsoleErrors.push(msg.text());
        }
      });

      try {
        await page.goto(`${baseUrl}/?game=campaign`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await waitForCampaignVerifyReady(page);

        const verifyMetrics = await measureVerifyFold(page, appKind, vp.vw, vp.vh);
        const verifyFailures = evaluateVerifyAssertions(verifyMetrics, { isDesktop: vp.isDesktop });

        if (screenshotsDir && vp.screenshot) {
          await page.screenshot({ path: path.join(screenshotsDir, vp.screenshot) });
        }

        const vpResult = {
          name: vp.name,
          vw: vp.vw,
          vh: vp.vh,
          verify: {
            pinnedTopChromeHeight: verifyMetrics.pinnedTopChromeHeight,
            header: roundRect(verifyMetrics.header),
            tabs: roundRect(verifyMetrics.tabs),
            zoneA: roundRect(verifyMetrics.zoneA),
            canvas: roundRect(verifyMetrics.canvas),
            wordCard: roundRect(verifyMetrics.wordCard),
            targetScript: roundRect(verifyMetrics.targetScript),
            dock: roundRect(verifyMetrics.dock),
            feedbackBtn: roundRect(verifyMetrics.feedbackBtn),
            overflowX: verifyMetrics.overflowX,
            scrollY: verifyMetrics.scrollY,
            verseRef: verifyMetrics.verseRefText,
            targetScriptText: verifyMetrics.targetScriptText,
          },
          failures: [...verifyFailures],
          pageErrors: vpPageErrors,
          consoleErrors: vpConsoleErrors,
        };

        // Fix Mode checks on 360x640 and 375x667
        if (vp.vw === 360 || vp.vw === 375) {
          const fixShot =
            appKind === 'mobile' && vp.vw === 375 && screenshotsDir
              ? path.join(screenshotsDir, 'audit_after_mobile_fixmode_375x667.png')
              : null;
          const fixRes = await checkFixMode(page, vp.vw, vp.vh, fixShot);
          vpResult.fixMode = {
            editBox: roundRect(fixRes.metrics.editBox),
            saveBtn: roundRect(fixRes.metrics.saveBtn),
            canvas: roundRect(fixRes.metrics.canvas),
            dock: roundRect(fixRes.metrics.dock),
            overflowX: fixRes.metrics.overflowX,
            scrollY: fixRes.metrics.scrollY,
          };
          vpResult.failures.push(...fixRes.failures);
        }

        // Insight Drawer + Tabs checks on 375x667
        if (vp.vw === 375) {
          const insightRes = await checkVerseInsightDrawer(page, vp.vw, vp.vh);
          vpResult.insightDrawer = {
            sheetRect: roundRect(insightRes.sheetRect),
          };
          vpResult.failures.push(...insightRes.failures);

          const versesShot =
            appKind === 'mobile' && screenshotsDir
              ? path.join(screenshotsDir, 'audit_after_mobile_verses_375x667.png')
              : null;
          const tabsRes = await checkVersesAndStewardsTabs(page, vp.vw, versesShot);
          vpResult.versesTab = tabsRes.versesMetrics;
          vpResult.stewardsTab = tabsRes.stewardsMetrics;
          vpResult.failures.push(...tabsRes.failures);
        }

        if (vpPageErrors.length > 0) {
          vpResult.failures.push(`Uncaught pageerrors (${vpPageErrors.length}): ${vpPageErrors.join(' | ')}`);
          report.pageErrors.push(...vpPageErrors);
        }
        if (vpConsoleErrors.length > 0) {
          report.consoleErrors.push(...vpConsoleErrors);
        }
        if (vpResult.failures.length > 0) {
          report.passed = false;
        }
        report.viewports.push(vpResult);
      } finally {
        await context.close();
      }
    }

    // Extra deep-link check: finish-jonah at 375x667
    if (appKind === 'mobile') {
      const ctx = await browser.newContext({
        viewport: { width: 375, height: 667 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      });
      const page = await ctx.newPage();
      const jonahPageErrors = [];
      page.on('pageerror', (err) => jonahPageErrors.push(err?.message || String(err)));
      try {
        await page.goto(`${baseUrl}/?game=campaign&campaign=finish-jonah`, {
          waitUntil: 'domcontentloaded',
          timeout: 30000,
        });
        await waitForCampaignVerifyReady(page);
        const m = await measureVerifyFold(page, appKind, 375, 667);
        const failures = evaluateVerifyAssertions(m, { isDesktop: false });
        if (jonahPageErrors.length > 0) {
          failures.push(`Jonah pageerrors: ${jonahPageErrors.join(' | ')}`);
        }
        if (failures.length > 0) report.passed = false;
        report.extraChecks.finishJonah375x667 = {
          pinnedTopChromeHeight: m.pinnedTopChromeHeight,
          canvas: roundRect(m.canvas),
          wordCard: roundRect(m.wordCard),
          dock: roundRect(m.dock),
          overflowX: m.overflowX,
          verseRef: m.verseRefText,
          targetScriptText: m.targetScriptText,
          failures,
        };
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await stopStaticServer(server);
  }

  return report;
}

function printSummary(reports) {
  for (const r of reports) {
    console.log(`\n==================== ${r.app.toUpperCase()} (${r.distDir}) ====================`);
    for (const vp of r.viewports) {
      const v = vp.verify;
      const status = vp.failures.length === 0 ? 'PASS' : 'FAIL';
      console.log(
        `[${status}] ${vp.name} (${vp.vw}×${vp.vh}): ` +
          `topChrome=${v.pinnedTopChromeHeight}px (hdr=${v.header?.height}px, tabs=${v.tabs?.height}px), ` +
          `canvas=[${v.canvas?.top}..${v.canvas?.bottom} h=${v.canvas?.height}], ` +
          `wordCard=[${v.wordCard?.top}..${v.wordCard?.bottom} h=${v.wordCard?.height}], ` +
          `dock=[${v.dock?.top}..${v.dock?.bottom} h=${v.dock?.height}], ` +
          `fbBtn=${v.feedbackBtn ? JSON.stringify(v.feedbackBtn) : 'hidden'}, ` +
          `overflowX=${v.overflowX}px, pageErrors=${vp.pageErrors.length}, consoleErrors=${vp.consoleErrors.length}`,
      );
      if (vp.fixMode) {
        console.log(
          `   FixMode: editBox=[${vp.fixMode.editBox?.top}..${vp.fixMode.editBox?.bottom}], ` +
            `saveBtn=[${vp.fixMode.saveBtn?.top}..${vp.fixMode.saveBtn?.bottom}], overflowX=${vp.fixMode.overflowX}px`,
        );
      }
      if (vp.insightDrawer) {
        console.log(`   InsightDrawer: sheet=${JSON.stringify(vp.insightDrawer.sheetRect)}`);
      }
      if (vp.versesTab) {
        console.log(
          `   VersesTab: summary=${vp.versesTab.hasSummary} (${vp.versesTab.summaryHeight}px), cards=${vp.versesTab.verseCards}, overflowX=${vp.versesTab.overflowX}px`,
        );
      }
      if (vp.stewardsTab) {
        console.log(
          `   StewardsTab: leaderboard=${vp.stewardsTab.hasLeaderboard}, spixExport=${vp.stewardsTab.hasSpixExport}, overflowX=${vp.stewardsTab.overflowX}px`,
        );
      }
      for (const f of vp.failures) {
        console.error(`   FAIL: ${f}`);
      }
    }
    if (r.extraChecks.finishJonah375x667) {
      const j = r.extraChecks.finishJonah375x667;
      console.log(
        `[${j.failures.length === 0 ? 'PASS' : 'FAIL'}] finish-jonah (375×667): ` +
          `topChrome=${j.pinnedTopChromeHeight}px, canvas=[${j.canvas?.top}..${j.canvas?.bottom}], ` +
          `wordCard=[${j.wordCard?.top}..${j.wordCard?.bottom}], dock=[${j.dock?.top}..${j.dock?.bottom}], ` +
          `overflowX=${j.overflowX}px`,
      );
      for (const f of j.failures) console.error(`   FAIL: ${f}`);
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.screenshotsDir) {
    fs.mkdirSync(opts.screenshotsDir, { recursive: true });
  }

  const pw = await loadPlaywright();
  const executablePath = findChromiumExecutable();
  const browser = await pw.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const reports = [];
  try {
    if (opts.target === 'mobile' || opts.target === 'both') {
      reports.push(
        await auditApp({
          appKind: 'mobile',
          distDir: opts.mobileDist,
          browser,
          screenshotsDir: opts.screenshotsDir,
        }),
      );
    }
    if (opts.target === 'web' || opts.target === 'both') {
      reports.push(
        await auditApp({
          appKind: 'web',
          distDir: opts.webDist,
          browser,
          screenshotsDir: opts.screenshotsDir,
        }),
      );
    }
  } finally {
    await browser.close();
  }

  printSummary(reports);

  if (opts.jsonOut) {
    fs.writeFileSync(opts.jsonOut, JSON.stringify(reports, null, 2));
  }

  const allPassed = reports.every((r) => r.passed);
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error('qa_mobile_fold fatal error:', err);
  process.exit(1);
});

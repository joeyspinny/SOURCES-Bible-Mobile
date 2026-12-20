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
    const verseRibbonEl = document.querySelector('[data-testid="ch-verse-ribbon"]');
    const neighborBoxCount = document.querySelectorAll('[data-testid="ch-neighbor-box"]').length;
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
    const verseRibbonRect = isVisibleRect(verseRibbonEl);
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
      verseRibbon: verseRibbonRect,
      neighborBoxCount,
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

  if (m.neighborBoxCount < 1) {
    failures.push(`Expected >= 1 surrounding neighbor box ([data-testid="ch-neighbor-box"]), got ${m.neighborBoxCount}`);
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

  if (!m.verseRibbon) {
    failures.push('Interactive verse word-ribbon ([data-testid="ch-verse-ribbon"]) not visible');
  } else if (m.verseRibbon.top < -0.5 || m.verseRibbon.bottom > vh + 0.5) {
    failures.push(`Verse ribbon out of fold [${m.verseRibbon.top.toFixed(1)}, ${m.verseRibbon.bottom.toFixed(1)}] vs [0, ${vh}]`);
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

async function checkFixMode(
  page,
  vw,
  vh,
  { isDesktop = false, screenshotPath = null, testDragResize = false, resizedScreenshotPath = null } = {},
) {
  const fixBtn = page.locator('[data-testid="ch-propose-fix-btn"], [data-testid="ch-adjust-proposal-btn"]').first();
  await fixBtn.waitFor({ state: 'visible', timeout: 8000 });
  await fixBtn.click();

  const firstOutcome = await Promise.race([
    page
      .waitForSelector('[data-testid="optional-login-prompt"]', { state: 'visible', timeout: 8000 })
      .then(() => 'login-prompt'),
    page
      .waitForSelector('[data-testid="ch-edit-box"]', { state: 'visible', timeout: 8000 })
      .then(() => 'edit-box'),
  ]);
  if (firstOutcome === 'login-prompt') {
    const continueGuestBtn = page.locator('[data-testid="auth-continue-guest-btn"]');
    await continueGuestBtn.waitFor({ state: 'visible', timeout: 5000 });
    await continueGuestBtn.click();
  }

  await page.waitForSelector('[data-testid="ch-edit-box"]', { state: 'visible', timeout: 8000 });
  await page.waitForSelector('[data-testid="ch-save-proposal-btn"]', { state: 'visible', timeout: 8000 });
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(({ vh }) => {
    const rectOf = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0.5 || r.height <= 0.5) return null;
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    return {
      vh,
      scrollY: window.scrollY,
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      canvas: rectOf('[data-testid="ch-manuscript-viewport"]'),
      editBox: rectOf('[data-testid="ch-edit-box"]'),
      saveBtn: rectOf('[data-testid="ch-save-proposal-btn"]'),
      unreadableBtn: rectOf('[data-testid="ch-edit-unreadable-btn"]'),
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
  if (!metrics.unreadableBtn) {
    failures.push('FixMode [data-testid="ch-edit-unreadable-btn"] ("Too hard to read?") not visible');
  } else if (
    metrics.unreadableBtn.top < -0.5 ||
    metrics.unreadableBtn.bottom > vh + 0.5 ||
    metrics.unreadableBtn.left < -0.5 ||
    metrics.unreadableBtn.right > vw + 0.5
  ) {
    failures.push(
      `FixMode "Too hard to read?" button out of viewport [${metrics.unreadableBtn.top.toFixed(1)}, ${metrics.unreadableBtn.bottom.toFixed(1)}]`,
    );
  }
  if (!isDesktop && metrics.editBox && metrics.dock && metrics.dock.top < metrics.canvas.bottom - 2) {
    failures.push(`FixMode dock overlaps canvas`);
  }

  if (screenshotPath) {
    await page.screenshot({ path: screenshotPath });
  }

  let resizeMetrics = null;
  if (testDragResize && metrics.editBox) {
    const editBoxLoc = page.locator('[data-testid="ch-edit-box"]');
    const seHandle = page.locator('[data-testid="ch-edit-corner-se"]');
    const eHandle = page.locator('[data-testid="ch-edit-edge-e"]');

    const beforeBox = await editBoxLoc.boundingBox();
    await seHandle.waitFor({ state: 'visible', timeout: 5000 });
    const seRect = await seHandle.boundingBox();

    if (!beforeBox || !seRect) {
      failures.push('Missing boundingBox for ch-edit-box or ch-edit-corner-se during resize proof');
    } else {
      const seStartX = seRect.x + seRect.width / 2;
      const seStartY = seRect.y + seRect.height / 2;
      await page.mouse.move(seStartX, seStartY);
      await page.mouse.down();
      await page.mouse.move(seStartX + 32, seStartY + 18, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(180);

      const afterBox = await editBoxLoc.boundingBox();
      if (!afterBox) {
        failures.push('ch-edit-box disappeared after SE corner drag');
      } else {
        if (!(afterBox.width > beforeBox.width + 10)) {
          failures.push(
            `SE corner drag did not widen editBox enough: beforeW=${beforeBox.width.toFixed(1)} -> afterW=${afterBox.width.toFixed(1)} (expected > +10px)`,
          );
        }
        if (!(afterBox.height > beforeBox.height + 6)) {
          failures.push(
            `SE corner drag did not heighten editBox enough: beforeH=${beforeBox.height.toFixed(1)} -> afterH=${afterBox.height.toFixed(1)} (expected > +6px)`,
          );
        }
        if (!(Math.abs(afterBox.x - beforeBox.x) < 4)) {
          failures.push(
            `SE corner drag shifted editBox.x instead of anchoring left edge: beforeX=${beforeBox.x.toFixed(1)} -> afterX=${afterBox.x.toFixed(1)} (diff=${Math.abs(afterBox.x - beforeBox.x).toFixed(1)}px)`,
          );
        }

        if (resizedScreenshotPath) {
          await page.screenshot({ path: resizedScreenshotPath });
        }

        await eHandle.waitFor({ state: 'visible', timeout: 5000 });
        const eRect = await eHandle.boundingBox();
        if (!eRect) {
          failures.push('Missing boundingBox for ch-edit-edge-e during resize proof');
        } else {
          const eStartX = eRect.x + eRect.width / 2;
          const eStartY = eRect.y + eRect.height / 2;
          await page.mouse.move(eStartX, eStartY);
          await page.mouse.down();
          await page.mouse.move(eStartX + 24, eStartY, { steps: 6 });
          await page.mouse.up();
          await page.waitForTimeout(180);

          const afterE = await editBoxLoc.boundingBox();
          if (!afterE) {
            failures.push('ch-edit-box disappeared after E edge drag');
          } else {
            if (!(afterE.width > afterBox.width + 8)) {
              failures.push(
                `E edge drag did not widen editBox enough: afterSE_W=${afterBox.width.toFixed(1)} -> afterE_W=${afterE.width.toFixed(1)} (expected > +8px)`,
              );
            }
            resizeMetrics = {
              beforeBox: {
                x: Number(beforeBox.x.toFixed(1)),
                y: Number(beforeBox.y.toFixed(1)),
                width: Number(beforeBox.width.toFixed(1)),
                height: Number(beforeBox.height.toFixed(1)),
              },
              afterSE: {
                x: Number(afterBox.x.toFixed(1)),
                y: Number(afterBox.y.toFixed(1)),
                width: Number(afterBox.width.toFixed(1)),
                height: Number(afterBox.height.toFixed(1)),
              },
              afterE: {
                x: Number(afterE.x.toFixed(1)),
                y: Number(afterE.y.toFixed(1)),
                width: Number(afterE.width.toFixed(1)),
                height: Number(afterE.height.toFixed(1)),
              },
            };
          }
        }
      }
    }
  }

  // Test Escape exits Fix Mode cleanly without closing CampaignHub
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const stillEditing = await page.locator('[data-testid="ch-edit-box"]').count();
  const hubStillOpen = await page.locator('[data-testid="campaign-hub"]').count();
  if (stillEditing > 0) {
    failures.push('Pressing Escape in Fix Mode did not exit Fix Mode');
    const cancelBtn = page.locator('[data-testid="ch-cancel-proposal-btn"]');
    if (await cancelBtn.count()) await cancelBtn.click();
  }
  if (hubStillOpen === 0) {
    failures.push('Pressing Escape in Fix Mode closed the entire CampaignHub');
  }

  return { metrics, resizeMetrics, failures };
}

async function checkNeighborsAndRibbon(page, vw, vh, { peekScreenshotPath = null } = {}) {
  const failures = [];
  const neighborLocator = page.locator('[data-testid="ch-neighbor-box"]');
  const initialNeighborCount = await neighborLocator.count();
  if (initialNeighborCount < 1) {
    failures.push(`Expected >= 1 [data-testid="ch-neighbor-box"] on canvas, got ${initialNeighborCount}`);
  }

  const ribbonRect = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="ch-verse-ribbon"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  });
  if (!ribbonRect) {
    failures.push('[data-testid="ch-verse-ribbon"] not found');
  } else if (ribbonRect.top < -0.5 || ribbonRect.bottom > vh + 0.5) {
    failures.push(`Verse ribbon out of fold [${ribbonRect.top.toFixed(1)}, ${ribbonRect.bottom.toFixed(1)}] vs [0, ${vh}]`);
  }

  // Find a non-target pill in the ribbon that matches a rendered neighbor box on the canvas
  const clickedNeighborWordKey = await page.evaluate(() => {
    const neighborKeys = new Set(
      Array.from(document.querySelectorAll('[data-testid="ch-neighbor-box"]'))
        .map((el) => el.getAttribute('data-word-key'))
        .filter(Boolean),
    );
    const pills = Array.from(
      document.querySelectorAll(
        '[data-testid="ch-verse-ribbon"] [data-testid="ch-ribbon-pill"], [data-testid="ch-verse-ribbon"] [data-testid="ch-ribbon-word"]',
      ),
    );
    const nonTarget = pills.filter(
      (p) =>
        !p.hasAttribute('data-ribbon-target') &&
        !p.hasAttribute('data-is-target') &&
        !p.classList.contains('is-target'),
    );
    const onCanvasPill = nonTarget.find((p) => neighborKeys.has(p.getAttribute('data-word-key')));
    const chosen = onCanvasPill || nonTarget[0] || null;
    if (!chosen) return null;
    chosen.setAttribute('data-qa-peek-target', '1');
    return chosen.getAttribute('data-word-key') || 'selected';
  });

  let peekIlluminated = false;
  if (!clickedNeighborWordKey) {
    failures.push('Could not find any non-target neighbor word pill in [data-testid="ch-verse-ribbon"]');
  } else {
    const pillLoc = page.locator('[data-qa-peek-target="1"]').first();
    await pillLoc.scrollIntoViewIfNeeded();
    await pillLoc.click();
    await page.waitForTimeout(220);

    const peekLabelCount = await page.locator('.ch-neighbor-peek-label').count();
    const peekBarVisible = await page
      .locator('[data-testid="ch-peek-clear-btn"], [data-testid="ch-peek-back-btn"]')
      .first()
      .isVisible()
      .catch(() => false);
    const verifyThisVisible = await page
      .locator('[data-testid="ch-peek-verify-btn"]')
      .first()
      .isVisible()
      .catch(() => false);
    peekIlluminated = peekLabelCount >= 1 && peekBarVisible && verifyThisVisible;
    if (!peekIlluminated) {
      failures.push(
        `Neighbor peek state did not illuminate cleanly (peekLabelCount=${peekLabelCount}, targetBackBtn=${peekBarVisible}, verifyThisBtn=${verifyThisVisible})`,
      );
    }

    if (peekScreenshotPath) {
      await page.screenshot({ path: peekScreenshotPath });
    }

    // Clear peek back to target
    const backBtn = page.locator('[data-testid="ch-peek-clear-btn"], [data-testid="ch-peek-back-btn"]').first();
    if (await backBtn.isVisible().catch(() => false)) {
      await backBtn.click();
      await page.waitForTimeout(180);
    }
    const labelAfterClear = await page.locator('.ch-neighbor-peek-label').count();
    if (labelAfterClear > 0) {
      failures.push('Clicking ← Target did not clear .ch-neighbor-peek-label');
    }
  }

  // Test Words toggle hides and restores ch-neighbor-box cleanly
  const toggleBtn = page.locator('[data-testid="ch-neighbors-toggle"]');
  await toggleBtn.waitFor({ state: 'visible', timeout: 5000 });
  await toggleBtn.click();
  await page.waitForTimeout(180);
  const countWhenHidden = await neighborLocator.count();
  if (countWhenHidden !== 0) {
    failures.push(`Expected 0 neighbor boxes after toggling [data-testid="ch-neighbors-toggle"] off, got ${countWhenHidden}`);
  }
  await toggleBtn.click();
  await page.waitForTimeout(180);
  const countWhenRestored = await neighborLocator.count();
  if (countWhenRestored !== initialNeighborCount) {
    failures.push(
      `Expected ${initialNeighborCount} neighbor boxes restored after toggling [data-testid="ch-neighbors-toggle"] on, got ${countWhenRestored}`,
    );
  }

  return {
    initialNeighborCount,
    countWhenHidden,
    countWhenRestored,
    peekIlluminated,
    ribbonRect: roundRect(ribbonRect),
    failures,
  };
}

async function checkFlagMenuAndUnreadable(page, vw, vh, { flagScreenshotPath = null } = {}) {
  const failures = [];
  const capturedVotes = [];

  const voteRouteHandler = async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      let body = null;
      try {
        body = req.postDataJSON();
      } catch {
        body = req.postData();
      }
      capturedVotes.push(body);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
      return;
    }
    await route.continue();
  };

  await page.route('**/api/validations/vote', voteRouteHandler);

  try {
    const flagBtn = page.locator('[data-testid="ch-flag-btn"]');
    if (!(await flagBtn.isVisible().catch(() => false))) {
      // If active item is a foreign proposal, skip once to reach a normal item with Flag
      const skipBtn = page.locator('[data-testid="ch-skip-btn"]');
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await page.waitForTimeout(250);
      }
    }
    await flagBtn.waitFor({ state: 'visible', timeout: 8000 });

    const beforeState = await page.evaluate(() => {
      const targetPill = document.querySelector(
        '[data-testid="ch-ribbon-pill"][data-ribbon-target="true"], [data-testid="ch-ribbon-word"][data-is-target="true"]',
      );
      return {
        wordKey: targetPill?.getAttribute('data-word-key') || null,
        script: document.querySelector('[data-testid="ch-verse-header"] .ch-target-script')?.textContent?.trim() || null,
      };
    });

    await flagBtn.click();
    const menuLoc = page.locator('[data-testid="ch-flag-menu"]');
    const misplacedLoc = page.locator('[data-testid="ch-flag-misplaced"]');
    const unreadableLoc = page.locator('[data-testid="ch-flag-unreadable"]');

    await menuLoc.waitFor({ state: 'visible', timeout: 5000 });
    await misplacedLoc.waitFor({ state: 'visible', timeout: 5000 });
    await unreadableLoc.waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(160);

    const menuBox = await menuLoc.boundingBox();
    if (!menuBox) {
      failures.push('ch-flag-menu boundingBox missing');
    } else if (
      menuBox.x < -0.5 ||
      menuBox.y < -0.5 ||
      menuBox.x + menuBox.width > vw + 0.5 ||
      menuBox.y + menuBox.height > vh + 0.5
    ) {
      failures.push(
        `ch-flag-menu exceeds viewport bounds (${JSON.stringify(menuBox)} vs ${vw}×${vh})`,
      );
    }

    if (flagScreenshotPath) {
      await page.screenshot({ path: flagScreenshotPath });
    }

    // Escape closes Flag menu cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(180);
    const menuCountAfterEsc = await menuLoc.count();
    if (menuCountAfterEsc !== 0) {
      failures.push('Pressing Escape did not close [data-testid="ch-flag-menu"]');
    }

    // Re-open and click "Scroll too hard to read" -> assert verdict === 'unreadable' and queue advances
    await flagBtn.click();
    await unreadableLoc.waitFor({ state: 'visible', timeout: 5000 });
    await unreadableLoc.click();

    await page.waitForFunction(
      ({ prevKey }) => {
        const pill = document.querySelector(
          '[data-testid="ch-ribbon-pill"][data-ribbon-target="true"], [data-testid="ch-ribbon-word"][data-is-target="true"]',
        );
        const curKey = pill?.getAttribute('data-word-key') || null;
        return prevKey ? curKey !== prevKey : Boolean(document.querySelector('[data-testid="ch-toast"]'));
      },
      { prevKey: beforeState.wordKey },
      { timeout: 10000 },
    );

    const afterState = await page.evaluate(() => {
      const targetPill = document.querySelector(
        '[data-testid="ch-ribbon-pill"][data-ribbon-target="true"], [data-testid="ch-ribbon-word"][data-is-target="true"]',
      );
      return {
        wordKey: targetPill?.getAttribute('data-word-key') || null,
        script: document.querySelector('[data-testid="ch-verse-header"] .ch-target-script')?.textContent?.trim() || null,
      };
    });

    const lastVote = capturedVotes[capturedVotes.length - 1] || null;
    if (!lastVote) {
      failures.push('No POST **/api/validations/vote request intercepted after clicking ch-flag-unreadable');
    } else if (lastVote.verdict !== 'unreadable') {
      failures.push(`Expected intercepted vote verdict === "unreadable", got "${lastVote.verdict}"`);
    }

    if (beforeState.wordKey && afterState.wordKey === beforeState.wordKey) {
      failures.push(`Queue did not advance after unreadable vote (still on wordKey=${beforeState.wordKey})`);
    }

    return {
      menuBox: menuBox
        ? {
            x: Number(menuBox.x.toFixed(1)),
            y: Number(menuBox.y.toFixed(1)),
            width: Number(menuBox.width.toFixed(1)),
            height: Number(menuBox.height.toFixed(1)),
          }
        : null,
      capturedVoteCount: capturedVotes.length,
      verdict: lastVote?.verdict || null,
      beforeWordKey: beforeState.wordKey,
      afterWordKey: afterState.wordKey,
      failures,
    };
  } finally {
    await page.unroute('**/api/validations/vote', voteRouteHandler);
  }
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

function buildFallbackSecondWitnessPayload() {
  const isa1Path = path.join(MOBILE_ROOT, 'public', 'pixel-map', 'isaiah', '1.json');
  let words = [];
  try {
    const raw = JSON.parse(fs.readFileSync(isa1Path, 'utf8'));
    const v5 = (raw?.verses?.['5'] || []).find((w) => w.manuscriptId === '1qisa-a');
    if (v5 && Array.isArray(v5.words)) {
      words = v5.words.map((wd, i) => ({
        wordKey: `1qisa-a:isaiah:1:5:${wd.idx ?? i}`,
        manuscriptId: '1qisa-a',
        manuscriptName: v5.manuscriptName || 'Great Isaiah Scroll (1QIsaᵃ)',
        siglum: v5.siglum || '1QIsaᵃ',
        dateDisplay: v5.dateDisplay || 'c. 125 BCE',
        language: v5.language || 'Hebrew',
        folio: v5.folio || 'Col. 1',
        imagePath: v5.imagePath || '/images/dss/1qisa-a/col_01.jpg',
        imageWidth: v5.imageWidth || 856,
        imageHeight: v5.imageHeight || 1600,
        bookId: 'isaiah',
        bookName: 'Isaiah',
        chapter: 1,
        verse: 5,
        wordIdx: wd.idx ?? i,
        origWord: wd.orig || '',
        ancientWord: wd.ancient || '',
        translit: wd.translit || '',
        gloss: wd.gloss || '',
        fullVerseEn: 'Why will you still be struck down? Why will you continue to rebel?',
        englishPhrase: wd.englishPhraseMatch || wd.gloss || '',
        precisionSource: 'dss-cv-ocr',
        moeTier: i < 4 ? 'tier2_needs_review' : 'dss_cv_ocr',
        aiBoxPct: wd.pct,
        validatedBoxPct: null,
        latestProposalBoxPct: i < 4 ? wd.pct : null,
        displayBoxPct: wd.pct,
        effectiveBoxPct: wd.pct,
        displayState: i < 4 ? 'proposed' : 'unvalidated',
        status: i < 4 ? 'proposed' : 'unvalidated',
        yesVotes: 0,
        noVotes: 0,
        damagedVotes: 0,
        flagged: false,
        proposals: i < 4 ? [{ voter_uid: 'u-co-1', contributor_name: 'Miriam K.', box: wd.pct }] : [],
        proposedByName: i < 4 ? 'Miriam K.' : null,
        proposedByUid: i < 4 ? 'u-co-1' : null,
        proposedAt: i < 4 ? Date.now() : null,
        confirmedByNames: [],
        needsSecondWitness: i < 4,
        campaignSlug: 'community-second-witness',
        validatedBy: null,
        validatedAt: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        userVerdict: null,
        userProposedBoxPct: null,
      }));
    }
  } catch {
    words = [];
  }

  const campaign = {
    slug: 'community-second-witness',
    title: 'Approve Proposed Mappings',
    seasonTag: 'Community 2nd Witness',
    subtitle: 'Review & approve word boxes proposed by fellow readers',
    description: 'Review and confirm word-box alignments proposed by fellow readers.',
    featured: true,
    status: 'active',
    manuscripts: ['1qisa-a'],
    targetVersesCount: 1,
    totalWords: words.length,
    confirmedWords: 0,
    proposedWords: 4,
    proposedCount: 4,
    verifiedCount: 30,
    remainingProposed: 4,
    flaggedWords: 0,
    aiWords: Math.max(0, words.length - 4),
    neuralAlignedWords: 0,
    needsHumanWords: words.length,
    pctComplete: 0,
    pctAlignedOrConfirmed: 0,
    pctHumanConfirmed: 0,
    exceptionQueueCount: words.length,
    allQueueCount: words.length,
    contributorCount: 3,
    awaitingSecondWitnessCount: 4,
  };

  return {
    campaign,
    list: {
      ok: true,
      campaigns: [campaign],
      globalStats: {
        totalWords: words.length,
        confirmedWords: 30,
        proposedWords: 4,
        flaggedWords: 0,
        aiWords: 0,
        pctComplete: 88,
        contributorCount: 3,
        totalVotes: 40,
      },
      leaderboard: [],
      activity: [],
    },
    detail: {
      ok: true,
      campaign,
      mode: 'exceptions',
      exceptionQueueCount: words.length,
      allQueueCount: words.length,
      verses: words.length
        ? [
            {
              ref: 'Isaiah 1:5',
              bookId: 'isaiah',
              bookName: 'Isaiah',
              chapter: 1,
              verse: 5,
              fullVerseEn: 'Why will you still be struck down? Why will you continue to rebel?',
              confirmedCount: 0,
              proposedCount: 4,
              flaggedCount: 0,
              aiCount: Math.max(0, words.length - 4),
              totalCount: words.length,
              pctComplete: 0,
              words,
            },
          ]
        : [],
      queue: words,
      leaderboard: [],
      globalLeaderboard: [],
      recentActivity: [],
    },
  };
}

async function installOpsEngagementMocks(page, appKind = 'mobile') {
  const fallbackCampaignData = buildFallbackSecondWitnessPayload();
  await page.route('**/api/auth/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/auth/providers')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          providers: { google: true, github: true, magicLink: true },
          nativeCallbackScheme: 'sourcesbible://auth/callback',
          authOptional: true,
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        authenticated: false,
        user: null,
        engagement: { xp: 0, tierLevel: 1, tierName: 'Explorer', showOnLeaderboard: false },
      }),
    });
  });
  await page.route('**/api/engagement/**', async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, entries: [], totalOptedIn: 0 }),
    });
  });
  await page.route('**/api/notifications**', async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, unreadCount: 0, notifications: [] }),
    });
  });
  if (appKind === 'mobile') {
    await page.route('**/api/campaigns**', async (route) => {
      const url = new URL(route.request().url());
      try {
        const upstream = await route.fetch();
        if (upstream.ok()) {
          const text = await upstream.text();
          const parsed = JSON.parse(text);
          if (url.pathname === '/api/campaigns') {
            const hasCommunity = Array.isArray(parsed?.campaigns) &&
              parsed.campaigns.some((c) => c.slug === 'community-second-witness');
            if (hasCommunity) {
              return route.fulfill({ status: 200, contentType: 'application/json', body: text });
            }
          } else if (url.pathname === '/api/campaigns/community-second-witness') {
            if (Array.isArray(parsed?.queue) && parsed.queue.length > 0) {
              return route.fulfill({ status: 200, contentType: 'application/json', body: text });
            }
          } else {
            return route.fulfill({ status: 200, contentType: 'application/json', body: text });
          }
        }
      } catch {
        // Fallback cleanly when offline or before worker rollout
      }
      const payload =
        url.pathname === '/api/campaigns' ? fallbackCampaignData.list : fallbackCampaignData.detail;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload),
      });
    });
  }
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
          { name: 'android-360x640', vw: 360, vh: 640, isMobile: true, isDesktop: false, screenshot: 'v3_mobile_neighbors_360x640.png' },
          { name: 'iphone-se-375x667', vw: 375, vh: 667, isMobile: true, isDesktop: false, screenshot: null },
          { name: 'iphone-urlbar-390x700', vw: 390, vh: 700, isMobile: true, isDesktop: false, screenshot: null },
          { name: 'iphone-full-390x844', vw: 390, vh: 844, isMobile: true, isDesktop: false, screenshot: null },
        ]
      : [
          { name: 'android-360x640', vw: 360, vh: 640, isMobile: true, isDesktop: false, screenshot: null },
          { name: 'iphone-se-375x667', vw: 375, vh: 667, isMobile: true, isDesktop: false, screenshot: null },
          { name: 'desktop-1280x800', vw: 1280, vh: 800, isMobile: false, isDesktop: true, screenshot: 'v3_web_desktop_1280x800.png' },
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
      await installOpsEngagementMocks(page, appKind);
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
        const homeFailures = [];
        if (appKind === 'mobile' && (vp.vw === 360 || vp.vw === 375 || vp.vw === 390)) {
          await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await page.waitForSelector('[data-testid="home-card-daily-run"]', {
            state: 'visible',
            timeout: 20000,
          });
          await page.waitForTimeout(350);
          const homeCheck = await page.evaluate(({ vw, vh }) => {
            const card = document.querySelector('[data-testid="home-card-daily-run"]');
            const title = card?.querySelector('.daily-run-home-title')?.textContent?.trim() || '';
            const cta = card?.querySelector('[data-testid="home-card-tried-badge"]')?.textContent?.trim() || '';
            const bodyText = document.body?.innerText || '';
            const r = card?.getBoundingClientRect();
            return {
              vw,
              vh,
              overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
              title,
              cta,
              hasHolidayCopy: /\badvent\b|\bnativity\b/i.test(bodyText),
              rect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null,
            };
          }, { vw: vp.vw, vh: vp.vh });

          if (homeCheck.overflowX > 0) {
            homeFailures.push(`Home screen horizontal overflow ${homeCheck.overflowX}px`);
          }
          if (homeCheck.hasHolidayCopy) {
            homeFailures.push('Home screen contains holiday Advent/Nativity copy');
          }
          if (!homeCheck.title.includes('Approve Proposed Mappings')) {
            homeFailures.push(`Expected Home Hero title "Approve Proposed Mappings", got "${homeCheck.title}"`);
          }
          if (!homeCheck.cta.includes('Review Proposals')) {
            homeFailures.push(`Expected Home Hero CTA "Review Proposals →", got "${homeCheck.cta}"`);
          }
          if (
            !homeCheck.rect ||
            homeCheck.rect.left < -0.5 ||
            homeCheck.rect.right > vp.vw + 0.5 ||
            homeCheck.rect.bottom > vp.vh + 0.5
          ) {
            homeFailures.push(`Home Hero card out of bounds: ${JSON.stringify(homeCheck.rect)} vs ${vp.vw}×${vp.vh}`);
          }
        }

        await page.goto(`${baseUrl}/?game=campaign`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await waitForCampaignVerifyReady(page);

        const verifyMetrics = await measureVerifyFold(page, appKind, vp.vw, vp.vh);
        const verifyFailures = [
          ...homeFailures,
          ...evaluateVerifyAssertions(verifyMetrics, { isDesktop: vp.isDesktop }),
        ];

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
            verseRibbon: roundRect(verifyMetrics.verseRibbon),
            neighborBoxCount: verifyMetrics.neighborBoxCount,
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

        const runFullInteractiveSuite = vp.vw === 375 || vp.vw === 1280;

        // Interactive Verse Ribbon + Neighbor Peek + Words Toggle (375x667 Mobile & Web, 1280x800 Web)
        if (runFullInteractiveSuite) {
          const peekShot =
            appKind === 'mobile' && vp.vw === 375 && screenshotsDir
              ? path.join(screenshotsDir, 'v3_mobile_peek_375x667.png')
              : null;
          const neighborRes = await checkNeighborsAndRibbon(page, vp.vw, vp.vh, {
            peekScreenshotPath: peekShot,
          });
          vpResult.neighborsRibbon = neighborRes;
          vpResult.failures.push(...neighborRes.failures);
        }

        // Fix Mode checks (360x640 basic fold, plus real SE + E drag-resize proof on 375x667 & 1280x800)
        if (vp.vw === 360 || runFullInteractiveSuite) {
          const resizedShot =
            appKind === 'mobile' && vp.vw === 375 && screenshotsDir
              ? path.join(screenshotsDir, 'v3_mobile_resized_375x667.png')
              : null;
          const fixRes = await checkFixMode(page, vp.vw, vp.vh, {
            isDesktop: vp.isDesktop,
            testDragResize: runFullInteractiveSuite,
            resizedScreenshotPath: resizedShot,
          });
          vpResult.fixMode = {
            editBox: roundRect(fixRes.metrics.editBox),
            saveBtn: roundRect(fixRes.metrics.saveBtn),
            unreadableBtn: roundRect(fixRes.metrics.unreadableBtn),
            canvas: roundRect(fixRes.metrics.canvas),
            dock: roundRect(fixRes.metrics.dock),
            overflowX: fixRes.metrics.overflowX,
            scrollY: fixRes.metrics.scrollY,
            resizeMetrics: fixRes.resizeMetrics,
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

          const tabsRes = await checkVersesAndStewardsTabs(page, vp.vw, null);
          vpResult.versesTab = tabsRes.versesMetrics;
          vpResult.stewardsTab = tabsRes.stewardsMetrics;
          vpResult.failures.push(...tabsRes.failures);
        }

        // 2-Option Flag Menu + 'unreadable' Payload Proof (375x667 Mobile & Web, 1280x800 Web)
        if (runFullInteractiveSuite) {
          const flagShot =
            appKind === 'mobile' && vp.vw === 375 && screenshotsDir
              ? path.join(screenshotsDir, 'v3_mobile_flagmenu_375x667.png')
              : null;
          const flagRes = await checkFlagMenuAndUnreadable(page, vp.vw, vp.vh, {
            flagScreenshotPath: flagShot,
          });
          vpResult.flagMenu = flagRes;
          vpResult.failures.push(...flagRes.failures);
        }

        if (vpPageErrors.length > 0) {
          vpResult.failures.push(`Uncaught pageerrors (${vpPageErrors.length}): ${vpPageErrors.join(' | ')}`);
          report.pageErrors.push(...vpPageErrors);
        }
        if (vpConsoleErrors.length > 0) {
          vpResult.failures.push(`Console errors (${vpConsoleErrors.length}): ${vpConsoleErrors.join(' | ')}`);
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
      await installOpsEngagementMocks(page);
      const jonahPageErrors = [];
      const jonahConsoleErrors = [];
      page.on('pageerror', (err) => jonahPageErrors.push(err?.message || String(err)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') jonahConsoleErrors.push(msg.text());
      });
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
        if (jonahConsoleErrors.length > 0) {
          failures.push(`Jonah console errors: ${jonahConsoleErrors.join(' | ')}`);
        }
        if (failures.length > 0) report.passed = false;
        report.extraChecks.finishJonah375x667 = {
          pinnedTopChromeHeight: m.pinnedTopChromeHeight,
          canvas: roundRect(m.canvas),
          wordCard: roundRect(m.wordCard),
          verseRibbon: roundRect(m.verseRibbon),
          neighborBoxCount: m.neighborBoxCount,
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
          `neighbors=${v.neighborBoxCount}, ` +
          `wordCard=[${v.wordCard?.top}..${v.wordCard?.bottom} h=${v.wordCard?.height}], ` +
          `ribbon=[${v.verseRibbon?.top}..${v.verseRibbon?.bottom} h=${v.verseRibbon?.height}], ` +
          `dock=[${v.dock?.top}..${v.dock?.bottom} h=${v.dock?.height}], ` +
          `fbBtn=${v.feedbackBtn ? JSON.stringify(v.feedbackBtn) : 'hidden'}, ` +
          `overflowX=${v.overflowX}px, pageErrors=${vp.pageErrors.length}, consoleErrors=${vp.consoleErrors.length}`,
      );
      if (vp.neighborsRibbon) {
        const nr = vp.neighborsRibbon;
        console.log(
          `   NeighborsRibbon: initial=${nr.initialNeighborCount}, toggledOff=${nr.countWhenHidden}, ` +
            `restored=${nr.countWhenRestored}, peekIlluminated=${nr.peekIlluminated}`,
        );
      }
      if (vp.fixMode) {
        const rm = vp.fixMode.resizeMetrics;
        const resizeStr = rm
          ? ` | SE: ${rm.beforeBox.width}×${rm.beforeBox.height} (x=${rm.beforeBox.x}) -> ${rm.afterSE.width}×${rm.afterSE.height} (x=${rm.afterSE.x}) | E: -> w=${rm.afterE.width}`
          : '';
        console.log(
          `   FixMode: editBox=[${vp.fixMode.editBox?.top}..${vp.fixMode.editBox?.bottom}], ` +
            `saveBtn=[${vp.fixMode.saveBtn?.top}..${vp.fixMode.saveBtn?.bottom}], ` +
            `unreadableBtn=${vp.fixMode.unreadableBtn ? `[${vp.fixMode.unreadableBtn.top}..${vp.fixMode.unreadableBtn.bottom}]` : 'missing'}, ` +
            `overflowX=${vp.fixMode.overflowX}px${resizeStr}`,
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
      if (vp.flagMenu) {
        console.log(
          `   FlagMenu: box=${JSON.stringify(vp.flagMenu.menuBox)}, verdict=${vp.flagMenu.verdict}, ` +
            `queueAdvanced=${vp.flagMenu.beforeWordKey}->${vp.flagMenu.afterWordKey}`,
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
          `neighbors=${j.neighborBoxCount}, wordCard=[${j.wordCard?.top}..${j.wordCard?.bottom}], ` +
          `ribbon=[${j.verseRibbon?.top}..${j.verseRibbon?.bottom}], dock=[${j.dock?.top}..${j.dock?.bottom}], ` +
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

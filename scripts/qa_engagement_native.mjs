#!/usr/bin/env node
/**
 * Permanent Engagement, Optional Auth, Dynamic Imagery & Offline Packs QA Script
 *
 * Audits built `dist/` bundle in headless Chromium (Playwright) across
 * 360x640, 375x667, and 390x700 viewports:
 *   - Zero login wall on Home / Reading / Codex browsing / Search
 *   - TopNavBar height <= 56px, 0px horizontal overflow, pill + bell alignment
 *   - Dynamic Imagery Mode (?dynamicImagery=1) routing to pages.dev/images/...
 *   - >5 min Bible Reading Timer (?readingSeconds=305) -> Offline Banner -> Offline Packs download
 *   - First-time-only Optional Login Prompt (never re-prompts after guest continue)
 *   - Engagement Profile Drawer (5-tier Journey ladder + opt-in Leaderboard toggle)
 *   - Notifications Drawer (mapping_accepted + feedback_acted_on, Mark all read, Escape)
 *   - Zero pageerror & zero console.error
 *
 * Usage:
 *   node scripts/qa_engagement_native.mjs
 *   node scripts/qa_engagement_native.mjs --screenshots=/path/to/dir
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOBILE_ROOT = path.resolve(__dirname, '..');
const DEFAULT_DIST_DIR = path.join(MOBILE_ROOT, 'dist');
const DEFAULT_SCREENSHOTS_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f24b6755-fa7f-4b7d-9ffa-78eac41f209e/scratch';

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

// Valid minimal 1x1 JPEG padded with a JPEG COM (0xFFFE) comment block (~60 KB)
// so browser image decoding succeeds AND offline pack download shows realistic MB progress.
function createValidMockJpegBuffer() {
  const head = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
    0x00, 0x48, 0x00, 0x00,
  ]);
  const commentPayloadSize = 60000;
  const commentLen = commentPayloadSize + 2;
  const commentHeader = Buffer.from([0xff, 0xfe, (commentLen >> 8) & 0xff, commentLen & 0xff]);
  const commentBody = Buffer.alloc(commentPayloadSize, 0x41);
  const tail = Buffer.from([
    0xff, 0xdb, 0x00, 0x43, 0x00, 0x03, 0x02, 0x02, 0x03, 0x02, 0x02, 0x03, 0x03, 0x03, 0x03, 0x04,
    0x03, 0x03, 0x04, 0x05, 0x08, 0x05, 0x05, 0x04, 0x04, 0x05, 0x0a, 0x07, 0x07, 0x06, 0x08, 0x0c,
    0x0a, 0x0c, 0x0c, 0x0b, 0x0a, 0x0b, 0x0b, 0x0d, 0x0e, 0x12, 0x10, 0x0d, 0x0e, 0x11, 0x0e, 0x0b,
    0x0b, 0x10, 0x16, 0x10, 0x11, 0x13, 0x14, 0x15, 0x15, 0x15, 0x0c, 0x0f, 0x17, 0x18, 0x16, 0x14,
    0x18, 0x12, 0x14, 0x15, 0x14, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01,
    0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xda,
    0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xd2, 0xcf, 0x20, 0xff, 0xd9,
  ]);
  return Buffer.concat([head, commentHeader, commentBody, tail]);
}

const MOCK_JPEG_BYTES = createValidMockJpegBuffer();

function parseArgs(argv) {
  const opts = {
    distDir: DEFAULT_DIST_DIR,
    screenshotsDir: DEFAULT_SCREENSHOTS_DIR,
    jsonOut: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--dist=')) opts.distDir = path.resolve(arg.slice('--dist='.length));
    else if (arg.startsWith('--screenshots='))
      opts.screenshotsDir = path.resolve(arg.slice('--screenshots='.length));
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
  throw new Error('Unable to locate Playwright or playwright-core');
}

function findChromiumExecutable() {
  const candidates = [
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
        candidates.unshift(path.join('/opt/ms-playwright', entry, 'chrome-linux64', 'chrome'));
      }
      if (entry.startsWith('chromium_headless_shell-')) {
        candidates.push(
          path.join('/opt/ms-playwright', entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
        );
      }
    }
  }

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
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
      const relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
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

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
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

function createMockOpsState() {
  const now = Date.now();
  return {
    xp: 275,
    tierLevel: 3,
    tierName: 'Scribe',
    nextTierLevel: 4,
    nextTierName: 'Steward',
    nextTierMinXp: 500,
    xpToNextTier: 225,
    progressPct: 10,
    isCoCreator: false,
    showOnLeaderboard: false,
    displayName: 'Scribe Micah',
    rank: 5,
    counts: {
      validations: 4,
      proposedFixes: 2,
      acceptedFixes: 1,
      feedbackSubmitted: 1,
      feedbackActedOn: 1,
      offlinePacks: 0,
      explorationActions: 4,
    },
    milestones: [
      { key: 'explore_3d_bible', completed: true, count: 1 },
      { key: 'open_manuscript', completed: true, count: 1 },
      { key: 'open_codex_reader', completed: true, count: 1 },
      { key: 'tap_original_word', completed: true, count: 1 },
      { key: 'run_unified_search', completed: true, count: 1 },
      { key: 'read_5_minutes', completed: true, count: 1 },
      { key: 'validate_word', completed: true, count: 4 },
      { key: 'propose_mapping_fix', completed: true, count: 2 },
      { key: 'submit_feedback', completed: true, count: 1 },
      { key: 'download_offline_pack', completed: false, count: 0 },
      { key: 'mapping_accepted', completed: true, count: 1 },
      { key: 'feedback_acted_on', completed: true, count: 1 },
    ],
    notifications: [
      {
        id: 'notif-mapping-1',
        kind: 'mapping_accepted',
        title: 'Mapping fix accepted — John 1:1',
        body: 'Your alignment for λόγος (logos) in Codex Vaticanus reached community consensus.',
        deepLink: '?game=campaign',
        relatedId: 'john-1-1-logos',
        xpAwarded: 50,
        isRead: false,
        createdAt: new Date(now - 18 * 60 * 1000).toISOString(),
      },
      {
        id: 'notif-feedback-1',
        kind: 'feedback_acted_on',
        title: 'Feedback acted on — Co-Creator unlocked',
        body: 'Your annotated note on mobile manuscript zoom & offline study shipped into SOURCES Bible.',
        deepLink: null,
        relatedId: 'fb-204',
        xpAwarded: 100,
        isRead: false,
        createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      },
    ],
    leaderboardBase: [
      {
        rank: 1,
        id: 'u-co-1',
        displayName: 'Miriam K.',
        isAnonymous: false,
        showOnLeaderboard: true,
        tierLevel: 5,
        tierName: 'Co-Creator',
        xp: 1120,
        acceptedFixes: 9,
        feedbackActedOn: 3,
        validationsCount: 28,
      },
      {
        rank: 2,
        id: 'u-st-2',
        displayName: 'Elena Vance',
        isAnonymous: false,
        showOnLeaderboard: true,
        tierLevel: 4,
        tierName: 'Steward',
        xp: 640,
        acceptedFixes: 4,
        feedbackActedOn: 0,
        validationsCount: 15,
      },
      {
        rank: 3,
        id: 'u-anon-853',
        displayName: 'Anonymous Scribe #853',
        isAnonymous: true,
        showOnLeaderboard: false,
        tier: { level: 3, name: 'Scribe' },
        xp: 410,
        acceptedMappings: 2,
        feedbackActedOn: 0,
        validations: 11,
      },
      {
        rank: 4,
        id: 'u-sc-4',
        displayName: 'David R.',
        isAnonymous: false,
        showOnLeaderboard: true,
        tierLevel: 3,
        tierName: 'Scribe',
        xp: 340,
        acceptedFixes: 1,
        feedbackActedOn: 0,
        validationsCount: 9,
      },
      {
        rank: 6,
        id: 'u-anon-482',
        displayName: 'Anonymous Witness #482',
        isAnonymous: true,
        showOnLeaderboard: false,
        tier: { level: 2, name: 'Witness' },
        xp: 145,
        acceptedMappings: 0,
        feedbackActedOn: 0,
        validations: 6,
      },
    ],
    feedStats: {
      mappingsVerified: 142,
      mappingsProposed: 9,
      feedbackShipped: 18,
      totalLikes: 25,
    },
    feedItems: [
      {
        id: 'val:prop-1',
        kind: 'mapping_proposed',
        title: 'Isaiah 1:5 — עוֹד',
        summary: 'Refined bounding box alignment on Great Isaiah Scroll (1QIsaᵃ) awaiting 2nd-witness confirmation.',
        book: 'Isaiah',
        bookSlug: 'isaiah',
        chapter: 1,
        verse: 5,
        verseRef: 'Isaiah 1:5',
        manuscriptId: '1qisa',
        manuscriptName: '1QIsaᵃ',
        wordIndex: 1,
        campaignId: 'community-second-witness',
        needsSecondWitness: true,
        deepLink: '?book=isaiah&chapter=1&verse=5&ms=1qisa&wi=1&review=1',
        reviewDeepLink: '?book=isaiah&chapter=1&verse=5&ms=1qisa&wi=1&review=1',
        authorName: 'Miriam K.',
        authorIsPublic: true,
        authorTierLevel: 5,
        authorTierName: 'Co-Creator',
        likeCount: 4,
        likedByMe: false,
        createdAt: new Date(now - 24 * 60 * 1000).toISOString(),
      },
      {
        id: 'fb:204',
        kind: 'feedback_shipped',
        title: 'Pinch-to-zoom & 8-handle box precision',
        summary: 'Shipped smoother pinch-to-zoom and 8-handle folio box resizing from community feedback.',
        needsSecondWitness: false,
        deepLink: '?codex=codex-vaticanus',
        reviewDeepLink: null,
        authorName: null,
        authorIsPublic: false,
        authorTierLevel: null,
        authorTierName: null,
        likeCount: 7,
        likedByMe: false,
        createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'val:ship-1',
        kind: 'mapping_shipped',
        title: 'John 1:1 — λόγος (Word)',
        summary: 'Word alignment reached 2nd-witness consensus in Codex Sinaiticus.',
        book: 'John',
        bookSlug: 'john',
        chapter: 1,
        verse: 1,
        verseRef: 'John 1:1',
        manuscriptId: 'codex-sinaiticus',
        manuscriptName: 'Codex Sinaiticus',
        needsSecondWitness: false,
        deepLink: '?book=john&chapter=1&verse=1',
        reviewDeepLink: null,
        authorName: 'Elena Vance',
        authorIsPublic: true,
        authorTierLevel: 4,
        authorTierName: 'Steward',
        likeCount: 11,
        likedByMe: false,
        createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'rel:native-offline-packs',
        kind: 'app_release',
        title: 'Offline Manuscript Imagery Packs',
        summary: 'Save curated manuscript packs locally for offline reading on mobile.',
        needsSecondWitness: false,
        deepLink: '?drawer=offline',
        reviewDeepLink: null,
        authorName: 'SOURCES Team',
        authorIsPublic: true,
        authorTierLevel: null,
        authorTierName: null,
        likeCount: 3,
        likedByMe: false,
        createdAt: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
      },
    ],
  };
}

function buildEngagementResponse(state) {
  const unreadNotifications = state.notifications.filter((n) => !n.isRead).length;
  return {
    xp: state.xp,
    tierLevel: state.tierLevel,
    tierName: state.tierName,
    nextTierLevel: state.nextTierLevel,
    nextTierName: state.nextTierName,
    nextTierMinXp: state.nextTierMinXp,
    xpToNextTier: state.xpToNextTier,
    progressPct: state.progressPct,
    isCoCreator: state.isCoCreator,
    showOnLeaderboard: state.showOnLeaderboard,
    displayName: state.displayName,
    rank: state.rank,
    unreadNotifications,
    counts: { ...state.counts },
    milestones: state.milestones,
  };
}

async function setupRoutes(page, distDir, mockState, capturedRemoteImageUrls) {
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
  );
  await page.route('https://fonts.gstatic.com/**', (route) =>
    route.fulfill({ status: 204, body: '' }),
  );

  const corsHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'Content-Type,Authorization',
  };

  // Mock remote Ops Worker APIs
  await page.route('https://sources-bible-ops.sources-bible.workers.dev/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;

    if (req.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders });
    }

    const json = (payload, status = 200) =>
      route.fulfill({
        status,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });

    if (pathname === '/api/auth/providers') {
      return json({
        ok: true,
        providers: { google: true, github: true, magicLink: true },
        nativeCallbackScheme: 'sourcesbible://auth/callback',
        authOptional: true,
      });
    }

    if (pathname === '/api/auth/me') {
      return json({
        ok: true,
        authenticated: false,
        user: null,
        engagement: buildEngagementResponse(mockState),
      });
    }

    if (pathname === '/api/auth/profile' && req.method() === 'PATCH') {
      let body = {};
      try {
        body = req.postDataJSON() || {};
      } catch {
        body = {};
      }
      if (typeof body.showOnLeaderboard === 'boolean') {
        mockState.showOnLeaderboard = body.showOnLeaderboard;
      }
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        mockState.displayName = body.displayName.trim();
      }
      return json({
        ok: true,
        authenticated: false,
        user: null,
        engagement: buildEngagementResponse(mockState),
      });
    }

    if (pathname === '/api/engagement/event' && req.method() === 'POST') {
      let body = {};
      try {
        body = req.postDataJSON() || {};
      } catch {
        body = {};
      }
      if (body.eventKey === 'download_offline_pack') {
        mockState.counts.offlinePacks += 1;
        mockState.xp += 30;
        const m = mockState.milestones.find((item) => item.key === 'download_offline_pack');
        if (m) {
          m.completed = true;
          m.count = mockState.counts.offlinePacks;
        }
      }
      return json({
        ok: true,
        engagement: buildEngagementResponse(mockState),
      });
    }

    if (pathname === '/api/engagement/leaderboard') {
      const selfEntry = {
        rank: 5,
        id: 'self-user',
        displayName: mockState.showOnLeaderboard
          ? mockState.displayName || 'Scribe Micah'
          : 'Anonymous Scribe #482',
        isAnonymous: !mockState.showOnLeaderboard,
        showOnLeaderboard: mockState.showOnLeaderboard,
        tier: { level: mockState.tierLevel, name: mockState.tierName },
        xp: mockState.xp,
        acceptedMappings: mockState.counts.acceptedFixes,
        feedbackActedOn: mockState.counts.feedbackActedOn,
        validations: mockState.counts.validations,
        isSelf: true,
      };
      const entries = [...mockState.leaderboardBase, selfEntry].sort((a, b) => a.rank - b.rank);
      return json({
        ok: true,
        entries,
        self: selfEntry,
        totalParticipants: entries.length,
        totalOptedIn: entries.filter((e) => !e.isAnonymous).length,
      });
    }

    if (pathname === '/api/notifications') {
      const unreadCount = mockState.notifications.filter((n) => !n.isRead).length;
      return json({
        ok: true,
        unreadCount,
        notifications: mockState.notifications,
      });
    }

    if (pathname === '/api/notifications/read' && req.method() === 'POST') {
      let body = {};
      try {
        body = req.postDataJSON() || {};
      } catch {
        body = {};
      }
      mockState.notifications = mockState.notifications.map((n) =>
        n.id === body.id ? { ...n, isRead: true } : n,
      );
      return json({
        ok: true,
        unreadCount: mockState.notifications.filter((n) => !n.isRead).length,
      });
    }

    if (pathname === '/api/notifications/read-all' && req.method() === 'POST') {
      mockState.notifications = mockState.notifications.map((n) => ({ ...n, isRead: true }));
      return json({ ok: true, unreadCount: 0 });
    }

    if (pathname === '/api/improvements/feed') {
      const filter = url.searchParams.get('filter') || 'all';
      const limit = Number(url.searchParams.get('limit') || '40');
      let items = mockState.feedItems;
      if (filter === 'needs_review') {
        items = items.filter((it) => it.needsSecondWitness);
      } else if (filter === 'mappings') {
        items = items.filter((it) => it.kind === 'mapping_proposed' || it.kind === 'mapping_shipped');
      } else if (filter === 'product') {
        items = items.filter((it) => it.kind === 'feedback_shipped' || it.kind === 'app_release');
      }
      const nextReview =
        mockState.feedItems.find((it) => it.needsSecondWitness)?.reviewDeepLink ||
        '?campaign=community-second-witness';
      return json({
        ok: true,
        stats: mockState.feedStats,
        nextReviewDeepLink: nextReview,
        items: items.slice(0, Number.isFinite(limit) ? limit : 40),
      });
    }

    if (pathname === '/api/improvements/like' && req.method() === 'POST') {
      let body = {};
      try {
        body = req.postDataJSON() || {};
      } catch {
        body = {};
      }
      const itemId = String(body.itemId || '');
      const target = mockState.feedItems.find((it) => it.id === itemId);
      let liked = false;
      let likeCount = 0;
      if (target) {
        target.likedByMe = !target.likedByMe;
        target.likeCount = Math.max(0, target.likeCount + (target.likedByMe ? 1 : -1));
        liked = target.likedByMe;
        likeCount = target.likeCount;
        mockState.feedStats.totalLikes = Math.max(
          0,
          mockState.feedStats.totalLikes + (liked ? 1 : -1),
        );
      }
      const nextReview =
        (target && target.needsSecondWitness && target.reviewDeepLink) ||
        mockState.feedItems.find((it) => it.needsSecondWitness)?.reviewDeepLink ||
        '?campaign=community-second-witness';
      return json({
        ok: true,
        itemId,
        liked,
        likeCount,
        isItemNeedingReview: Boolean(target?.needsSecondWitness),
        suggestedReviewDeepLink: nextReview,
      });
    }

    if (pathname === '/api/validations/word') {
      const book = url.searchParams.get('book');
      const chapter = Number(url.searchParams.get('chapter') || '0');
      const verse = Number(url.searchParams.get('verse') || '0');
      if (book === 'isaiah' && chapter === 1 && verse === 5) {
        return json({
          ok: true,
          items: [
            {
              wordKey: '1qisa-a:isaiah:1:5:1',
              manuscriptId: '1qisa-a',
              wordIdx: 1,
              status: 'proposed',
              displayState: 'proposed',
              yesVotes: 0,
              noVotes: 0,
              flagged: false,
              proposedByName: 'Miriam K.',
              proposedByUid: 'u-co-1',
              needsSecondWitness: true,
              aiBoxPct: { x: 75.5, y: 22.25, w: 3.1, h: 2.25 },
              latestProposalBoxPct: { x: 75.2, y: 22.1, w: 3.4, h: 2.35 },
              displayBoxPct: { x: 75.2, y: 22.1, w: 3.4, h: 2.35 },
              effectiveBoxPct: { x: 75.2, y: 22.1, w: 3.4, h: 2.35 },
              validatedBoxPct: null,
            },
            {
              wordKey: '1qisa-a:isaiah:1:5:3',
              manuscriptId: '1qisa-a',
              wordIdx: 3,
              status: 'proposed',
              displayState: 'proposed',
              yesVotes: 0,
              noVotes: 0,
              flagged: false,
              proposedByName: 'Miriam K.',
              proposedByUid: 'u-co-1',
              needsSecondWitness: true,
              aiBoxPct: { x: 69.0, y: 22.25, w: 3.2, h: 2.25 },
              latestProposalBoxPct: { x: 68.8, y: 22.1, w: 3.5, h: 2.35 },
              displayBoxPct: { x: 68.8, y: 22.1, w: 3.5, h: 2.35 },
              effectiveBoxPct: { x: 68.8, y: 22.1, w: 3.5, h: 2.35 },
              validatedBoxPct: null,
            },
          ],
        });
      }
      return json({ ok: true, items: [] });
    }

    if (pathname === '/api/campaigns') {
      return json({
        ok: true,
        campaigns: [
          {
            slug: 'community-second-witness',
            title: 'Approve Proposed Mappings',
            seasonTag: 'Community 2nd Witness',
            subtitle: 'Review & approve word boxes proposed by fellow readers',
            description:
              'Review and confirm word-box alignments proposed by fellow readers — 2 witnesses promote each fix live.',
            featured: true,
            status: 'active',
            manuscripts: ['1qisa-a', 'leningrad-codex', 'codex-vaticanus', 'codex-sinaiticus'],
            targetVersesCount: 4,
            totalWords: 151,
            confirmedWords: 142,
            proposedWords: 9,
            proposedCount: 9,
            verifiedCount: 142,
            remainingProposed: 9,
            flaggedWords: 0,
            aiWords: 0,
            pctComplete: 94.0,
            contributorCount: 12,
            awaitingSecondWitnessCount: 9,
          },
        ],
        globalStats: {
          totalWords: 151,
          confirmedWords: 142,
          proposedWords: 9,
          flaggedWords: 0,
          aiWords: 0,
          pctComplete: 94,
          contributorCount: 12,
          totalVotes: 200,
        },
        leaderboard: [],
        activity: [],
      });
    }

    if (pathname.startsWith('/api/campaigns/')) {
      return json({
        ok: true,
        campaign: {
          slug: 'community-second-witness',
          title: 'Approve Proposed Mappings',
          seasonTag: 'Community 2nd Witness',
          subtitle: 'Review & approve word boxes proposed by fellow readers',
          description: 'Review and confirm word-box alignments proposed by fellow readers.',
          featured: true,
          status: 'active',
          manuscripts: ['1qisa-a'],
          targetVersesCount: 1,
          totalWords: 12,
          confirmedWords: 0,
          proposedWords: 9,
          proposedCount: 9,
          verifiedCount: 142,
          remainingProposed: 9,
          flaggedWords: 0,
          aiWords: 0,
          pctComplete: 0,
          contributorCount: 12,
          awaitingSecondWitnessCount: 9,
        },
        verses: [],
        queue: [],
        leaderboard: [],
        globalLeaderboard: [],
        recentActivity: [],
      });
    }

    if (pathname.startsWith('/api/daily')) {
      return json({ ok: false, error: 'Mocked daily endpoint fallback' }, 200);
    }

    return json({ ok: true });
  });

  // Intercept Dynamic Imagery requests to pages.dev
  await page.route('https://sources-bible-mobile.pages.dev/**', async (route) => {
    const req = route.request();
    const urlStr = req.url();
    const url = new URL(urlStr);

    if (req.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders });
    }

    if (url.pathname.startsWith('/images/')) {
      capturedRemoteImageUrls.push(urlStr);
      return route.fulfill({
        status: 200,
        headers: {
          ...corsHeaders,
          'content-type': 'image/jpeg',
          'cache-control': 'public, max-age=3600',
        },
        body: MOCK_JPEG_BYTES,
      });
    }

    // Serve pixel-map or json manifests from local dist/ with CORS headers
    const rel = url.pathname.replace(/^\/+/, '');
    const localPath = path.resolve(distDir, rel);
    if (localPath.startsWith(distDir) && fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
      const ext = path.extname(localPath).toLowerCase();
      return route.fulfill({
        status: 200,
        headers: {
          ...corsHeaders,
          'content-type': MIME_TYPES[ext] || 'application/octet-stream',
        },
        body: fs.readFileSync(localPath),
      });
    }

    return route.fulfill({
      status: 200,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
      body: '{}',
    });
  });
}

async function checkTopNavAndOverflow(page, vw, label) {
  const m = await page.evaluate(() => {
    const nav = document.querySelector('[data-testid="top-nav-bar"]');
    const pill = document.querySelector('[data-testid="mobile-profile-pill"]');
    const bell = document.querySelector('[data-testid="mobile-notifications-bell"]');
    const search = document.querySelector('[data-testid="unified-search-btn"]');
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        top: Number(r.top.toFixed(1)),
        left: Number(r.left.toFixed(1)),
        right: Number(r.right.toFixed(1)),
        bottom: Number(r.bottom.toFixed(1)),
        width: Number(r.width.toFixed(1)),
        height: Number(r.height.toFixed(1)),
      };
    };
    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      nav: rect(nav),
      pill: rect(pill),
      bell: rect(bell),
      search: rect(search),
    };
  });

  const failures = [];
  if (m.overflowX > 0) {
    failures.push(`[${label}] Horizontal overflow ${m.overflowX}px (scrollWidth=${m.scrollWidth} > innerWidth=${m.innerWidth})`);
  }
  if (!m.nav) {
    failures.push(`[${label}] TopNavBar missing`);
  } else if (m.nav.height > 56) {
    failures.push(`[${label}] TopNavBar height=${m.nav.height}px exceeds 56px budget`);
  }
  if (!m.pill) {
    failures.push(`[${label}] mobile-profile-pill missing`);
  } else if (m.pill.left < -0.5 || m.pill.right > vw + 0.5) {
    failures.push(`[${label}] mobile-profile-pill out of bounds [${m.pill.left}, ${m.pill.right}] vs [0, ${vw}]`);
  }
  if (!m.bell) {
    failures.push(`[${label}] mobile-notifications-bell missing`);
  } else if (m.bell.left < -0.5 || m.bell.right > vw + 0.5) {
    failures.push(`[${label}] mobile-notifications-bell out of bounds [${m.bell.left}, ${m.bell.right}] vs [0, ${vw}]`);
  }
  if (m.pill && m.bell && m.nav) {
    const pillCenterY = (m.pill.top + m.pill.bottom) / 2;
    const bellCenterY = (m.bell.top + m.bell.bottom) / 2;
    if (Math.abs(pillCenterY - bellCenterY) > 4) {
      failures.push(`[${label}] Profile pill and bell misaligned vertically (pillY=${pillCenterY}, bellY=${bellCenterY})`);
    }
    if (m.pill.right > m.bell.left + 1) {
      failures.push(`[${label}] Profile pill overlaps bell (pill.right=${m.pill.right} > bell.left=${m.bell.left})`);
    }
  }
  if (m.search && m.pill && m.search.right > m.pill.left + 1) {
    failures.push(`[${label}] Search button overlaps profile pill (search.right=${m.search.right} > pill.left=${m.pill.left})`);
  }

  return { metrics: m, failures };
}

async function waitVisible(page, selector, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const ok = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      return (
        r.width > 0.5 &&
        r.height > 0.5 &&
        cs.display !== 'none' &&
        cs.visibility !== 'hidden' &&
        Number(cs.opacity) !== 0
      );
    }, selector);
    if (ok) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`waitVisible: Timeout ${timeout}ms exceeded for ${selector}`);
}

async function waitUntil(page, fn, timeout = 10000, desc = 'condition') {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await page.evaluate(fn)) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`waitUntil: Timeout ${timeout}ms exceeded for ${desc}`);
}

async function clickVisible(page, selector, timeout = 10000) {
  await waitVisible(page, selector, timeout);
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`clickVisible: missing ${sel}`);
    if (typeof el.click === 'function') {
      el.click();
    } else {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }
  }, selector);
}

async function runViewportAudit({ browser, baseUrl, distDir, vp, screenshotsDir }) {
  const context = await browser.newContext({
    viewport: { width: vp.vw, height: vp.vh },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const mockState = createMockOpsState();
  const capturedRemoteImageUrls = [];
  const pageErrors = [];
  const consoleErrors = [];
  const failures = [];

  await setupRoutes(page, distDir, mockState, capturedRemoteImageUrls);

  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  const summary = {
    name: vp.name,
    vw: vp.vw,
    vh: vp.vh,
    topNavHeight: null,
    overflowX: null,
    remoteImagesCount: 0,
    offlineDownloadCompleted: false,
    optionalLoginFirstOnly: false,
    tiersVerified: 0,
    feedVerified: false,
    leaderboardOptInToggled: false,
    notificationsVerified: false,
    failures,
    pageErrors,
    consoleErrors,
  };

  const logStep = (msg) => console.log(`[QA ${vp.name}] ${msg}`);

  try {
    // 1. Home with ?dynamicImagery=1&readingSeconds=305 — zero login wall + TopNavBar + Offline Banner
    logStep('1. Home');
    await page.goto(`${baseUrl}/?dynamicImagery=1&readingSeconds=305`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await waitVisible(page, '[data-testid="top-nav-bar"]', 20000);
    await waitVisible(page, '[data-testid="mobile-profile-pill"]', 10000);
    await waitVisible(page, '[data-testid="mobile-notifications-bell"]', 10000);
    await waitVisible(page, '[data-testid="mobile-notifications-badge"]', 10000);
    await waitVisible(page, '[data-testid="offline-download-banner"]', 10000);
    await page.waitForTimeout(450);

    const loginWallOnHome = await page.locator('[data-testid="optional-login-prompt"]').count();
    if (loginWallOnHome > 0) {
      failures.push('Login prompt appeared unprompted on Home load');
    }

    const navCheck = await checkTopNavAndOverflow(page, vp.vw, 'Home');
    summary.topNavHeight = navCheck.metrics.nav?.height ?? null;
    summary.overflowX = navCheck.metrics.overflowX;
    failures.push(...navCheck.failures);

    const badgeText = await page
      .locator('[data-testid="mobile-notifications-badge"]')
      .textContent({ timeout: 5000 })
      .catch(() => null);
    if (badgeText?.trim() !== '2') {
      failures.push(`Expected unread notifications badge "2", got "${badgeText}"`);
    }

    // Assert Home Screen Hero CTA is Community 2nd-Witness Approval (zero Advent/Nativity)
    await waitVisible(page, '[data-testid="home-card-daily-run"]', 10000);
    const homeHeroCheck = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="home-card-daily-run"]');
      const eyebrow = card?.querySelector('.campaign-home-eyebrow')?.textContent?.trim() || '';
      const title = card?.querySelector('.daily-run-home-title')?.textContent?.trim() || '';
      const statsEl = card?.querySelector('[data-testid="home-card-campaign-stats"]');
      const stats = statsEl?.textContent?.trim() || '';
      const statsClipped = Boolean(statsEl && statsEl.scrollWidth > statsEl.clientWidth + 1);
      const cta = card?.querySelector('[data-testid="home-card-tried-badge"]')?.textContent?.trim() || '';
      const fullText = document.body?.innerText || '';
      const r = card?.getBoundingClientRect();
      return {
        eyebrow,
        title,
        stats,
        statsClipped,
        cta,
        hasHolidayCopy: /\badvent\b|\bnativity\b/i.test(fullText),
        rect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null,
      };
    });
    if (homeHeroCheck.hasHolidayCopy) {
      failures.push('Home screen still contains holiday Advent/Nativity copy');
    }
    if (homeHeroCheck.eyebrow.toUpperCase() !== '2ND WITNESS REVIEW') {
      failures.push(`Expected Home Hero eyebrow "2ND WITNESS REVIEW", got "${homeHeroCheck.eyebrow}"`);
    }
    if (!homeHeroCheck.title.includes('Approve Proposed Mappings')) {
      failures.push(`Expected Home Hero title "Approve Proposed Mappings", got "${homeHeroCheck.title}"`);
    }
    if (!homeHeroCheck.stats.includes('9 proposals awaiting review')) {
      failures.push(`Expected Home Hero subtitle "9 proposals awaiting review", got "${homeHeroCheck.stats}"`);
    }
    if (homeHeroCheck.statsClipped) {
      failures.push(`Home Hero subtitle "${homeHeroCheck.stats}" truncated/clipped`);
    }
    if (!homeHeroCheck.cta.includes('Review Proposals')) {
      failures.push(`Expected Home Hero CTA "Review Proposals →", got "${homeHeroCheck.cta}"`);
    }
    if (
      !homeHeroCheck.rect ||
      homeHeroCheck.rect.left < -0.5 ||
      homeHeroCheck.rect.right > vp.vw + 0.5 ||
      homeHeroCheck.rect.bottom > vp.vh + 0.5
    ) {
      failures.push(`Home Hero card out of viewport bounds: ${JSON.stringify(homeHeroCheck.rect)} vs ${vp.vw}×${vp.vh}`);
    }

    if (screenshotsDir && vp.vw === 360) {
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-home-360.png') });
    }

    // 2. Click "Offline Packs" on >5m banner -> opens Profile Drawer directly to Offline tab -> Download Essential Highlights
    logStep('2. Offline Packs');
    await clickVisible(page, '[data-testid="offline-banner-open-btn"]', 8000);
    await waitVisible(page, '[data-testid="engagement-profile-drawer"]', 8000);

    const offlineTabSelected = await page
      .locator('[data-testid="profile-tab-offline"]')
      .getAttribute('aria-selected');
    if (offlineTabSelected !== 'true') {
      failures.push(`Expected profile-tab-offline aria-selected="true", got "${offlineTabSelected}"`);
    }

    for (const packId of ['highlights', 'vaticanus', 'sinaiticus', 'leningrad']) {
      const visible = await page.locator(`[data-testid="offline-pack-${packId}"]`).isVisible().catch(() => false);
      if (!visible) {
        failures.push(`Offline pack card missing: offline-pack-${packId}`);
      }
    }

    await clickVisible(page, '[data-testid="offline-download-highlights"]', 8000);
    await waitVisible(page, '[data-testid="offline-delete-highlights"]', 20000);
    const highlightsText = await page.locator('[data-testid="offline-pack-highlights"]').textContent();
    if (!highlightsText || !highlightsText.includes('100%') || !highlightsText.includes('MB')) {
      failures.push(`Expected Essential Highlights pack to show 100% and MB progress, got: "${highlightsText}"`);
    } else {
      summary.offlineDownloadCompleted = true;
    }

    if (screenshotsDir && vp.vw === 375) {
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-offline-375.png') });
    }

    // Escape closes Profile Drawer cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    if ((await page.locator('[data-testid="engagement-profile-drawer"]').count()) > 0) {
      failures.push('Escape did not close engagement-profile-drawer from Offline tab');
    }

    // 3. Codex browsing + Dynamic Imagery verification (zero login wall + remote pages.dev/images/... URLs)
    logStep('3. Codex + Dynamic Imagery');
    await clickVisible(page, '[data-testid="nav-tab-sources"]', 8000);
    await waitVisible(page, '[data-testid="intermediary-sources-sheet"]', 8000);
    await clickVisible(page, '[data-testid="intermediary-source-row-codex-vaticanus"]', 8000);
    await clickVisible(page, '[data-testid="source-open-codex-btn"]', 8000);
    await waitVisible(page, '[data-testid="codex-reader-view"]', 10000);
    await page.waitForTimeout(500);

    if ((await page.locator('[data-testid="optional-login-prompt"]').count()) > 0) {
      failures.push('Login prompt appeared while browsing Codex Reader');
    }

    summary.remoteImagesCount = capturedRemoteImageUrls.length;
    const hasPagesDevImage = capturedRemoteImageUrls.some((u) =>
      u.startsWith('https://sources-bible-mobile.pages.dev/images/'),
    );
    if (!hasPagesDevImage) {
      failures.push('No remote manuscript image requests routed to https://sources-bible-mobile.pages.dev/images/...');
    }

    await clickVisible(page, '[data-testid="codex-back-btn"]', 8000);
    await page.waitForTimeout(250);
    // Close IntermediarySourceView and IntermediarySourcesSheet back to Home
    if (await page.locator('[data-testid="isv-back-btn"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="isv-back-btn"]', 5000);
      await page.waitForTimeout(250);
    }
    if (await page.locator('[data-testid="intermediary-sources-close"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="intermediary-sources-close"]', 5000);
      await page.waitForTimeout(250);
    }

    // 4. Unified Search + Reading flow (zero login wall)
    logStep('4. Search + Reading');
    await clickVisible(page, '[data-testid="unified-search-btn"]', 8000);
    await waitVisible(page, '[data-testid="unified-search-sheet"]', 8000);
    await page.locator('[data-testid="unified-search-input"]').fill('John');
    await page.waitForTimeout(200);
    await clickVisible(page, '[data-testid="ws-book-match-john"]', 8000);
    await waitVisible(page, '[data-testid="floating-scroll-reader"]', 8000);

    if ((await page.locator('[data-testid="optional-login-prompt"]').count()) > 0) {
      failures.push('Login prompt appeared during search / book navigation');
    }

    if (await page.locator('[data-testid="sf-read-inline-cta"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="sf-read-inline-cta"]', 5000);
      await page.waitForTimeout(300);
    } else if (await page.locator('[data-testid="scroll-read-cta"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="scroll-read-cta"]', 5000);
      await page.waitForTimeout(300);
    }
    if ((await page.locator('[data-testid="optional-login-prompt"]').count()) > 0) {
      failures.push('Login prompt appeared when entering Bible reading view');
    }

    if (await page.locator('[data-testid="scroll-back-btn"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="scroll-back-btn"]', 5000);
      await page.waitForTimeout(300);
    }
    if (await page.locator('[data-testid="home-logo-btn"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="home-logo-btn"]', 5000);
      await page.waitForTimeout(250);
    }

    // 5. First-Time-Only Optional Login Prompt (via Feedback button)
    logStep('5. First-time Optional Login');
    await clickVisible(page, '[data-testid="feedback-open-btn"]', 8000);

    await waitVisible(page, '[data-testid="optional-login-prompt"]', 8000);
    await waitVisible(page, '[data-testid="auth-continue-guest-btn"]', 5000);

    const googleDisabled = await page.locator('[data-testid="auth-oauth-google-btn"]').isDisabled();
    const githubDisabled = await page.locator('[data-testid="auth-oauth-github-btn"]').isDisabled();
    if (googleDisabled || githubDisabled) {
      failures.push(`Expected mocked Google/GitHub OAuth buttons enabled (googleDisabled=${googleDisabled}, githubDisabled=${githubDisabled})`);
    }

    if (screenshotsDir && vp.vw === 375) {
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-optional-login-375.png') });
    }

    await clickVisible(page, '[data-testid="auth-continue-guest-btn"]', 5000);
    await waitVisible(page, '[data-testid="feedback-text-input"]', 20000);
    await page.waitForTimeout(200);

    // Close Feedback Studio via Escape (with close-button fallback if needed)
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    if ((await page.locator('[data-testid="feedback-text-input"]').count()) > 0) {
      await clickVisible(page, 'button[aria-label="Close feedback studio"]', 5000);
      await page.waitForTimeout(250);
    }

    // Second click must open Feedback Studio directly without re-prompting login!
    await clickVisible(page, '[data-testid="feedback-open-btn"]', 10000);
    await waitVisible(page, '[data-testid="feedback-text-input"]', 20000);
    if ((await page.locator('[data-testid="optional-login-prompt"]').count()) > 0) {
      failures.push('Optional login prompt re-appeared on 2nd Feedback click');
    } else {
      summary.optionalLoginFirstOnly = true;
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    if ((await page.locator('[data-testid="feedback-text-input"]').count()) > 0) {
      await clickVisible(page, 'button[aria-label="Close feedback studio"]', 5000);
      await page.waitForTimeout(250);
    }

    // 6. Profile Drawer -> 4-tab layout + Journey (5-tier ladder) + Feed (Like + 2nd-Witness Jump) + Leaderboard + Escape
    logStep('6. Profile Drawer (4 Tabs + Journey + Feed + Leaderboard)');
    await clickVisible(page, '[data-testid="mobile-profile-pill"]', 8000);
    await waitVisible(page, '[data-testid="engagement-profile-drawer"]', 8000);

    const tabsGeometry = await page.evaluate(() => {
      const ids = ['journey', 'feed', 'leaderboard', 'offline'];
      const rects = ids.map((id) => {
        const el = document.querySelector(`[data-testid="profile-tab-${id}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          id,
          top: Number(r.top.toFixed(1)),
          bottom: Number(r.bottom.toFixed(1)),
          left: Number(r.left.toFixed(1)),
          right: Number(r.right.toFixed(1)),
          width: Number(r.width.toFixed(1)),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        };
      });
      return {
        rects,
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      };
    });
    if (tabsGeometry.overflowX > 0) {
      failures.push(`Profile Drawer 4-tab horizontal overflow: ${tabsGeometry.overflowX}px`);
    }
    const missingTabs = tabsGeometry.rects.filter((r) => !r);
    if (missingTabs.length > 0) {
      failures.push(`Missing profile drawer tabs (${missingTabs.length})`);
    } else {
      const tops = tabsGeometry.rects.map((r) => r.top);
      const maxTopDelta = Math.max(...tops) - Math.min(...tops);
      if (maxTopDelta > 3) {
        failures.push(`Profile tabs wrapped onto multiple rows (top delta=${maxTopDelta}px)`);
      }
      for (const r of tabsGeometry.rects) {
        if (r.scrollWidth > r.clientWidth + 2) {
          failures.push(`Profile tab "${r.id}" label clipped (scrollWidth=${r.scrollWidth} > clientWidth=${r.clientWidth})`);
        }
      }
    }

    const journeySelected = await page
      .locator('[data-testid="profile-tab-journey"]')
      .getAttribute('aria-selected');
    if (journeySelected !== 'true') {
      failures.push(`Expected profile-tab-journey selected initially, got "${journeySelected}"`);
    }

    const ladderText = await page.locator('.eh-ladder').textContent();
    const expectedTiers = ['Explorer', 'Witness', 'Scribe', 'Steward', 'Co-Creator'];
    const foundTiers = expectedTiers.filter((t) => ladderText && ladderText.includes(t));
    summary.tiersVerified = foundTiers.length;
    if (foundTiers.length !== 5) {
      failures.push(`Missing engagement tiers in ladder. Found: ${foundTiers.join(', ')}`);
    }

    const journeyOverflow = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    if (journeyOverflow > 0) {
      failures.push(`Profile Journey tab horizontal overflow: ${journeyOverflow}px`);
    }

    if (screenshotsDir && vp.vw === 375) {
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-journey-375.png') });
    }

    // 6b. Switch to Feed tab -> verify volume stats, filters, attribution, Like + 2nd-witness nudge + Review jump
    logStep('6b. Improvements Feed');
    await clickVisible(page, '[data-testid="profile-tab-feed"]', 8000);
    await waitVisible(page, '[data-testid="improvements-feed-panel"]', 8000);
    await waitVisible(page, '[data-testid="feed-item-card"]', 8000);

    const verifiedStat = await page.locator('[data-testid="feed-stat-verified"]').textContent();
    const proposedStat = await page.locator('[data-testid="feed-stat-proposed"]').textContent();
    const shippedStat = await page.locator('[data-testid="feed-stat-shipped"]').textContent();
    if (!verifiedStat?.includes('142') || !proposedStat?.includes('9') || !shippedStat?.includes('18')) {
      failures.push(`Unexpected feed volume stats: verified="${verifiedStat}", proposed="${proposedStat}", shipped="${shippedStat}"`);
    }

    const feedOverflow = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    if (feedOverflow > 0) {
      failures.push(`Feed tab horizontal overflow: ${feedOverflow}px`);
    }

    // Public vs Private attribution verification
    const firstCardAuthor = await page
      .locator('[data-testid="feed-item-card"][data-item-id="val:prop-1"] [data-testid="feed-item-author"]')
      .textContent();
    const privateCardAuthor = await page
      .locator('[data-testid="feed-item-card"][data-item-id="fb:204"] [data-testid="feed-item-author"]')
      .textContent();
    if (!firstCardAuthor?.includes('Miriam K.')) {
      failures.push(`Expected public author "Miriam K.", got "${firstCardAuthor}"`);
    }
    if (!privateCardAuthor?.includes('Community Contributor')) {
      failures.push(`Expected private author fallback "Community Contributor", got "${privateCardAuthor}"`);
    }

    // Filter pills verification
    await clickVisible(page, '[data-testid="feed-filter-needs_review"]', 5000);
    await waitUntil(
      page,
      () => document.querySelectorAll('[data-testid="feed-item-card"]').length === 1,
      5000,
      'needs_review filter 1 card',
    );
    await clickVisible(page, '[data-testid="feed-filter-product"]', 5000);
    await waitUntil(
      page,
      () => document.querySelectorAll('[data-testid="feed-item-card"]').length === 2,
      5000,
      'product filter 2 cards',
    );
    await clickVisible(page, '[data-testid="feed-filter-all"]', 5000);
    await waitUntil(
      page,
      () => document.querySelectorAll('[data-testid="feed-item-card"]').length === 4,
      5000,
      'all filter 4 cards',
    );

    // Like toggle + post-like 2nd-witness nudge verification
    const firstLikeBtn = page.locator('[data-testid="feed-item-card"][data-item-id="val:prop-1"] [data-testid="feed-like-btn"]');
    const beforeLikeText = await firstLikeBtn.textContent();
    if (!beforeLikeText?.includes('4')) {
      failures.push(`Expected initial like count 4 on val:prop-1, got "${beforeLikeText}"`);
    }
    await clickVisible(page, '[data-testid="feed-item-card"][data-item-id="val:prop-1"] [data-testid="feed-like-btn"]', 5000);
    await waitVisible(page, '[data-testid="feed-like-review-nudge"]', 5000);
    await waitUntil(
      page,
      () => {
        const btn = document.querySelector('[data-testid="feed-item-card"][data-item-id="val:prop-1"] [data-testid="feed-like-btn"]');
        return btn?.getAttribute('aria-pressed') === 'true' && (btn.textContent || '').includes('5');
      },
      5000,
      'like count incremented to 5 and aria-pressed=true',
    );

    if (screenshotsDir && (vp.vw === 360 || vp.vw === 375)) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(screenshotsDir, `mobile-qa-feed-${vp.vw}.png`) });
    }

    // Click 2nd Witness Review -> closes drawer & navigates straight to ReverseProvenanceSheet on Isaiah 1:5 (NOT CampaignHub!)
    await clickVisible(page, '[data-testid="feed-review-btn"]', 5000);
    await waitVisible(page, '[data-testid="reverse-provenance-sheet"]', 12000);
    if ((await page.locator('[data-testid="engagement-profile-drawer"]').count()) > 0) {
      failures.push('Expected engagement-profile-drawer to close after clicking 2nd Witness Review');
    }
    if ((await page.locator('[data-testid="campaign-hub"]').count()) > 0) {
      failures.push('Expected 2nd Witness Review on Isaiah 1:5 to open ReverseProvenanceSheet, NOT CampaignHub');
    }

    await waitVisible(page, '[data-testid="rps-verse-title"]', 8000);
    const jumpedTitle = await page.locator('[data-testid="rps-verse-title"]').textContent();
    if (!jumpedTitle?.includes('Isaiah 1:5')) {
      failures.push(`Expected ReverseProvenanceSheet on "Isaiah 1:5", got "${jumpedTitle}"`);
    }

    await waitVisible(page, '[data-testid="rps-pixel-viewport"][data-manuscript-id="1qisa-a"]', 10000);
    await waitVisible(page, '[data-testid="rps-validation-bar"][data-selected-word-idx="1"]', 10000);
    await waitUntil(
      page,
      () => {
        const bar = document.querySelector('[data-testid="rps-validation-bar"]');
        const matched = document.querySelector(
          '[data-testid="rps-pixel-viewport"] [data-canonical-word-idx="1"][data-matched="true"]',
        );
        const confirmBtn = document.querySelector('[data-testid="rps-thumbs-up-btn"]');
        const adjustBtn = document.querySelector('[data-testid="rps-suggest-fix-btn"]');
        return Boolean(
          bar?.getAttribute('data-validation-state') === 'proposed' &&
            matched &&
            confirmBtn &&
            adjustBtn,
        );
      },
      10000,
      'Isaiah 1:5 1qisa-a word 1 proposed state and Confirm/Adjust controls active',
    );

    if (screenshotsDir && vp.vw === 375) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-feed-jump-375.png') });
    }
    summary.feedVerified = true;

    // Close ReverseProvenanceSheet & return Home before opening Profile Drawer -> Leaderboard
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    if ((await page.locator('[data-testid="reverse-provenance-sheet"]').count()) > 0) {
      await clickVisible(page, 'button[aria-label="Close provenance view"]', 5000);
      await page.waitForTimeout(250);
    }
    if (await page.locator('[data-testid="scroll-back-btn"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="scroll-back-btn"]', 5000);
      await page.waitForTimeout(250);
    }
    if (await page.locator('[data-testid="home-logo-btn"]').isVisible().catch(() => false)) {
      await clickVisible(page, '[data-testid="home-logo-btn"]', 5000);
      await page.waitForTimeout(250);
    }
    await clickVisible(page, '[data-testid="mobile-profile-pill"]', 8000);
    await waitVisible(page, '[data-testid="engagement-profile-drawer"]', 8000);

    // Switch to Leaderboard tab
    await clickVisible(page, '[data-testid="profile-tab-leaderboard"]', 8000);
    await waitVisible(page, '[data-testid="leaderboard-optin-toggle"]', 8000);
    await waitVisible(page, '[data-testid="leaderboard-entry-row"]', 8000);

    const beforeChecked = await page
      .locator('[data-testid="leaderboard-optin-toggle"]')
      .getAttribute('aria-checked');
    if (beforeChecked !== 'false') {
      failures.push(`Expected leaderboard-optin-toggle default OFF ("false"), got "${beforeChecked}"`);
    }

    const lbInitialCheck = await page.evaluate(() => {
      const drawer = document.querySelector('[data-testid="engagement-profile-drawer"]');
      const standing = document.querySelector('[data-testid="leaderboard-your-standing"]');
      const section = document.querySelector('[data-testid="community-leaderboard-section"]');
      const rows = Array.from(document.querySelectorAll('[data-testid="leaderboard-entry-row"]'));
      const drawerText = drawer?.textContent || '';
      const standingText = standing?.textContent || '';
      const sectionText = section?.textContent || '';
      const rowDetails = rows.map((row) => ({
        id: row.getAttribute('data-entry-id') || '',
        isAnonymous: row.getAttribute('data-is-anonymous') === 'true',
        isSelf: row.getAttribute('data-is-self') === 'true',
        text: row.textContent || '',
        hasAnonTag: Boolean(row.querySelector('.eh-lb-tag--anon')),
        hasSelfTag: Boolean(row.querySelector('.eh-lb-tag--self')),
      }));
      return {
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        hasUndefined: /\bundefined\b/i.test(drawerText),
        hasNaN: /\bNaN\b/.test(drawerText),
        hasAnonSubtitle: drawerText.includes('anonymous placeholder'),
        standingText,
        sectionText,
        rowDetails,
      };
    });

    if (lbInitialCheck.overflowX > 0) {
      failures.push(`Leaderboard initial horizontal overflow: ${lbInitialCheck.overflowX}px`);
    }
    if (lbInitialCheck.hasUndefined || lbInitialCheck.hasNaN) {
      failures.push('Leaderboard initial DOM contains "undefined" or "NaN"');
    }
    if (!lbInitialCheck.hasAnonSubtitle) {
      failures.push('Leaderboard visibility toggle missing anonymous placeholder subtitle');
    }
    if (!lbInitialCheck.standingText.includes('(Anonymous on board)') || lbInitialCheck.standingText.includes('(Hidden)')) {
      failures.push(`Expected Your Standing to show "(Anonymous on board)", got "${lbInitialCheck.standingText}"`);
    }
    if (!lbInitialCheck.sectionText.includes('Community Leaderboard (6)')) {
      failures.push(`Expected header "Community Leaderboard (6)", got "${lbInitialCheck.sectionText}"`);
    }
    if (!lbInitialCheck.sectionText.includes('Mobile & Desktop combined · Non-opted-in members shown anonymously')) {
      failures.push('Missing unified leaderboard subtitle "Mobile & Desktop combined · Non-opted-in members shown anonymously"');
    }
    if (lbInitialCheck.rowDetails.length !== 6) {
      failures.push(`Expected 6 unified leaderboard rows, got ${lbInitialCheck.rowDetails.length}`);
    }
    const namedRow = lbInitialCheck.rowDetails.find((r) => r.text.includes('Miriam K.'));
    const anonNestedRow = lbInitialCheck.rowDetails.find((r) => r.text.includes('Anonymous Scribe #853'));
    const anonWitnessRow = lbInitialCheck.rowDetails.find((r) => r.text.includes('Anonymous Witness #482'));
    const selfInitialRow = lbInitialCheck.rowDetails.find((r) => r.isSelf);
    if (!namedRow || namedRow.hasAnonTag) {
      failures.push('Expected opted-in user "Miriam K." without Anonymous tag');
    }
    if (!anonNestedRow || !anonNestedRow.hasAnonTag || !anonNestedRow.text.includes('Tier 3 Scribe · 2 fixes · 11 reviews')) {
      failures.push(`Nested anonymous entry "Anonymous Scribe #853" failed normalization/badge: ${JSON.stringify(anonNestedRow)}`);
    }
    if (!anonWitnessRow || !anonWitnessRow.hasAnonTag || !anonWitnessRow.text.includes('Tier 2 Witness · 0 fixes · 6 reviews')) {
      failures.push(`Nested anonymous entry "Anonymous Witness #482" failed normalization/badge: ${JSON.stringify(anonWitnessRow)}`);
    }
    if (!selfInitialRow || !selfInitialRow.hasSelfTag || !selfInitialRow.hasAnonTag) {
      failures.push(`Expected opted-out self row to show both Anonymous and You tags: ${JSON.stringify(selfInitialRow)}`);
    }

    await clickVisible(page, '[data-testid="leaderboard-optin-toggle"]', 8000);
    await waitUntil(
      page,
      () => {
        const toggle = document.querySelector('[data-testid="leaderboard-optin-toggle"]');
        const selfRow = document.querySelector('[data-testid="leaderboard-entry-row"][data-is-self="true"]');
        return (
          toggle?.getAttribute('aria-checked') === 'true' &&
          selfRow?.getAttribute('data-is-anonymous') === 'false' &&
          Boolean(selfRow?.textContent?.includes('Scribe Micah'))
        );
      },
      8000,
      'leaderboard opt-in toggle true and self row updated to named entry',
    );
    summary.leaderboardOptInToggled = true;

    const lbAfterToggleCheck = await page.evaluate(() => {
      const drawer = document.querySelector('[data-testid="engagement-profile-drawer"]');
      const standing = document.querySelector('[data-testid="leaderboard-your-standing"]');
      const selfRow = document.querySelector('[data-testid="leaderboard-entry-row"][data-is-self="true"]');
      return {
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        hasUndefined: /\bundefined\b/i.test(drawer?.textContent || ''),
        standingHasAnon: (standing?.textContent || '').includes('(Anonymous on board)'),
        selfHasAnonTag: Boolean(selfRow?.querySelector('.eh-lb-tag--anon')),
        selfHasYouTag: Boolean(selfRow?.querySelector('.eh-lb-tag--self')),
      };
    });
    if (lbAfterToggleCheck.overflowX > 0) {
      failures.push(`Profile Leaderboard tab horizontal overflow after toggle: ${lbAfterToggleCheck.overflowX}px`);
    }
    if (lbAfterToggleCheck.hasUndefined) {
      failures.push('Leaderboard DOM contains "undefined" after toggle');
    }
    if (lbAfterToggleCheck.standingHasAnon) {
      failures.push('Your Standing still shows "(Anonymous on board)" after opting in');
    }
    if (lbAfterToggleCheck.selfHasAnonTag || !lbAfterToggleCheck.selfHasYouTag) {
      failures.push(`Expected opted-in self row to keep You tag and drop Anonymous tag: ${JSON.stringify(lbAfterToggleCheck)}`);
    }

    if (screenshotsDir && vp.vw === 375) {
      await page.evaluate(() => {
        const section = document.querySelector('[data-testid="community-leaderboard-section"]');
        section?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-leaderboard-375.png') });
    }

    // Escape closes Profile Drawer cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    if ((await page.locator('[data-testid="engagement-profile-drawer"]').count()) > 0) {
      failures.push('Escape did not close engagement-profile-drawer from Leaderboard tab');
    }

    // 7. Notifications Drawer + mapping_accepted + feedback_acted_on + Mark all read + Escape
    logStep('7. Notifications Drawer');
    await clickVisible(page, '[data-testid="mobile-notifications-bell"]', 8000);
    await waitVisible(page, '[data-testid="notifications-drawer"]', 8000);
    await waitVisible(page, '[data-testid="notification-item-mapping_accepted"]', 5000);
    await waitVisible(page, '[data-testid="notification-item-feedback_acted_on"]', 5000);

    const mappingText = await page.locator('[data-testid="notification-item-mapping_accepted"]').textContent();
    const feedbackText = await page.locator('[data-testid="notification-item-feedback_acted_on"]').textContent();
    if (!mappingText?.includes('+50 XP')) {
      failures.push(`Expected mapping_accepted notification to include "+50 XP", got "${mappingText}"`);
    }
    if (!feedbackText?.includes('+100 XP') || !feedbackText?.includes('Co-Creator')) {
      failures.push(`Expected feedback_acted_on notification to include "+100 XP" & "Co-Creator", got "${feedbackText}"`);
    }

    if (screenshotsDir && vp.vw === 375) {
      await page.screenshot({ path: path.join(screenshotsDir, 'mobile-qa-notifications-375.png') });
    }

    await clickVisible(page, '[data-testid="notifications-mark-all-read"]', 8000);
    await waitUntil(
      page,
      () => document.querySelectorAll('[data-testid="mobile-notifications-badge"]').length === 0,
      8000,
      'notifications badge cleared',
    );
    summary.notificationsVerified = true;

    // Escape closes Notifications Drawer cleanly
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    if ((await page.locator('[data-testid="notifications-drawer"]').count()) > 0) {
      failures.push('Escape did not close notifications-drawer');
    }

    // 8. ?feed=1 deep link opens EngagementProfileDrawer directly on Feed tab
    logStep('8. ?feed=1 Deep Link');
    await page.goto(`${baseUrl}/?feed=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await waitVisible(page, '[data-testid="engagement-profile-drawer"]', 10000);
    await waitVisible(page, '[data-testid="improvements-feed-panel"]', 10000);
    const feedDeepLinkSelected = await page
      .locator('[data-testid="profile-tab-feed"]')
      .getAttribute('aria-selected');
    if (feedDeepLinkSelected !== 'true') {
      failures.push(`Expected ?feed=1 to open drawer on Feed tab, got aria-selected="${feedDeepLinkSelected}"`);
    }

    // 9. Direct URL deep-link ?campaign=advent-nativity&book=isaiah&chapter=1&verse=5&ms=1qisa&wi=3&review=1
    // must prioritize exact verse in ReverseProvenanceSheet (NOT CampaignHub) with 1qisa-a + wordIdx=3!
    logStep('9. Direct Verse+MS+Word Deep Link');
    await page.goto(
      `${baseUrl}/?campaign=advent-nativity&book=isaiah&chapter=1&verse=5&ms=1qisa&wi=3&review=1`,
      { waitUntil: 'domcontentloaded', timeout: 30000 },
    );
    await waitVisible(page, '[data-testid="reverse-provenance-sheet"]', 12000);
    if ((await page.locator('[data-testid="campaign-hub"]').count()) > 0) {
      failures.push('Direct URL with book+chapter+verse+ms+wi opened CampaignHub instead of ReverseProvenanceSheet');
    }
    await waitVisible(page, '[data-testid="rps-pixel-viewport"][data-manuscript-id="1qisa-a"]', 10000);
    await waitVisible(page, '[data-testid="rps-validation-bar"][data-selected-word-idx="3"]', 10000);
    logStep('DONE');
  } finally {
    await context.close();
  }

  if (pageErrors.length > 0) {
    failures.push(`Uncaught pageerrors (${pageErrors.length}): ${pageErrors.join(' | ')}`);
  }
  if (consoleErrors.length > 0) {
    failures.push(`Console errors (${consoleErrors.length}): ${consoleErrors.join(' | ')}`);
  }

  return summary;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.screenshotsDir) {
    fs.mkdirSync(opts.screenshotsDir, { recursive: true });
  }

  const pw = await loadPlaywright();
  const executablePath = findChromiumExecutable();
  const { server, baseUrl } = await startStaticServer(opts.distDir);
  const browser = await pw.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const viewports = [
    { name: 'android-360x640', vw: 360, vh: 640 },
    { name: 'iphone-se-375x667', vw: 375, vh: 667 },
    { name: 'iphone-urlbar-390x700', vw: 390, vh: 700 },
  ];

  const results = [];
  try {
    for (const vp of viewports) {
      const res = await runViewportAudit({
        browser,
        baseUrl,
        distDir: opts.distDir,
        vp,
        screenshotsDir: opts.screenshotsDir,
      });
      results.push(res);
    }
  } finally {
    await browser.close();
    await stopStaticServer(server);
  }

  console.log('\n==================== ENGAGEMENT & NATIVE IMAGERY QA ====================');
  for (const r of results) {
    const status = r.failures.length === 0 ? 'PASS' : 'FAIL';
    console.log(
      `[${status}] ${r.name} (${r.vw}×${r.vh}): topNav=${r.topNavHeight}px, overflowX=${r.overflowX}px, ` +
        `remoteImages=${r.remoteImagesCount}, offlinePack=${r.offlineDownloadCompleted}, ` +
        `firstLoginOnly=${r.optionalLoginFirstOnly}, tiers=${r.tiersVerified}/5, ` +
        `feed=${r.feedVerified}, lbToggle=${r.leaderboardOptInToggled}, notifs=${r.notificationsVerified}, ` +
        `pageErrors=${r.pageErrors.length}, consoleErrors=${r.consoleErrors.length}`,
    );
    for (const f of r.failures) {
      console.error(`   FAIL: ${f}`);
    }
  }

  if (opts.jsonOut) {
    fs.writeFileSync(opts.jsonOut, JSON.stringify(results, null, 2));
  }

  const allPassed = results.every((r) => r.failures.length === 0);
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error('qa_engagement_native fatal error:', err);
  process.exit(1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve as pathResolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = pathResolve(dirname(fileURLToPath(import.meta.url)), '..');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.(ts|tsx|js|mjs|json)$/i.test(specifier)
    ) {
      const parentPath = context.parentURL
        ? fileURLToPath(context.parentURL)
        : pathResolve(REPO_ROOT, 'index.js');
      const candidate = pathResolve(dirname(parentPath), `${specifier}.ts`);
      if (existsSync(candidate)) {
        return { shortCircuit: true, url: pathToFileURL(candidate).href };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
      return {
        shortCircuit: true,
        format: 'json',
        source: readFileSync(fileURLToPath(url), 'utf8'),
      };
    }
    if (url.endsWith('.ts')) {
      let source = readFileSync(fileURLToPath(url), 'utf8');
      source = stripTypeScriptTypes(source, { mode: 'strip' });
      if (source.includes('import.meta.env')) {
        source = source.replace(/\bimport\.meta\.env\b/g, '({ BASE_URL: "/" })');
      }
      return { shortCircuit: true, format: 'module', source };
    }
    return nextLoad(url, context);
  },
});

const opsCache = await import('../src/utils/opsCache.ts');
const campaignApi = await import('../src/utils/campaignApi.ts');
const dailyGamesApi = await import('../src/utils/dailyGamesApi.ts');

function createMockSessionStorage() {
  const store = new Map();
  let throwOnceOnSet = false;
  return {
    armQuotaErrorOnce() {
      throwOnceOnSet = true;
    },
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      if (throwOnceOnSet) {
        throwOnceOnSet = false;
        throw new Error('QuotaExceededError');
      }
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function withMockSessionStorage(mockStorage) {
  const hadSessionStorage = 'sessionStorage' in globalThis;
  const origSessionStorage = globalThis.sessionStorage;
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: mockStorage,
  });
  return () => {
    if (hadSessionStorage) {
      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: origSessionStorage,
      });
    } else {
      delete globalThis.sessionStorage;
    }
  };
}

test('opsCache supports 60s TTL, AbortSignal isolation, and prefix invalidation without poisoning', async () => {
  const origDateNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;

  const mockStorage = createMockSessionStorage();
  const restoreStorage = withMockSessionStorage(mockStorage);
  opsCache.invalidateOpsCache();

  try {
    // Seed an expired entry in sessionStorage to verify pruning on quota retry
    mockStorage.setItem(
      'sources_ops_cache_v1:stale:key',
      JSON.stringify({ value: 'old', expiresAt: fakeNow - 1000 }),
    );
    mockStorage.armQuotaErrorOnce();

    let fetchCount = 0;
    const c1 = new AbortController();
    const c2 = new AbortController();

    const p1 = opsCache.getOrFetchCached(
      `${opsCache.OPS_CACHE_PREFIXES.VALIDATIONS_WORD}genesis:1:1:v1`,
      async () => {
        fetchCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        return { word: 'bereshit', count: fetchCount };
      },
      { ttlMs: opsCache.DEFAULT_OPS_CACHE_TTL_MS, persistSession: true, signal: c1.signal },
    );

    const p2 = opsCache.getOrFetchCached(
      `${opsCache.OPS_CACHE_PREFIXES.VALIDATIONS_WORD}genesis:1:1:v1`,
      async () => {
        fetchCount += 1;
        return { word: 'should_not_run' };
      },
      { ttlMs: opsCache.DEFAULT_OPS_CACHE_TTL_MS, persistSession: true, signal: c2.signal },
    );

    // Abort only the first caller (StrictMode unmount simulation)
    c1.abort();
    await assert.rejects(() => p1, (err) => err?.name === 'AbortError');

    const res2 = await p2;
    assert.equal(fetchCount, 1);
    assert.deepEqual(res2, { word: 'bereshit', count: 1 });
    assert.equal(mockStorage.getItem('sources_ops_cache_v1:stale:key'), null);

    // Unrelated prefix survives validation/campaign invalidation
    await opsCache.getOrFetchCached(
      `${opsCache.OPS_CACHE_PREFIXES.GAME_VOTES}test`,
      async () => ({ total: 5 }),
      { ttlMs: 60_000, persistSession: true },
    );
    opsCache.invalidateValidationAndCampaignCaches();

    const gameVotesCached = await opsCache.getOrFetchCached(
      `${opsCache.OPS_CACHE_PREFIXES.GAME_VOTES}test`,
      async () => {
        throw new Error('Should hit game-votes cache');
      },
      { ttlMs: 60_000, persistSession: true },
    );
    assert.deepEqual(gameVotesCached, { total: 5 });

    // Validation key was invalidated and re-fetches
    const resFresh = await opsCache.getOrFetchCached(
      `${opsCache.OPS_CACHE_PREFIXES.VALIDATIONS_WORD}genesis:1:1:v1`,
      async () => {
        fetchCount += 1;
        return { word: 'bereshit', count: fetchCount };
      },
      { ttlMs: 60_000, persistSession: true },
    );
    assert.equal(fetchCount, 2);
    assert.deepEqual(resFresh, { word: 'bereshit', count: 2 });

    // Expires after 61s
    fakeNow += 61_000;
    const resExpired = await opsCache.getOrFetchCached(
      `${opsCache.OPS_CACHE_PREFIXES.VALIDATIONS_WORD}genesis:1:1:v1`,
      async () => {
        fetchCount += 1;
        return { word: 'bereshit', count: fetchCount };
      },
      { ttlMs: 60_000, persistSession: true },
    );
    assert.equal(fetchCount, 3);
    assert.deepEqual(resExpired, { word: 'bereshit', count: 3 });
  } finally {
    opsCache.invalidateOpsCache();
    restoreStorage();
    Date.now = origDateNow;
  }
});

test('opsCache mutation-epoch guard prevents in-flight pre-mutation GET from poisoning cache', async () => {
  const origDateNow = Date.now;
  Date.now = () => 1_700_000_000_000;
  opsCache.invalidateOpsCache();

  let resolveFirstFetch;
  let fetchCalls = 0;

  try {
    const firstPromise = opsCache.getOrFetchCached(
      'campaigns:list:test',
      () => {
        fetchCalls += 1;
        return new Promise((resolve) => {
          resolveFirstFetch = resolve;
        });
      },
      { ttlMs: 60_000, persistSession: false },
    );

    opsCache.invalidateOpsCache('campaigns:');

    resolveFirstFetch({ version: 'stale' });
    const firstResult = await firstPromise;
    assert.deepEqual(firstResult, { version: 'stale' });

    const secondResult = await opsCache.getOrFetchCached(
      'campaigns:list:test',
      async () => {
        fetchCalls += 1;
        return { version: 'fresh' };
      },
      { ttlMs: 60_000, persistSession: false },
    );
    assert.equal(fetchCalls, 2);
    assert.deepEqual(secondResult, { version: 'fresh' });
  } finally {
    opsCache.invalidateOpsCache();
    Date.now = origDateNow;
  }
});

test('campaignApi caches GETs in memory + sessionStorage, deduplicates concurrent calls, and invalidates on writes', async () => {
  const origFetch = globalThis.fetch;
  const origDateNow = Date.now;
  const mockStorage = createMockSessionStorage();
  const restoreStorage = withMockSessionStorage(mockStorage);

  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;
  opsCache.invalidateOpsCache();

  let campaignsFetchCount = 0;
  let detailFetchCount = 0;
  let profileFetchCount = 0;
  let shouldFailCampaigns = false;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/api/campaigns') && (!init?.method || init.method === 'GET')) {
      campaignsFetchCount += 1;
      await new Promise((r) => setTimeout(r, 10));
      if (shouldFailCampaigns) {
        return new Response(JSON.stringify({ error: 'Upstream error' }), { status: 500 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          campaigns: [
            {
              ...campaignApi.DEFAULT_FEATURED_CAMPAIGN,
              slug: 'advent-nativity',
              featured: true,
              awaitingSecondWitnessCount: campaignsFetchCount,
            },
          ],
          globalStats: {
            totalWords: 10,
            confirmedWords: campaignsFetchCount,
            proposedWords: 0,
            flaggedWords: 0,
            aiWords: 9,
            pctComplete: 10,
            contributorCount: 1,
            totalVotes: campaignsFetchCount,
          },
          leaderboard: [],
          activity: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (u.includes('/api/campaigns/advent-nativity')) {
      detailFetchCount += 1;
      return new Response(
        JSON.stringify({
          ok: true,
          campaign: campaignApi.DEFAULT_FEATURED_CAMPAIGN,
          verses: [],
          queue: [],
          leaderboard: [],
          globalLeaderboard: [],
          recentActivity: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (u.includes('/api/contributors/profile') && (!init?.method || init.method === 'GET')) {
      profileFetchCount += 1;
      return new Response(
        JSON.stringify({
          ok: true,
          profile: {
            voterUid: 'viewer_1',
            displayName: `Scribe ${profileFetchCount}`,
            verificationsCount: 1,
            proposalsCount: 0,
            confirmationsCount: 0,
            xp: 10,
            lastCampaign: 'advent-nativity',
            updatedAt: fakeNow,
            createdAt: fakeNow,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (u.endsWith('/api/contributors/profile') && init?.method === 'POST') {
      return new Response(
        JSON.stringify({
          ok: true,
          profile: {
            voterUid: 'viewer_1',
            displayName: 'Updated Scribe',
            verificationsCount: 1,
            proposalsCount: 0,
            confirmationsCount: 0,
            xp: 10,
            lastCampaign: 'advent-nativity',
            updatedAt: fakeNow,
            createdAt: fakeNow,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (u.endsWith('/api/validations/vote') && init?.method === 'POST') {
      return new Response(
        JSON.stringify({
          ok: true,
          wordKey: 'w1',
          status: 'validated',
          displayState: 'validated',
          displayBoxPct: { x: 10, y: 20, w: 8, h: 2 },
          effectiveBoxPct: { x: 10, y: 20, w: 8, h: 2 },
          aiBoxPct: { x: 10, y: 20, w: 8, h: 2 },
          yesVotes: 2,
          noVotes: 0,
          damagedVotes: 0,
          flagged: false,
          userVerdict: 'yes',
          userProposedBoxPct: null,
          proposals: [],
          latestProposalBoxPct: null,
          proposedByName: null,
          proposedByUid: null,
          confirmedByNames: ['Updated Scribe'],
          needsSecondWitness: false,
          validatedBoxPct: { x: 10, y: 20, w: 8, h: 2 },
          validatedBy: 'community_consensus',
          xpEarned: 15,
          promoted: true,
          campaignSlug: 'advent-nativity',
          contributor: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (u.endsWith('/api/validations/approve-verse') && init?.method === 'POST') {
      return new Response(
        JSON.stringify({
          ok: true,
          approvedCount: 3,
          promotedCount: 1,
          xpEarned: 30,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // 1. Failed fetch must not poison cache
    shouldFailCampaigns = true;
    await assert.rejects(() => campaignApi.fetchCampaignsList(), /Upstream error/);
    assert.equal(campaignsFetchCount, 1);
    shouldFailCampaigns = false;

    // 2. Concurrent calls (fetchCampaignsList + fetchCampaignsSummary) deduplicate to 1 request
    const [list1, list2, summary] = await Promise.all([
      campaignApi.fetchCampaignsList(),
      campaignApi.fetchCampaignsList(),
      campaignApi.fetchCampaignsSummary(),
    ]);
    assert.equal(campaignsFetchCount, 2);
    assert.equal(list1.campaigns[0].awaitingSecondWitnessCount, 2);
    assert.equal(list2.campaigns[0].awaitingSecondWitnessCount, 2);
    assert.equal(summary.awaitingSecondWitnessCount, 2);

    // 3. Repeat calls within 60s hit cache
    await campaignApi.fetchCampaignsList();
    await campaignApi.fetchCampaignDetail('advent-nativity', 'viewer_1', 'exceptions', 80);
    await campaignApi.fetchCampaignDetail('advent-nativity', 'viewer_1', 'exceptions', 80);
    await campaignApi.fetchContributorProfile('viewer_1');
    await campaignApi.fetchContributorProfile('viewer_1');
    assert.equal(campaignsFetchCount, 2);
    assert.equal(detailFetchCount, 1);
    assert.equal(profileFetchCount, 1);
    assert.ok(mockStorage.length >= 3);

    // 4. Expire after 61s
    fakeNow += 61_000;
    await campaignApi.fetchCampaignsList();
    assert.equal(campaignsFetchCount, 3);

    // 5. submitCampaignVote invalidates campaigns + detail + profile caches
    await campaignApi.fetchCampaignDetail('advent-nativity', 'viewer_1', 'exceptions', 80);
    await campaignApi.fetchContributorProfile('viewer_1');
    assert.equal(detailFetchCount, 2);
    assert.equal(profileFetchCount, 2);

    await campaignApi.submitCampaignVote({
      wordKey: 'w1',
      verdict: 'yes',
      voterUid: 'viewer_1',
      contributorName: 'Tester',
      campaignSlug: 'advent-nativity',
    });

    const listAfterVote = await campaignApi.fetchCampaignsList();
    await campaignApi.fetchCampaignDetail('advent-nativity', 'viewer_1', 'exceptions', 80);
    await campaignApi.fetchContributorProfile('viewer_1');
    assert.equal(campaignsFetchCount, 4);
    assert.equal(listAfterVote.campaigns[0].awaitingSecondWitnessCount, 4);
    assert.equal(detailFetchCount, 3);
    assert.equal(profileFetchCount, 3);

    // 6. approveCleanVerse invalidates caches
    await campaignApi.approveCleanVerse({
      bookId: 'isaiah',
      chapter: 7,
      verse: 14,
      manuscriptId: '1qisa-a',
      voterUid: 'viewer_1',
      contributorName: 'Tester',
      campaignSlug: 'advent-nativity',
    });
    await campaignApi.fetchCampaignsList();
    assert.equal(campaignsFetchCount, 5);

    // 7. saveContributorProfile invalidates profile + campaign caches
    await campaignApi.saveContributorProfile('Updated Scribe', 'advent-nativity');
    await campaignApi.fetchContributorProfile('viewer_1');
    await campaignApi.fetchCampaignsList();
    assert.equal(profileFetchCount, 4);
    assert.equal(campaignsFetchCount, 6);
  } finally {
    opsCache.invalidateOpsCache();
    globalThis.fetch = origFetch;
    Date.now = origDateNow;
    restoreStorage();
  }
});

test('dailyGamesApi caches GET /api/game-votes, avoids poisoning on error, and invalidates on submitGameVote', async () => {
  const origFetch = globalThis.fetch;
  const origDateNow = Date.now;
  const mockStorage = createMockSessionStorage();
  const restoreStorage = withMockSessionStorage(mockStorage);

  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;
  opsCache.invalidateOpsCache();

  let gameVotesGetCount = 0;
  let shouldFailGet = false;

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/api/game-votes') && (!init?.method || init.method === 'GET')) {
      gameVotesGetCount += 1;
      await new Promise((r) => setTimeout(r, 10));
      if (shouldFailGet) {
        return new Response(JSON.stringify({ error: 'Down' }), { status: 503 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          total: gameVotesGetCount * 10,
          counts: {
            'scroll-seek': gameVotesGetCount * 5,
            'hybrid-journey': gameVotesGetCount * 3,
            'community-witness': gameVotesGetCount * 2,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (u.endsWith('/api/game-votes') && init?.method === 'POST') {
      return new Response(
        JSON.stringify({
          ok: true,
          total: 99,
          counts: {
            'scroll-seek': 50,
            'hybrid-journey': 30,
            'community-witness': 19,
          },
          choice: 'scroll-seek',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  try {
    // 1. Offline/error fallback must not poison cache
    shouldFailGet = true;
    const offlineFallback = await dailyGamesApi.fetchGameVoteTallies();
    assert.equal(offlineFallback.persisted, 'local');
    assert.equal(gameVotesGetCount, 1);
    shouldFailGet = false;

    // 2. Concurrent GETs deduplicate to 1 network request
    const [t1, t2] = await Promise.all([
      dailyGamesApi.fetchGameVoteTallies(),
      dailyGamesApi.fetchGameVoteTallies(),
    ]);
    assert.equal(gameVotesGetCount, 2);
    assert.equal(t1.persisted, 'd1');
    assert.equal(t1.total, 20);
    assert.equal(t2.total, 20);

    // 3. Repeat GET within 60s hits cache
    const t3 = await dailyGamesApi.fetchGameVoteTallies();
    assert.equal(gameVotesGetCount, 2);
    assert.equal(t3.total, 20);

    // 4. submitGameVote invalidates cache
    await dailyGamesApi.submitGameVote({ choice: 'scroll-seek', voterUid: 'voter_mobile_1' });
    const t4 = await dailyGamesApi.fetchGameVoteTallies();
    assert.equal(gameVotesGetCount, 3);
    assert.equal(t4.total, 30);
  } finally {
    opsCache.invalidateOpsCache();
    globalThis.fetch = origFetch;
    Date.now = origDateNow;
    restoreStorage();
  }
});

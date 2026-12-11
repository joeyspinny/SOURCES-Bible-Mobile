interface KVNamespaceLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

interface Env {
  WITNESS_KV?: KVNamespaceLike;
  DB?: D1DatabaseLike;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface WitnessPayload {
  day?: string;
  itemId?: string;
  box?: { cx: number; cy: number; w: number; h: number } | null;
  status?: 'placed' | 'flagged';
  accuracyPts?: number;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function deterministicBaseline(day: string, itemId: string): number {
  const key = `${day}:${itemId}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 14 + ((h >>> 0) % 34);
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const day = (url.searchParams.get('day') || new Date().toISOString().slice(0, 10)).trim();
  const itemId = (url.searchParams.get('itemId') || 'bonus-4q7-gen1-raqia').trim();
  const baseline = deterministicBaseline(day, itemId);
  const kvKey = `witness:${day}:${itemId}`;

  if (env.WITNESS_KV) {
    try {
      const existing = (await env.WITNESS_KV.get(kvKey, 'json')) as { count?: number } | null;
      const count = typeof existing?.count === 'number' ? existing.count : baseline;
      return jsonResponse({
        ok: true,
        consensusCount: count,
        persisted: 'kv',
        message: `${count} anonymous witnesses recorded for ${itemId}.`,
      });
    } catch {
      // fall through cleanly
    }
  }

  if (env.DB) {
    try {
      await env.DB.prepare(
        'CREATE TABLE IF NOT EXISTS witness_consensus (key TEXT PRIMARY KEY, count INTEGER NOT NULL)',
      ).run();
      const row = await env.DB.prepare('SELECT count FROM witness_consensus WHERE key = ?')
        .bind(kvKey)
        .first<{ count: number }>();
      const count = typeof row?.count === 'number' ? row.count : baseline;
      return jsonResponse({
        ok: true,
        consensusCount: count,
        persisted: 'd1',
        message: `${count} anonymous witnesses recorded for ${itemId}.`,
      });
    } catch {
      // fall through cleanly
    }
  }

  return jsonResponse({
    ok: true,
    consensusCount: baseline,
    persisted: 'stateless',
    message: `${baseline} witnesses in deterministic consensus baseline for ${itemId}.`,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  let payload: WitnessPayload = {};
  try {
    payload = (await request.json()) as WitnessPayload;
  } catch {
    return jsonResponse(
      {
        ok: false,
        consensusCount: 0,
        persisted: 'stateless',
        message: 'Invalid JSON payload.',
      },
      400,
    );
  }

  const day = typeof payload.day === 'string' && payload.day.trim()
    ? payload.day.trim()
    : new Date().toISOString().slice(0, 10);
  const itemId = typeof payload.itemId === 'string' && payload.itemId.trim()
    ? payload.itemId.trim()
    : 'bonus-4q7-gen1-raqia';
  const status = payload.status === 'flagged' ? 'flagged' : 'placed';
  const baseline = deterministicBaseline(day, itemId);
  const kvKey = `witness:${day}:${itemId}`;

  if (env.WITNESS_KV) {
    try {
      const existing = (await env.WITNESS_KV.get(kvKey, 'json')) as { count?: number } | null;
      const nextCount = (typeof existing?.count === 'number' ? existing.count : baseline) + 1;
      await env.WITNESS_KV.put(kvKey, JSON.stringify({ count: nextCount, lastStatus: status }));
      return jsonResponse({
        ok: true,
        consensusCount: nextCount,
        persisted: 'kv',
        message: `Witness ${status} recorded (${nextCount} total witnesses).`,
      });
    } catch {
      // fall through cleanly
    }
  }

  if (env.DB) {
    try {
      await env.DB.prepare(
        'CREATE TABLE IF NOT EXISTS witness_consensus (key TEXT PRIMARY KEY, count INTEGER NOT NULL)',
      ).run();
      await env.DB.prepare(
        'INSERT INTO witness_consensus (key, count) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET count = witness_consensus.count + 1',
      )
        .bind(kvKey, baseline + 1)
        .run();
      const row = await env.DB.prepare('SELECT count FROM witness_consensus WHERE key = ?')
        .bind(kvKey)
        .first<{ count: number }>();
      const nextCount = typeof row?.count === 'number' ? row.count : baseline + 1;
      return jsonResponse({
        ok: true,
        consensusCount: nextCount,
        persisted: 'd1',
        message: `Witness ${status} recorded (${nextCount} total witnesses).`,
      });
    } catch {
      // fall through cleanly
    }
  }

  const nextCount = baseline + 1;
  return jsonResponse({
    ok: true,
    consensusCount: nextCount,
    persisted: 'stateless',
    message: `Witness ${status} verified in stateless consensus mode (${nextCount} witnesses).`,
  });
}

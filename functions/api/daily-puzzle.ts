interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface Env {
  ASSETS: AssetsFetcher;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function sanitizeDate(raw: string | null): string {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    const parsed = Date.parse(`${raw.trim()}T00:00:00Z`);
    if (Number.isFinite(parsed)) {
      return raw.trim();
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function dayNumberUTC(dateStr: string): number {
  return Math.floor(Date.parse(`${dateStr}T00:00:00Z`) / 86400000);
}

async function fetchAssetJson<T>(env: Env, requestUrl: string, assetPath: string): Promise<T | null> {
  try {
    const targetUrl = new URL(assetPath, requestUrl).toString();
    const res = await env.ASSETS.fetch(new Request(targetUrl, { method: 'GET' }));
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const requestedDate = sanitizeDate(url.searchParams.get('date') || url.searchParams.get('day'));

  const direct = await fetchAssetJson<Record<string, unknown>>(
    env,
    request.url,
    `/data/daily-puzzles/${requestedDate}.json`,
  );

  if (direct) {
    return new Response(JSON.stringify(direct), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        ...CORS_HEADERS,
      },
    });
  }

  // Deterministic modulo fallback via manifest.json so we never return 404 or empty
  const manifest = await fetchAssetJson<{ dates?: string[] }>(
    env,
    request.url,
    '/data/daily-puzzles/manifest.json',
  );
  const dates = Array.isArray(manifest?.dates) && manifest.dates.length > 0
    ? manifest.dates
    : ['2026-12-10'];

  const dayNum = dayNumberUTC(requestedDate);
  const idx = ((dayNum % dates.length) + dates.length) % dates.length;
  const fallbackDate = dates[idx];

  const fallbackBundle = await fetchAssetJson<Record<string, unknown>>(
    env,
    request.url,
    `/data/daily-puzzles/${fallbackDate}.json`,
  );

  if (fallbackBundle) {
    return new Response(
      JSON.stringify({
        ...fallbackBundle,
        date: requestedDate,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'X-Daily-Puzzle-Fallback': fallbackDate,
          ...CORS_HEADERS,
        },
      },
    );
  }

  return new Response(
    JSON.stringify({
      schemaVersion: '3.0',
      date: requestedDate,
      generatedAt: new Date().toISOString(),
      validation: {
        geminiChecked: false,
        method: 'deterministic-fallback',
        checksPassed: false,
        notes: 'Assets unavailable on edge; client will use embedded fallback.',
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        ...CORS_HEADERS,
      },
    },
  );
}

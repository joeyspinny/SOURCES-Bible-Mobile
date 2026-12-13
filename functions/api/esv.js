const ESV_API_BASE = 'https://api.esv.org/v3/passage/text/';
const ESV_COPYRIGHT =
  'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. (www.esv.org)';

const ONE_CHAPTER_VERSE_LIMITS = {
  obadiah: 10, // 21 verses total -> max 10 (<=50%)
  philemon: 12, // 25 verses total -> max 12 (<=50%)
  '2 john': 6, // 13 verses total -> max 6 (<=50%)
  '3 john': 7, // 14 verses total -> max 7 (<=50%)
  jude: 12, // 25 verses total -> max 12 (<=50%)
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      ...CORS_HEADERS,
    },
  });
}

function parsePassageQuery(raw) {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 120) {
    return { error: 'Missing or invalid passage query parameter "q".' };
  }
  if (/[;,]/.test(cleaned)) {
    return { error: 'Only a single chapter or verse range may be requested at once.' };
  }

  // Match e.g. "Isaiah 53", "1 Corinthians 13", "Song of Solomon 2:1-12", "Obadiah 1", "1-john 1"
  const m = cleaned.match(
    /^([1-3]?[\s-]*[A-Za-z][A-Za-z\s-]{1,40}?)(?:\s+(\d{1,3})(?::(\d{1,3})(?:-(\d{1,3}))?)?)?$/,
  );
  if (!m) {
    return { error: 'Query must be a single chapter or verse reference (e.g. "Isaiah 53").' };
  }

  const bookName = m[1].replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  const chapter = m[2] ? Number.parseInt(m[2], 10) : 1;
  const vStart = m[3] ? Number.parseInt(m[3], 10) : null;
  const vEnd = m[4] ? Number.parseInt(m[4], 10) : null;

  if (!Number.isFinite(chapter) || chapter < 1 || chapter > 150) {
    return { error: 'Invalid chapter number.' };
  }
  if (vStart !== null && (vStart < 1 || vStart > 200)) {
    return { error: 'Invalid verse number.' };
  }
  if (vEnd !== null && (vEnd < (vStart || 1) || vEnd > 200)) {
    return { error: 'Invalid verse range.' };
  }

  const bookKey = bookName.toLowerCase();
  const oneChMax = ONE_CHAPTER_VERSE_LIMITS[bookKey];
  let upstreamQuery =
    vStart !== null
      ? vEnd !== null
        ? `${bookName} ${chapter}:${vStart}-${vEnd}`
        : `${bookName} ${chapter}:${vStart}`
      : `${bookName} ${chapter}`;

  let partialNotice = null;
  if (oneChMax) {
    if (vStart === null) {
      upstreamQuery = `${bookName} 1:1-${oneChMax}`;
      partialNotice = `Crossway non-commercial display limit: showing verses 1–${oneChMax} (<=50% of this single-chapter book) with zero caching.`;
    } else if (vEnd !== null && vEnd - vStart + 1 > oneChMax) {
      const cappedEnd = vStart + oneChMax - 1;
      upstreamQuery = `${bookName} 1:${vStart}-${cappedEnd}`;
      partialNotice = `Crossway non-commercial display limit: capped to ${oneChMax} verses (<=50% of this single-chapter book).`;
    }
  }

  return {
    bookName,
    chapter,
    upstreamQuery,
    oneChMax: oneChMax || null,
    partialNotice,
  };
}

function parseNumberedVerses(passageText) {
  const verses = [];
  if (!passageText) return verses;

  const markerRegex = /\[(\d+)\]/g;
  const matches = [];
  let match;
  while ((match = markerRegex.exec(passageText)) !== null) {
    matches.push({
      verse: Number.parseInt(match[1], 10),
      markerStart: match.index,
      contentStart: match.index + match[0].length,
    });
  }

  for (let i = 0; i < matches.length; i += 1) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].markerStart : passageText.length;
    const rawSlice = passageText.slice(cur.contentStart, nextStart);
    const cleaned = rawSlice
      .replace(/\s*\(ESV\)\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (Number.isFinite(cur.verse) && cur.verse > 0 && cleaned) {
      verses.push({ verse: cur.verse, text: cleaned });
    }
  }

  return verses;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      'Access-Control-Max-Age': '86400',
    },
  });
}

export async function onRequestHead() {
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      ...CORS_HEADERS,
    },
  });
}

export async function onRequestGet(context) {
  const token = String(context?.env?.ESV_API_TOKEN || '').trim();
  if (!token) {
    return jsonResponse(
      {
        ok: false,
        error:
          'ESV live endpoint is unavailable because ESV_API_TOKEN is not configured in this environment.',
      },
      503,
    );
  }

  const url = new URL(context.request.url);
  const rawQuery = url.searchParams.get('q') || '';
  const parsedRef = parsePassageQuery(rawQuery);
  if (parsedRef.error) {
    return jsonResponse({ ok: false, error: parsedRef.error }, 400);
  }

  const upstreamUrl =
    `${ESV_API_BASE}?q=${encodeURIComponent(parsedRef.upstreamQuery)}` +
    '&include-passage-references=false' +
    '&include-verse-numbers=true' +
    '&include-first-verse-numbers=true' +
    '&include-footnotes=false' +
    '&include-footnote-body=false' +
    '&include-headings=false' +
    '&include-short-copyright=false' +
    '&include-copyright=false';

  let upstreamRes;
  try {
    upstreamRes = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Authorization: `Token ${token}`,
      },
    });
  } catch {
    return jsonResponse({ ok: false, error: 'Unable to reach Crossway ESV API.' }, 502);
  }

  if (!upstreamRes.ok) {
    return jsonResponse(
      {
        ok: false,
        error: `Crossway ESV API returned HTTP ${upstreamRes.status}.`,
      },
      upstreamRes.status >= 500 ? 502 : upstreamRes.status,
    );
  }

  let data;
  try {
    data = await upstreamRes.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON returned by Crossway ESV API.' }, 502);
  }

  const passages = Array.isArray(data?.passages) ? data.passages : [];
  const combined = passages.join('\n').trim();
  if (!combined) {
    return jsonResponse(
      { ok: false, error: `No ESV passage found for "${parsedRef.upstreamQuery}".` },
      404,
    );
  }

  let verses = parseNumberedVerses(combined);
  const maxAllowed = parsedRef.oneChMax ? Math.min(500, parsedRef.oneChMax) : 500;
  if (verses.length > maxAllowed) {
    verses = verses.slice(0, maxAllowed);
  }

  if (verses.length === 0) {
    return jsonResponse(
      { ok: false, error: `Unable to parse ESV verses for "${parsedRef.upstreamQuery}".` },
      502,
    );
  }

  return jsonResponse({
    ok: true,
    translation: 'esv',
    canonical: data?.canonical || parsedRef.upstreamQuery,
    verses,
    copyright: ESV_COPYRIGHT,
    ...(parsedRef.partialNotice ? { partialNotice: parsedRef.partialNotice } : {}),
  });
}

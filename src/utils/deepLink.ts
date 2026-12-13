import { assetUrl } from './assetUrl';

export type MobileStageView = 'bible' | 'exploded' | 'overview' | 'scroll' | 'sources' | 'story';

export interface MobileDeepLinkState {
  book?: string;
  ch?: number;
  v?: number;
  w?: string;
  ms?: string;
  view?: MobileStageView;
  source?: string;
  q?: string;
  t?: string;
  tour?: boolean;
  hasDeepLink: boolean;
}

export interface BuildMobileDeepLinkParams {
  book?: string | null;
  ch?: number | null;
  v?: number | null;
  w?: string | number | null;
  ms?: string | null;
  view?: MobileStageView | null;
  source?: string | null;
  q?: string | null;
  t?: string | null;
}

const VALID_VIEWS = new Set<MobileStageView>([
  'bible',
  'exploded',
  'overview',
  'scroll',
  'sources',
  'story',
]);

const USFM_BOOK_ALIASES: Record<string, string> = {
  gen: 'genesis',
  exo: 'exodus',
  ex: 'exodus',
  lev: 'leviticus',
  num: 'numbers',
  deu: 'deuteronomy',
  deut: 'deuteronomy',
  jos: 'joshua',
  josh: 'joshua',
  jdg: 'judges',
  rut: 'ruth',
  '1sa': '1-samuel',
  '2sa': '2-samuel',
  '1ki': '1-kings',
  '2ki': '2-kings',
  '1ch': '1-chronicles',
  '2ch': '2-chronicles',
  ezr: 'ezra',
  neh: 'nehemiah',
  est: 'esther',
  psa: 'psalms',
  ps: 'psalms',
  psalm: 'psalms',
  pro: 'proverbs',
  prov: 'proverbs',
  ecc: 'ecclesiastes',
  sng: 'song-of-solomon',
  sos: 'song-of-solomon',
  isa: 'isaiah',
  jer: 'jeremiah',
  lam: 'lamentations',
  ezk: 'ezekiel',
  eze: 'ezekiel',
  dan: 'daniel',
  hos: 'hosea',
  jol: 'joel',
  amo: 'amos',
  oba: 'obadiah',
  jon: 'jonah',
  mic: 'micah',
  nam: 'nahum',
  nah: 'nahum',
  hab: 'habakkuk',
  zep: 'zephaniah',
  hag: 'haggai',
  zec: 'zechariah',
  zech: 'zechariah',
  mal: 'malachi',
  mat: 'matthew',
  matt: 'matthew',
  mrk: 'mark',
  luk: 'luke',
  jhn: 'john',
  act: 'acts',
  rom: 'romans',
  '1co': '1-corinthians',
  '2co': '2-corinthians',
  gal: 'galatians',
  eph: 'ephesians',
  php: 'philippians',
  phil: 'philippians',
  col: 'colossians',
  '1th': '1-thessalonians',
  '2th': '2-thessalonians',
  '1ti': '1-timothy',
  '2ti': '2-timothy',
  tit: 'titus',
  phm: 'philemon',
  heb: 'hebrews',
  jas: 'james',
  '1pe': '1-peter',
  '2pe': '2-peter',
  '1jn': '1-john',
  '2jn': '2-john',
  '3jn': '3-john',
  jud: 'jude',
  rev: 'revelation',
};

function normalizeBookSlug(raw: string): string {
  const clean = decodeURIComponent(raw).trim().toLowerCase();
  return USFM_BOOK_ALIASES[clean] ?? clean;
}

function getBasePathname(): string {
  const rawBase = import.meta.env.BASE_URL || '/';
  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
}

/**
 * Deterministically resolves URL query parameters (and clean path segments)
 * into mobile app navigation state (P6: deterministic single target, zero flicker).
 *
 * Supported query params:
 *   ?book=<slug>&ch=<n>&v=<n>&view=<bible|exploded|overview|scroll|sources|story>&source=<id>&q=<query>&t=<esv|bsb|web>
 * Also accepts Web-compatible aliases (`verse`, `chapter`, `tab`, `section`, `word`, `ms`).
 */
export function parseDeepLink(
  search = typeof window !== 'undefined' ? window.location.search : '',
  pathname = typeof window !== 'undefined' ? window.location.pathname : ''
): MobileDeepLinkState {
  const params = new URLSearchParams(search);

  const rawBookParam = params.get('book');
  let rawBook = rawBookParam ? normalizeBookSlug(rawBookParam) || undefined : undefined;

  const chRaw = params.get('ch') ?? params.get('chapter');
  const chNum = chRaw !== null ? Number(chRaw) : NaN;
  let ch = Number.isFinite(chNum) && chNum >= 1 ? Math.floor(chNum) : undefined;

  const vRaw = params.get('v') ?? params.get('verse');
  const vNum = vRaw !== null ? Number(vRaw) : NaN;
  let v = Number.isFinite(vNum) && vNum >= 1 ? Math.floor(vNum) : undefined;

  const w = (params.get('w') ?? params.get('word'))?.trim() || undefined;
  const ms = params.get('ms')?.trim() || undefined;
  let source = params.get('source')?.trim() || undefined;
  const q = params.get('q')?.trim() || undefined;
  const t = params.get('t')?.trim().toLowerCase() || undefined;

  const rawView = (params.get('view') ?? params.get('mode') ?? params.get('section'))
    ?.trim()
    .toLowerCase();
  let view: MobileStageView | undefined =
    rawView && VALID_VIEWS.has(rawView as MobileStageView)
      ? (rawView as MobileStageView)
      : rawView === 'read' || rawView === 'verse'
        ? 'scroll'
        : rawView === 'explore'
          ? 'exploded'
          : undefined;

  // Support clean path links relative to BASE_URL (e.g. /isaiah/53/11 or /sources/1qisa-a)
  const basePath = getBasePathname().replace(/^\/+|\/+$/g, '');
  const cleanSegments = (pathname || '')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean);
  const effectiveSegments =
    basePath && cleanSegments[0]?.toLowerCase() === basePath.toLowerCase()
      ? cleanSegments.slice(1)
      : cleanSegments;

  if (effectiveSegments.length > 0 && !rawBook && !source && !view) {
    const first = normalizeBookSlug(effectiveSegments[0]);
    if (first === 'sources' || first === 'manuscripts') {
      view = 'sources';
      if (effectiveSegments[1]) {
        source = decodeURIComponent(effectiveSegments[1]).trim();
      }
    } else if (first === 'story') {
      view = 'story';
    } else if (first !== 'index.html') {
      rawBook = first;
      if (effectiveSegments[1]) {
        const pathCh = Number(effectiveSegments[1]);
        if (Number.isFinite(pathCh) && pathCh >= 1) {
          ch = Math.floor(pathCh);
        }
      }
      if (effectiveSegments[2]) {
        const pathV = Number(effectiveSegments[2]);
        if (Number.isFinite(pathV) && pathV >= 1) {
          v = Math.floor(pathV);
        }
      }
    }
  }

  // Deterministic stage resolution when book/chapter/verse are present without explicit view
  if (!view) {
    if (source) {
      view = 'sources';
    } else if (rawBook) {
      view = ch !== undefined || v !== undefined ? 'scroll' : 'overview';
    }
  } else if (rawBook && v !== undefined && view !== 'scroll') {
    view = 'scroll';
  }

  const tour = params.get('tour') === '1' || params.get('howto') === '1';

  const hasDeepLink = Boolean(
    rawBook || source || q || (view && view !== 'bible')
  );

  return {
    book: rawBook,
    ch,
    v,
    w,
    ms,
    view,
    source,
    q,
    t,
    tour,
    hasDeepLink,
  };
}

export function buildDeepLinkUrl(params: BuildMobileDeepLinkParams): string {
  if (typeof window === 'undefined') {
    return assetUrl('/');
  }
  const url = new URL(window.location.href);
  url.pathname = getBasePathname();
  url.search = '';
  url.hash = '';

  const q = new URLSearchParams();
  if (params.source) {
    q.set('source', params.source);
  }
  if (params.book) {
    q.set('book', params.book);
    if (params.view && params.view !== 'bible') {
      q.set('view', params.view);
    }
    if (params.ch != null && params.ch >= 1) {
      q.set('ch', String(Math.floor(params.ch)));
    }
    if (params.v != null && params.v >= 1) {
      q.set('v', String(Math.floor(params.v)));
      if (params.w !== undefined && params.w !== null && String(params.w).trim() !== '') {
        q.set('w', String(params.w).trim());
      }
      if (params.ms) {
        q.set('ms', params.ms);
      }
    }
  } else if (params.view && params.view !== 'bible') {
    q.set('view', params.view);
  }

  if (params.q && params.q.trim()) {
    q.set('q', params.q.trim());
  }
  if (params.t && params.t.trim()) {
    q.set('t', params.t.trim().toLowerCase());
  }

  const qs = q.toString();
  url.search = qs ? `?${qs}` : '';
  return url.toString();
}

export function syncDeepLink(params: BuildMobileDeepLinkParams): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const nextUrl = buildDeepLinkUrl(params);
  if (!nextUrl) return;
  try {
    if (window.location.href !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    // Ignore history restrictions in sandboxed environments
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

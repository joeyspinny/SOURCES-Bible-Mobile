/**
 * In-app Telemetry, Spatial Click Heatmap & Active Dwell Client (Mobile App)
 *
 * Quietly buffers events locally when no Ops endpoint is configured, and flushes
 * batches to `<opsEndpoint>/api/telemetry` via fetch / navigator.sendBeacon once set.
 */

export type TelemetryAppId = 'mobile' | 'web';

export type TelemetryScreen =
  | 'landing'
  | 'exploded'
  | 'scroll'
  | 'provenance'
  | 'codex'
  | 'journey'
  | 'search'
  | 'codices_list'
  | string;

export interface TelemetryContext {
  screen: TelemetryScreen;
  bookId?: string | null;
  chapter?: number | null;
  verse?: number | null;
  sourceId?: string | null;
  journeyStep?: number | null;
}

export type TelemetryEventType =
  | 'click'
  | 'dwell'
  | 'page_view'
  | 'scroll_open'
  | 'verse_open'
  | 'codex_open'
  | 'journey_step'
  | 'search';

export interface TelemetryEvent {
  type: TelemetryEventType;
  screen: TelemetryScreen;
  nx?: number;
  ny?: number;
  durationMs?: number;
  bookId?: string;
  chapter?: number;
  verse?: number;
  sourceId?: string;
  journeyStep?: number;
  label?: string;
  testId?: string;
  query?: string;
  ts: number;
}

export interface TelemetryPayload {
  app: TelemetryAppId;
  anonUserId: string;
  sessionId: string;
  viewport: { w: number; h: number };
  events: TelemetryEvent[];
}

export const OPS_ENDPOINT_STORAGE_KEY = 'sources_bible_ops_endpoint';
const ANON_UID_STORAGE_KEY = 'sb_anon_uid';
const SESSION_ID_STORAGE_KEY = 'sb_sid';
const LOCAL_DEV_INSPECT_KEY = 'sb_telemetry_recent';
const FLUSH_INTERVAL_MS = 10_000;
const MAX_QUEUE_SIZE = 200;
const MIN_DWELL_MS = 250;

function generateId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch {
    // Fallback below
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

function normalizeEndpoint(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\/.+/i.test(trimmed)) return trimmed;
  return '';
}

function syncOpsQueryParamOnce(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const opsParam = params.get('ops');
    if (opsParam === null) return;
    if (opsParam === '' || opsParam === 'clear' || opsParam === 'off') {
      window.localStorage.removeItem(OPS_ENDPOINT_STORAGE_KEY);
      return;
    }
    const normalized = normalizeEndpoint(opsParam);
    if (normalized) {
      window.localStorage.setItem(OPS_ENDPOINT_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage/URL errors
  }
}

export function resolveOpsEndpoint(): string {
  syncOpsQueryParamOnce();
  let stored = '';
  try {
    if (typeof window !== 'undefined') {
      stored = normalizeEndpoint(window.localStorage.getItem(OPS_ENDPOINT_STORAGE_KEY));
    }
  } catch {
    stored = '';
  }
  if (stored) return stored;

  try {
    const envUrl =
      typeof import.meta !== 'undefined' && import.meta.env
        ? normalizeEndpoint(String(import.meta.env.VITE_OPS_ENDPOINT ?? ''))
        : '';
    return envUrl;
  } catch {
    return '';
  }
}

export function saveOpsEndpoint(rawUrl: string): string {
  const cleaned = normalizeEndpoint(rawUrl);
  try {
    if (typeof window !== 'undefined') {
      if (cleaned) {
        window.localStorage.setItem(OPS_ENDPOINT_STORAGE_KEY, cleaned);
      } else {
        window.localStorage.removeItem(OPS_ENDPOINT_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

function getOrCreateAnonUserId(): string {
  try {
    if (typeof window !== 'undefined') {
      const existing = window.localStorage.getItem(ANON_UID_STORAGE_KEY);
      if (existing && existing.trim()) return existing.trim();
      const created = generateId('u');
      window.localStorage.setItem(ANON_UID_STORAGE_KEY, created);
      return created;
    }
  } catch {
    // Fallback
  }
  return generateId('u');
}

function getOrCreateSessionId(): string {
  try {
    if (typeof window !== 'undefined') {
      const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
      if (existing && existing.trim()) return existing.trim();
      const created = generateId('s');
      window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, created);
      return created;
    }
  } catch {
    // Fallback
  }
  return generateId('s');
}

function getViewportMetrics(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 390, h: 844 };
  try {
    const frame = document.querySelector<HTMLElement>('[data-testid="desktop-device-frame"]');
    if (frame) {
      const rect = frame.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        return { w: Math.round(rect.width), h: Math.round(rect.height) };
      }
    }
  } catch {
    // Fallback to window size
  }
  return { w: window.innerWidth || 390, h: window.innerHeight || 844 };
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(0, Math.min(1, n)) * 10_000) / 10_000;
}

function extractElementMeta(target: EventTarget | null): { testId?: string; label?: string } {
  if (!(target instanceof Element)) return {};
  try {
    const interactive =
      target.closest('button, a, [role="button"], [data-testid], input, select') ?? target;
    const testId =
      interactive.getAttribute('data-testid') ??
      target.closest('[data-testid]')?.getAttribute('data-testid') ??
      undefined;
    const aria = interactive.getAttribute('aria-label') ?? interactive.getAttribute('title');
    const rawText = aria || (interactive instanceof HTMLElement ? interactive.innerText : '') || '';
    const cleaned = rawText.replace(/\s+/g, ' ').trim();
    const label = cleaned ? cleaned.slice(0, 48) : undefined;
    return { testId: testId || undefined, label };
  } catch {
    return {};
  }
}

function contextEquals(a: TelemetryContext, b: TelemetryContext): boolean {
  return (
    a.screen === b.screen &&
    (a.bookId ?? null) === (b.bookId ?? null) &&
    (a.chapter ?? null) === (b.chapter ?? null) &&
    (a.verse ?? null) === (b.verse ?? null) &&
    (a.sourceId ?? null) === (b.sourceId ?? null) &&
    (a.journeyStep ?? null) === (b.journeyStep ?? null)
  );
}

class TelemetryClient {
  private readonly app: TelemetryAppId;
  private anonUserId = '';
  private sessionId = '';
  private queue: TelemetryEvent[] = [];
  private recentBuffer: TelemetryEvent[] = [];
  private context: TelemetryContext = { screen: 'landing' };
  private activeStartMs = 0;
  private isPaused = false;
  private initializedCount = 0;
  private flushTimer: number | null = null;
  private lastPointerDown: { x: number; y: number; ts: number } | null = null;

  constructor(app: TelemetryAppId) {
    this.app = app;
  }

  public init(): void {
    if (typeof window === 'undefined') return;
    this.initializedCount += 1;
    if (this.initializedCount > 1) return;

    this.anonUserId = getOrCreateAnonUserId();
    this.sessionId = getOrCreateSessionId();
    this.isPaused = typeof document !== 'undefined' ? document.hidden : false;
    this.activeStartMs = this.isPaused ? 0 : Date.now();

    // Resolve query param once on boot
    resolveOpsEndpoint();

    window.addEventListener('pointerdown', this.handlePointerDown, { capture: true, passive: true });
    window.addEventListener('click', this.handleClick, { capture: true, passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);
    window.addEventListener('beforeunload', this.handlePageHide);

    this.flushTimer = window.setInterval(() => {
      this.commitDwellSlice();
      void this.flush('fetch');
    }, FLUSH_INTERVAL_MS);

    this.enqueue({
      type: 'page_view',
      screen: this.context.screen,
      ts: Date.now(),
    });
  }

  public destroy(): void {
    if (typeof window === 'undefined' || this.initializedCount === 0) return;
    this.initializedCount -= 1;
    if (this.initializedCount > 0) return;

    this.commitDwellSlice();
    this.flush('beacon');

    window.removeEventListener('pointerdown', this.handlePointerDown, { capture: true });
    window.removeEventListener('click', this.handleClick, { capture: true });
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    window.removeEventListener('beforeunload', this.handlePageHide);

    if (this.flushTimer !== null) {
      window.clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  public getIdentity(): { app: TelemetryAppId; anonUserId: string; sessionId: string } {
    if (!this.anonUserId) this.anonUserId = getOrCreateAnonUserId();
    if (!this.sessionId) this.sessionId = getOrCreateSessionId();
    return {
      app: this.app,
      anonUserId: this.anonUserId,
      sessionId: this.sessionId,
    };
  }

  public getOpsEndpoint(): string {
    return resolveOpsEndpoint();
  }

  public setOpsEndpoint(url: string): string {
    const saved = saveOpsEndpoint(url);
    if (saved && this.queue.length > 0) {
      void this.flush('fetch');
    }
    return saved;
  }

  public getContext(): TelemetryContext {
    return { ...this.context };
  }

  public setContext(next: TelemetryContext): void {
    if (contextEquals(this.context, next)) return;

    const prevScreen = this.context.screen;
    this.commitDwellSlice();
    this.context = { ...next };

    if (!this.isPaused) {
      this.activeStartMs = Date.now();
    }

    if (next.screen !== prevScreen) {
      this.enqueue({
        type: 'page_view',
        screen: next.screen,
        bookId: next.bookId ?? undefined,
        chapter: next.chapter ?? undefined,
        verse: next.verse ?? undefined,
        sourceId: next.sourceId ?? undefined,
        journeyStep: next.journeyStep ?? undefined,
        ts: Date.now(),
      });
    }
  }

  public trackScrollOpen(bookId: string, chapter?: number): void {
    this.enqueue({
      type: 'scroll_open',
      screen: this.context.screen,
      bookId,
      chapter,
      ts: Date.now(),
    });
  }

  public trackVerseOpen(bookId: string, chapter: number, verse: number): void {
    this.enqueue({
      type: 'verse_open',
      screen: this.context.screen,
      bookId,
      chapter,
      verse,
      ts: Date.now(),
    });
  }

  public trackCodexOpen(sourceId: string): void {
    this.enqueue({
      type: 'codex_open',
      screen: this.context.screen,
      sourceId,
      ts: Date.now(),
    });
  }

  public trackJourneyStep(step: number, label?: string): void {
    this.enqueue({
      type: 'journey_step',
      screen: this.context.screen,
      journeyStep: step,
      label: label ? label.slice(0, 64) : undefined,
      ts: Date.now(),
    });
  }

  public trackSearch(query: string): void {
    const cleaned = query.trim().slice(0, 80);
    if (!cleaned) return;
    this.enqueue({
      type: 'search',
      screen: this.context.screen,
      query: cleaned,
      label: cleaned,
      ts: Date.now(),
    });
  }

  public getBufferedEvents(): TelemetryEvent[] {
    return [...this.recentBuffer];
  }

  public async flush(mode: 'fetch' | 'beacon' = 'fetch'): Promise<void> {
    if (this.queue.length === 0) return;
    const endpoint = resolveOpsEndpoint();
    if (!endpoint) return;

    const batch = this.queue.splice(0, this.queue.length);
    const { anonUserId, sessionId } = this.getIdentity();
    const payload: TelemetryPayload = {
      app: this.app,
      anonUserId,
      sessionId,
      viewport: getViewportMetrics(),
      events: batch,
    };

    const url = `${endpoint}/api/telemetry`;
    const body = JSON.stringify(payload);

    if (mode === 'beacon' && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const ok = navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
        if (ok) return;
      } catch {
        // Fall back to keepalive fetch
      }
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      });
      if (!response.ok) {
        this.requeue(batch);
      }
    } catch {
      // Quietly re-queue up to cap; never throw or spam console
      this.requeue(batch);
    }
  }

  private requeue(batch: TelemetryEvent[]): void {
    if (batch.length === 0) return;
    const combined = [...batch, ...this.queue];
    this.queue = combined.slice(-MAX_QUEUE_SIZE);
  }

  private enqueue(event: TelemetryEvent): void {
    this.queue.push(event);
    if (this.queue.length > MAX_QUEUE_SIZE) {
      this.queue.splice(0, this.queue.length - MAX_QUEUE_SIZE);
    }

    this.recentBuffer.push(event);
    if (this.recentBuffer.length > 60) {
      this.recentBuffer.splice(0, this.recentBuffer.length - 60);
    }

    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(LOCAL_DEV_INSPECT_KEY, JSON.stringify(this.recentBuffer.slice(-25)));
      }
    } catch {
      // Ignore storage errors
    }
  }

  private commitDwellSlice(): void {
    if (this.isPaused || this.activeStartMs <= 0) return;
    const now = Date.now();
    const durationMs = now - this.activeStartMs;
    this.activeStartMs = now;
    if (durationMs < MIN_DWELL_MS) return;

    this.enqueue({
      type: 'dwell',
      screen: this.context.screen,
      durationMs: Math.min(durationMs, 30 * 60_000),
      bookId: this.context.bookId ?? undefined,
      chapter: this.context.chapter ?? undefined,
      verse: this.context.verse ?? undefined,
      sourceId: this.context.sourceId ?? undefined,
      journeyStep: this.context.journeyStep ?? undefined,
      ts: now,
    });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.lastPointerDown = { x: e.clientX, y: e.clientY, ts: Date.now() };
  };

  private handleClick = (e: MouseEvent): void => {
    if (e.target instanceof Element && e.target.closest('[data-feedback-ignore="true"]')) {
      return;
    }

    // Filter out drag-end clicks (>14px travel) while preserving keyboard clicks (detail === 0)
    if (e.detail !== 0 && this.lastPointerDown) {
      const dx = e.clientX - this.lastPointerDown.x;
      const dy = e.clientY - this.lastPointerDown.y;
      if (dx * dx + dy * dy > 14 * 14) {
        return;
      }
    }

    let nx = 0.5;
    let ny = 0.5;
    try {
      const frame =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>('[data-testid="desktop-device-frame"]')
          : null;
      if (frame) {
        const rect = frame.getBoundingClientRect();
        nx = clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
        ny = clamp01((e.clientY - rect.top) / Math.max(1, rect.height));
      } else if (e.detail === 0 && e.target instanceof Element) {
        const rect = e.target.getBoundingClientRect();
        nx = clamp01((rect.left + rect.width / 2) / Math.max(1, window.innerWidth));
        ny = clamp01((rect.top + rect.height / 2) / Math.max(1, window.innerHeight));
      } else {
        nx = clamp01(e.clientX / Math.max(1, window.innerWidth));
        ny = clamp01(e.clientY / Math.max(1, window.innerHeight));
      }
    } catch {
      nx = 0.5;
      ny = 0.5;
    }

    const meta = extractElementMeta(e.target);

    this.enqueue({
      type: 'click',
      screen: this.context.screen,
      nx,
      ny,
      bookId: this.context.bookId ?? undefined,
      chapter: this.context.chapter ?? undefined,
      verse: this.context.verse ?? undefined,
      sourceId: this.context.sourceId ?? undefined,
      journeyStep: this.context.journeyStep ?? undefined,
      testId: meta.testId,
      label: meta.label,
      ts: Date.now(),
    });
  };

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.commitDwellSlice();
      this.isPaused = true;
      void this.flush('beacon');
    } else {
      this.isPaused = false;
      this.activeStartMs = Date.now();
    }
  };

  private handlePageHide = (): void => {
    this.commitDwellSlice();
    void this.flush('beacon');
  };
}

export const telemetry = new TelemetryClient('mobile');

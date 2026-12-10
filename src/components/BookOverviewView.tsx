import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BookAnalysis, Manuscript, ManuscriptTradition } from '../types/bible';
import { getBookBindingPalette, toRomanNumeral } from '../constants/bookBindings';
import { getCollectionForManuscript, getTraditionColor, getTraditionLabel } from '../constants/traditions';
import { buildGoldFoilSvgString, getBookHologram } from '../data/holograms';
import {
  formatFriendlyAssumptionLevel,
  getBookReadableOverview,
} from '../data/bookOverviews';
import { EXACT_FOLIO_HIGHLIGHTS, VERSE_PROVENANCES } from '../data/sharedData';
import { assetUrl } from '../utils/assetUrl';
import { getModalPortalRoot } from '../utils/portalRoot';
import { MobileBookFlowDiagram } from './MobileBookFlowDiagram';
import '../styles/archivalTokens.css';
import '../styles/bookOverview.css';

const SUPERSCRIPT_MAP: Record<string, string> = {
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ',
  h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ',
  o: 'ᵒ', p: 'ᵖ', q: 'ᵠ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ',
  v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ',
  J: 'ᴶ', K: 'ᴷ', L: 'ᴸ', M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ',
  R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
};

function formatSuperscripts(text: string): string {
  return text.replace(/\^([a-zA-Z])(?![a-zA-Z])/g, (_, ch) => SUPERSCRIPT_MAP[ch] ?? `^${ch}`);
}

export interface BookOverviewViewProps {
  book: BookAnalysis;
  manuscriptsById: Map<string, Manuscript>;
  onBackToShelf: () => void;
  onReadBook: (chapter?: number, verse?: number) => void;
  onInspectSource: (sourceId: string) => void;
  onInspectTradition: (tradition: ManuscriptTradition) => void;
}

export const BookOverviewView: React.FC<BookOverviewViewProps> = ({
  book,
  manuscriptsById,
  onBackToShelf,
  onReadBook,
  onInspectSource,
  onInspectTradition,
}) => {
  const [lightboxMsId, setLightboxMsId] = useState<string | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  useEffect(() => {
    setLightboxMsId(null);
    setLightboxZoomed(false);
  }, [book.id]);

  // Escape dismissal: inner plate lightbox first, then overview -> shelf when no higher modal is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxMsId) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (lightboxZoomed) {
          setLightboxZoomed(false);
        } else {
          setLightboxMsId(null);
        }
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }
      e.preventDefault();
      onBackToShelf();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxMsId, lightboxZoomed, onBackToShelf]);

  const palette = useMemo(() => getBookBindingPalette(book), [book]);
  const readableOverview = useMemo(() => getBookReadableOverview(book.id), [book.id]);
  const friendlyStability = useMemo(
    () => formatFriendlyAssumptionLevel(book.textualAssumptionsSummary.assumptionLevel),
    [book.textualAssumptionsSummary.assumptionLevel]
  );
  const oldestMs = manuscriptsById.get(book.oldestSourceManuscriptId) ?? null;

  const goldEmblemSvg = useMemo(() => {
    const holo = getBookHologram(book.id);
    return holo ? buildGoldFoilSvgString(holo, 'overview-folio') : null;
  }, [book.id]);

  const witnessPlates = useMemo(() => {
    const witnesses = book.manuscriptIds
      .map((id) => manuscriptsById.get(id))
      .filter((ms): ms is Manuscript => Boolean(ms));
    const withImages = witnesses.filter((m) => Boolean(m.imagePath));
    const withoutImages = witnesses.filter((m) => !m.imagePath);
    return [...withImages, ...withoutImages].slice(0, 10);
  }, [book.manuscriptIds, manuscriptsById]);

  const lightboxMs = lightboxMsId ? manuscriptsById.get(lightboxMsId) ?? null : null;

  // Chapter metadata: spotlight verses + pre-350 CE / DSS witnesses
  const chapterBadges = useMemo(() => {
    const spotlightChapterFirstVerse = new Map<number, number>();
    const prefix = `${book.id}:`;

    for (const hl of EXACT_FOLIO_HIGHLIGHTS) {
      for (const vk of hl.verseKeys) {
        if (!vk.startsWith(prefix)) continue;
        const [, chStr, vStr] = vk.split(':');
        const ch = Number(chStr);
        const v = Number(vStr);
        if (Number.isFinite(ch) && Number.isFinite(v) && !spotlightChapterFirstVerse.has(ch)) {
          spotlightChapterFirstVerse.set(ch, v);
        }
      }
    }

    for (const vp of VERSE_PROVENANCES) {
      if (vp.bookId !== book.id) continue;
      if (!spotlightChapterFirstVerse.has(vp.chapter)) {
        spotlightChapterFirstVerse.set(vp.chapter, vp.verse);
      }
    }

    const ancientChapters = new Set<number>();
    const chapterOldestMap = new Map<number, BookAnalysis['chapterOldestAges'][number]>();
    for (const item of book.chapterOldestAges) {
      chapterOldestMap.set(item.chapter, item);
      if (
        item.tradition === 'pre_dss_hebrew' ||
        item.tradition === 'dead_sea_scrolls' ||
        item.tradition === 'nt_papyri' ||
        item.ageYears2026 >= 1675
      ) {
        ancientChapters.add(item.chapter);
      }
    }

    return { spotlightChapterFirstVerse, ancientChapters, chapterOldestMap };
  }, [book.chapterOldestAges, book.id]);

  const hasScholarDetails = Boolean(
    readableOverview?.sourceVariance ||
      readableOverview?.whatWeLearn ||
      book.textualAssumptionsSummary.summary ||
      book.textualAssumptionsSummary.keyExamples.length > 0
  );

  const folioStyle = {
    '--bo-leather': palette.leather,
    '--bo-leather-dark': palette.leatherDark,
    '--bo-leather-hi': palette.leatherHighlight,
    '--bo-gold': palette.gold,
    '--bo-gold-bright': palette.goldBright,
    '--bo-headband': palette.headband,
  } as React.CSSProperties;

  const lightboxModal =
    lightboxMs && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="bo-lightbox-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${lightboxMs.name} manuscript plate`}
            data-testid="overview-plate-lightbox"
            onClick={() => {
              setLightboxMsId(null);
              setLightboxZoomed(false);
            }}
          >
            <div className="bo-lightbox-panel" onClick={(e) => e.stopPropagation()}>
              <div className="bo-lightbox-head">
                <div className="bo-lightbox-title-block">
                  <div className="bo-lightbox-eyebrow">
                    <span style={{ color: getTraditionColor(lightboxMs.tradition) }}>
                      {getTraditionLabel(lightboxMs.tradition)}
                    </span>
                    <span>·</span>
                    <span className="archival-siglum">{lightboxMs.siglum}</span>
                  </div>
                  <h3 className="font-serif bo-lightbox-title">{lightboxMs.name}</h3>
                  <div className="bo-lightbox-meta font-mono">
                    {lightboxMs.dateDisplay} · ~{Math.round(lightboxMs.ageYears2026).toLocaleString()} yrs ·{' '}
                    {lightboxMs.language}
                  </div>
                </div>
                <button
                  type="button"
                  className="bo-lightbox-close"
                  onClick={() => {
                    setLightboxMsId(null);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Close plate preview"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="bo-lightbox-media">
                {lightboxMs.imagePath ? (
                  <div
                    className={`bo-lightbox-img-wrap ${lightboxZoomed ? 'is-zoomed' : ''}`}
                    onClick={() => setLightboxZoomed((prev) => !prev)}
                    title={lightboxZoomed ? 'Tap to fit' : 'Tap to zoom'}
                  >
                    <img
                      src={assetUrl(lightboxMs.imagePath)}
                      alt={`${lightboxMs.name} (${lightboxMs.siglum})`}
                      className="bo-lightbox-img"
                    />
                    <span className="bo-lightbox-zoom-pill">
                      {lightboxZoomed ? <ZoomOut size={13} /> : <ZoomIn size={13} />}
                      <span>{lightboxZoomed ? 'Fit' : 'Zoom'}</span>
                    </span>
                  </div>
                ) : (
                  <div className="bo-lightbox-placeholder">
                    <span className="archival-siglum">{lightboxMs.siglum}</span>
                    <span className="font-serif" style={{ fontSize: '1.15rem', fontWeight: 600 }}>
                      {lightboxMs.name}
                    </span>
                    <span className="font-mono" style={{ fontSize: '0.78rem', opacity: 0.78 }}>
                      {lightboxMs.dateDisplay} · {lightboxMs.repository}
                    </span>
                  </div>
                )}
              </div>

              {lightboxMs.significance && (
                <p className="bo-lightbox-desc">{lightboxMs.significance}</p>
              )}

              <div className="bo-lightbox-footer">
                <span className="bo-lightbox-repo">{lightboxMs.repository}</span>
                <button
                  type="button"
                  className="archival-btn archival-btn-primary"
                  onClick={() => {
                    const targetId = lightboxMs.id;
                    setLightboxMsId(null);
                    setLightboxZoomed(false);
                    onInspectSource(targetId);
                  }}
                  data-testid="overview-lightbox-inspect-btn"
                >
                  <span>About this source</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>,
          getModalPortalRoot()
        )
      : null;

  return (
    <section
      className="bo-root"
      style={folioStyle}
      aria-label={`${book.name} Source Overview`}
      data-testid="book-overview-view"
    >
      {/* Sticky Archival Folio Sub-Header */}
      <header className="bo-subheader" data-testid="overview-subheader">
        <button
          type="button"
          className="bo-back-btn"
          onClick={onBackToShelf}
          data-testid="overview-back-btn"
          aria-label="Back to 66-book shelf"
        >
          <ArrowLeft size={15} />
          <span>Canon</span>
        </button>

        <div className="bo-subheader-center">
          <span className="bo-subheader-book font-serif">
            #{book.order} · {book.name}
          </span>
          <span className="bo-subheader-meta">
            {book.testament} · {book.category}
          </span>
        </div>

        <button
          type="button"
          className="bo-read-cta"
          onClick={() => onReadBook(1)}
          data-testid="overview-read-btn"
        >
          <BookOpen size={14} />
          <span>Read {book.abbreviation} →</span>
        </button>
      </header>

      {/* Main Warm Parchment Open-Folio Body */}
      <div className="bo-folio-scroll">
        <div className="bo-folio-card">
          <div className="bo-folio-binding-bar" aria-hidden="true">
            <span className="bo-folio-binding-band" />
          </div>

          {/* Section 1: Above-the-Fold Hero */}
          <div className="bo-hero" data-tour="overview-hero">
            <div className="bo-hero-top">
              <div className="bo-spine-crest" title={`Volume ${toRomanNumeral(book.order)}`}>
                {goldEmblemSvg ? (
                  <div
                    className="bo-gold-emblem"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: goldEmblemSvg }}
                  />
                ) : (
                  <span className="bo-spine-roman font-serif">
                    {toRomanNumeral(book.order)}
                  </span>
                )}
              </div>

              <div className="bo-hero-headings">
                <div className="archival-eyebrow">
                  Book {book.order} of 66 · {book.testament === 'OT' ? 'Old Testament' : 'New Testament'}
                </div>
                <h1 className="bo-book-title">{book.name}</h1>
                <div className="bo-hero-chips">
                  {readableOverview?.estimatedWritten && (
                    <span className="bo-meta-pill">{readableOverview.estimatedWritten}</span>
                  )}
                  {readableOverview?.literaryType && (
                    <span className="bo-literary-pill">{readableOverview.literaryType}</span>
                  )}
                </div>
              </div>
            </div>

            {/* 2-Stat Strip */}
            <div className="bo-stat-strip">
              <div className="bo-stat-card">
                <div className="archival-eyebrow">Oldest Witness</div>
                <div className="bo-stat-val font-serif">
                  ~{Math.round(book.oldestSourceAgeYears).toLocaleString()} yrs
                </div>
                <div className="bo-stat-sub">
                  {book.oldestSourceDateDisplay}
                  {oldestMs && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        className="bo-inline-link"
                        onClick={() => setLightboxMsId(oldestMs.id)}
                      >
                        {oldestMs.siglum}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="bo-stat-card">
                <div className="archival-eyebrow">Text Stability</div>
                <div className="bo-stat-val font-serif">{friendlyStability.label}</div>
                <div className="bo-stat-sub">
                  {book.chapterCount} {book.chapterCount === 1 ? 'ch' : 'chs'} ·{' '}
                  {book.verseCount.toLocaleString()} vv · {book.manuscriptIds.length} witnesses
                </div>
              </div>
            </div>

            {/* Plain-English Overview (P4: only render when verified content exists) */}
            {readableOverview?.aboutTheBook && (
              <p className="bo-about-prose" data-testid="overview-about-text">
                {readableOverview.aboutTheBook}
              </p>
            )}

            {/* Collapsed Scholar & Manuscript Notes (P4 Layered Depth) */}
            {hasScholarDetails && (
              <details className="bo-scholar-notes" data-testid="overview-scholar-notes">
                <summary className="bo-scholar-summary">
                  Scholar &amp; Manuscript Notes
                </summary>
                <div className="bo-scholar-body">
                  {readableOverview?.sourceVariance && (
                    <div>
                      <div className="archival-eyebrow" style={{ marginBottom: 4 }}>
                        How Ancient Copies Compare
                      </div>
                      <p>{readableOverview.sourceVariance}</p>
                    </div>
                  )}
                  {readableOverview?.whatWeLearn && (
                    <div>
                      <div className="archival-eyebrow" style={{ marginBottom: 4 }}>
                        What We Learn
                      </div>
                      <p>{readableOverview.whatWeLearn}</p>
                    </div>
                  )}
                  {book.textualAssumptionsSummary.summary && (
                    <div className="bo-scholar-tech">
                      <div className="archival-eyebrow" style={{ marginBottom: 4 }}>
                        Technical Summary ({book.textualAssumptionsSummary.totalVariantNotesEstimate} variant notes)
                      </div>
                      <p className="font-mono" style={{ fontSize: '0.76rem' }}>
                        {book.textualAssumptionsSummary.summary}
                      </p>
                    </div>
                  )}
                  {book.textualAssumptionsSummary.keyExamples.length > 0 && (
                    <ul className="bo-scholar-examples">
                      {book.textualAssumptionsSummary.keyExamples.slice(0, 4).map((ex, i) => (
                        <li key={i}>{ex}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            )}
          </div>

          {/* Section 2: Interactive 4-Stage Source-to-Book Contribution Flow */}
          <section className="bo-section" aria-labelledby="bo-flow-heading">
            <div className="bo-section-head">
              <h2 id="bo-flow-heading" className="bo-section-title font-serif">
                How Different Sources Contributed to {book.name}
              </h2>
              <p className="bo-section-sub">
                Follow the four-stage path from surviving ancient scrolls and codices to modern English Bibles.
              </p>
            </div>

            <MobileBookFlowDiagram
              book={book}
              manuscriptsById={manuscriptsById}
              onSelectManuscript={onInspectSource}
            />

            {/* Historical Witness Plates Strip */}
            {witnessPlates.length > 0 && (
              <div className="bo-plates-wrap">
                <div className="bo-plates-head">
                  <span className="archival-eyebrow">
                    Historical Witness Plates ({witnessPlates.length})
                  </span>
                  <span className="bo-plates-hint">Tap plate to inspect</span>
                </div>
                <div className="bo-plates-strip">
                  {witnessPlates.map((ms) => {
                    const col = getCollectionForManuscript(ms.id);
                    const tradColor = getTraditionColor(ms.tradition);
                    return (
                      <button
                        key={ms.id}
                        type="button"
                        className="bo-plate-card"
                        onClick={() => setLightboxMsId(ms.id)}
                        data-testid={`overview-plate-${ms.id}`}
                      >
                        {ms.imagePath ? (
                          <img
                            src={assetUrl(ms.imagePath)}
                            alt={`${ms.name} (${ms.siglum})`}
                            className="bo-plate-thumb"
                            loading="lazy"
                          />
                        ) : (
                          <div className="bo-plate-placeholder">
                            <span className="archival-siglum">{ms.siglum}</span>
                            <span className="font-mono" style={{ fontSize: '0.68rem' }}>
                              {ms.dateDisplay}
                            </span>
                          </div>
                        )}
                        <div className="bo-plate-body">
                          <div className="bo-plate-trad" style={{ color: tradColor }}>
                            <span>{getTraditionLabel(ms.tradition)}</span>
                            <ExternalLink size={10} />
                          </div>
                          <div className="bo-plate-name font-serif">{ms.name}</div>
                          <div className="bo-plate-meta font-mono">
                            {ms.siglum} · {ms.dateDisplay}
                          </div>
                          {col && <span className="bo-plate-col">{col.shortLabel}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Paired Source Basis & Surviving Witness Coverage */}
          <section className="bo-section bo-breakdown-grid" aria-label="Source basis and coverage">
            <div className="bo-panel">
              <h3 className="bo-panel-title font-serif">Translation Source Basis</h3>
              <p className="bo-panel-sub">
                Share of manuscript families underlying modern critical translations of {book.name}.
              </p>

              <div className="archival-breakdown-bar" style={{ margin: '12px 0' }}>
                {book.sourcePercentages.map((item) => (
                  <div
                    key={item.key}
                    className="archival-breakdown-segment"
                    style={{
                      width: `${item.percentage}%`,
                      backgroundColor: getTraditionColor(item.tradition),
                    }}
                    title={`${item.label}: ${item.percentage}%`}
                  />
                ))}
              </div>

              <div className="bo-breakdown-list">
                {book.sourcePercentages.map((item) => {
                  const isTrad = item.tradition !== 'editorial_assumption';
                  return (
                    <div key={item.key} className="bo-breakdown-item">
                      <div className="bo-breakdown-row">
                        {isTrad ? (
                          <button
                            type="button"
                            className="bo-trad-btn"
                            onClick={() => onInspectTradition(item.tradition as ManuscriptTradition)}
                          >
                            <span
                              className="archival-legend-swatch"
                              style={{ backgroundColor: getTraditionColor(item.tradition) }}
                            />
                            <span>{formatSuperscripts(item.label)}</span>
                          </button>
                        ) : (
                          <span className="bo-trad-static">
                            <span
                              className="archival-legend-swatch"
                              style={{ backgroundColor: getTraditionColor(item.tradition) }}
                            />
                            <span>{formatSuperscripts(item.label)}</span>
                          </span>
                        )}
                        <span className="font-mono bo-pct-val">{item.percentage}%</span>
                      </div>
                      {item.notes && (
                        <div className="bo-breakdown-note">{formatSuperscripts(item.notes)}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bo-panel">
              <h3 className="bo-panel-title font-serif">Surviving Witness Coverage</h3>
              <p className="bo-panel-sub">
                Original languages and percentage of chapters preserved independently by each tradition.
              </p>

              {book.languages.length > 0 && (
                <div className="bo-lang-pills">
                  {book.languages.map((lang) => (
                    <span key={lang.language} className="bo-lang-pill">
                      <span>{lang.language}</span>
                      <strong className="font-mono">{lang.percentage}%</strong>
                    </span>
                  ))}
                </div>
              )}

              {book.witnessCoveragePercentages.length > 0 && (
                <div className="bo-coverage-list">
                  {book.witnessCoveragePercentages.map((cov) => {
                    const color = getTraditionColor(cov.tradition);
                    return (
                      <div key={cov.key} className="bo-coverage-item">
                        <div className="bo-breakdown-row">
                          <button
                            type="button"
                            className="bo-trad-btn"
                            onClick={() => onInspectTradition(cov.tradition)}
                          >
                            <span
                              className="archival-legend-swatch"
                              style={{ backgroundColor: color }}
                            />
                            <span>{formatSuperscripts(cov.label)}</span>
                          </button>
                          <span className="font-mono bo-pct-val">{cov.percentage}%</span>
                        </div>
                        <div className="bo-cov-track">
                          <div
                            className="bo-cov-fill"
                            style={{ width: `${Math.min(100, Math.max(0, cov.percentage))}%`, backgroundColor: color }}
                          />
                        </div>
                        {cov.description && (
                          <div className="bo-breakdown-note">
                            {formatSuperscripts(cov.description)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Section 4: Jump to Chapter */}
          <section className="bo-section" aria-labelledby="bo-chapters-heading">
            <div className="bo-chapters-head">
              <div>
                <h2 id="bo-chapters-heading" className="bo-section-title font-serif">
                  Jump to Chapter ({book.chapterCount})
                </h2>
                <p className="bo-section-sub">
                  Start at Chapter 1 or open any chapter directly in the parchment scroll reader.
                </p>
              </div>
            </div>

            <div className="bo-chapter-grid" role="list" aria-label={`Chapters in ${book.name}`}>
              {Array.from({ length: book.chapterCount }, (_, idx) => idx + 1).map((ch) => {
                const spotlightVerse = chapterBadges.spotlightChapterFirstVerse.get(ch);
                const hasAncient = chapterBadges.ancientChapters.has(ch);
                const chMeta = chapterBadges.chapterOldestMap.get(ch);
                const titleHint = chMeta
                  ? `Ch. ${ch} · Oldest: ${chMeta.oldestManuscriptSiglum} (${chMeta.dateDisplay})`
                  : `Read ${book.name} Chapter ${ch}`;

                return (
                  <button
                    key={ch}
                    type="button"
                    role="listitem"
                    className={`bo-ch-pill ${spotlightVerse !== undefined ? 'has-spotlight' : ''}`}
                    data-testid={`overview-ch-${ch}`}
                    title={titleHint}
                    onClick={() => onReadBook(ch, spotlightVerse)}
                  >
                    <span className="font-mono bo-ch-num">{ch}</span>
                    {spotlightVerse !== undefined && (
                      <span className="bo-ch-star" aria-label="Curated study" title="Curated verse study">
                        ✦
                      </span>
                    )}
                    {hasAncient && (
                      <span
                        className="bo-ch-ancient-dot"
                        aria-label="Early DSS or papyrus witness"
                        title="Early DSS or papyrus witness"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="bo-chapter-legend">
              <span>
                <span className="bo-ch-star is-inline" aria-hidden="true">✦</span>
                Curated verse study
              </span>
              <span>
                <span className="bo-ch-ancient-dot is-inline" aria-hidden="true" />
                Pre-350 CE / DSS witness
              </span>
            </div>
          </section>

          {/* Bottom Primary CTA */}
          <div className="bo-bottom-cta-panel">
            <div>
              <div className="archival-eyebrow">Ready to Read</div>
              <div className="font-serif bo-bottom-cta-title">
                Open {book.name} in the Scroll Reader
              </div>
            </div>
            <button
              type="button"
              className="bo-read-cta is-large"
              onClick={() => onReadBook(1)}
              data-testid="overview-bottom-read-btn"
            >
              <Sparkles size={15} />
              <span>Read {book.name} →</span>
            </button>
          </div>
        </div>
      </div>

      {lightboxModal}
    </section>
  );
};

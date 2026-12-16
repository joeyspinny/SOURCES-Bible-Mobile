import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  ExternalLink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BookAnalysis, Manuscript, ManuscriptTradition } from '../types/bible';
import { getBookBindingPalette, toRomanNumeral } from '../constants/bookBindings';
import {
  getCollectionForManuscript,
  getTraditionColor,
  getTraditionLabel,
} from '../constants/traditions';
import { buildGoldFoilSvgString, getBookHologram } from '../data/holograms';
import {
  formatFriendlyAssumptionLevel,
  getBookReadableOverview,
} from '../data/bookOverviews';
import { EXACT_FOLIO_HIGHLIGHTS, VERSE_PROVENANCES } from '../data/sharedData';
import { assetUrl } from '../utils/assetUrl';
import { getModalPortalRoot } from '../utils/portalRoot';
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

function getShortSiglum(ms: Manuscript): string {
  if (ms.id === 'leningrad-codex') return 'B19ᴬ';
  return formatSuperscripts(ms.siglum.replace(/\s*\([^)]*\)\s*$/, '').trim());
}

function getWitnessTraditionShortName(tradition: ManuscriptTradition): string {
  switch (tradition) {
    case 'masoretic':
      return 'Masoretic';
    case 'dead_sea_scrolls':
      return 'Dead Sea Scrolls';
    case 'septuagint':
      return 'Septuagint';
    case 'pre_dss_hebrew':
      return 'Pre-Qumran Hebrew';
    case 'samaritan_pentateuch':
      return 'Samaritan Torah';
    case 'syriac_peshitta':
      return 'Syriac Peshitta';
    case 'latin_vulgate':
      return 'Latin Vulgate';
    case 'ancient_versions':
      return 'Ancient Versions';
    case 'nt_papyri':
      return 'Early NT Papyri';
    case 'alexandrian_uncials':
      return 'Great Uncials';
    case 'byzantine_western':
      return 'Byzantine & Western';
    default:
      return getTraditionLabel(tradition);
  }
}

const NAMED_CODEX_IDS = new Set([
  'leningrad-codex',
  'aleppo-codex',
  'codex-vaticanus',
  'codex-sinaiticus',
  'codex-alexandrinus',
  'codex-bezae',
  'codex-amiatinus',
  'codex-ambrosianus-syriac',
  'nash-papyrus',
  'ketef-hinnom',
]);

function formatWitnessDisplay(ms: Manuscript, traditionName?: string): string {
  if (NAMED_CODEX_IDS.has(ms.id)) {
    let cleanName = ms.name;
    if (traditionName) {
      const escaped = traditionName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      cleanName = cleanName.replace(new RegExp(`\\s*\\(${escaped}\\)\\s*`, 'i'), ' ').trim();
    }
    return `${cleanName} (${ms.dateDisplay})`;
  }
  return `${getShortSiglum(ms)} (${ms.dateDisplay})`;
}

function formatWitnessPercentage(pct: number): string {
  if (pct <= 0) return '0%';
  if (pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}

export interface ScrollOverviewFolioProps {
  book: BookAnalysis;
  manuscriptsById: Map<string, Manuscript>;
  onReadBook: (chapter?: number, verse?: number) => void;
  onInspectSource?: (sourceId: string) => void;
  onInspectTradition?: (tradition: ManuscriptTradition) => void;
}

export const ScrollOverviewFolio: React.FC<ScrollOverviewFolioProps> = ({
  book,
  manuscriptsById,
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

  // Escape dismissal for Plate Lightbox (capture phase so underlying scroll stays open)
  useEffect(() => {
    if (!lightboxMsId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('.fb-backdrop, .gt-layer')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (lightboxZoomed) {
        setLightboxZoomed(false);
      } else {
        setLightboxMsId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [lightboxMsId, lightboxZoomed]);

  const palette = useMemo(() => getBookBindingPalette(book), [book]);
  const readableOverview = useMemo(() => getBookReadableOverview(book.id), [book.id]);
  const friendlyStability = useMemo(
    () => formatFriendlyAssumptionLevel(book.textualAssumptionsSummary.assumptionLevel),
    [book.textualAssumptionsSummary.assumptionLevel],
  );
  const oldestMs = manuscriptsById.get(book.oldestSourceManuscriptId) ?? null;

  const goldEmblemSvg = useMemo(() => {
    const holo = getBookHologram(book.id);
    return holo ? buildGoldFoilSvgString(holo, 'scroll-folio') : null;
  }, [book.id]);

  // Resolve concise, representative manuscript for each tradition in sourcePercentages
  const witnessRows = useMemo(() => {
    const stage1Manuscripts = book.flowDiagram.nodes
      .filter((n) => n.stage === 1 && Boolean(n.manuscriptId))
      .map((n) => manuscriptsById.get(n.manuscriptId!))
      .filter((ms): ms is Manuscript => Boolean(ms));

    const allBookManuscripts = [
      ...stage1Manuscripts,
      ...book.manuscriptIds
        .map((id) => manuscriptsById.get(id))
        .filter((ms): ms is Manuscript => Boolean(ms)),
    ];

    const findRepresentativeMs = (tradition: ManuscriptTradition): Manuscript | null => {
      const exact = allBookManuscripts.find((m) => m.tradition === tradition);
      if (exact) return exact;
      if (tradition === 'septuagint') {
        return (
          allBookManuscripts.find(
            (m) =>
              m.id === 'codex-vaticanus' ||
              m.id === 'codex-sinaiticus' ||
              m.id === 'codex-alexandrinus',
          ) ?? null
        );
      }
      if (tradition === 'dead_sea_scrolls') {
        return allBookManuscripts.find((m) => m.tradition === 'pre_dss_hebrew') ?? null;
      }
      return null;
    };

    return book.sourcePercentages
      .filter((item) => item.tradition !== 'editorial_assumption')
      .map((item) => {
        const trad = item.tradition as ManuscriptTradition;
        const tradName = getWitnessTraditionShortName(trad);
        const ms = findRepresentativeMs(trad);
        return {
          key: item.key,
          tradition: trad,
          traditionName: tradName,
          percentage: item.percentage,
          percentageText: formatWitnessPercentage(item.percentage),
          color: getTraditionColor(trad),
          ms,
          detailText: ms ? formatWitnessDisplay(ms, tradName) : formatSuperscripts(item.label),
        };
      });
  }, [book.flowDiagram.nodes, book.manuscriptIds, book.sourcePercentages, manuscriptsById]);

  const criticalTextNode = useMemo(
    () => book.flowDiagram.nodes.find((n) => n.stage === 2 && !n.isAssumption) ?? null,
    [book.flowDiagram.nodes],
  );

  const translationLineagePills = useMemo(() => {
    const stage3Nodes = book.flowDiagram.nodes.filter((n) => n.stage === 3);
    const pills: string[] = [];
    for (const node of stage3Nodes) {
      const raw = formatSuperscripts(node.label).trim();
      if (!raw) continue;
      if (/tyndale/i.test(raw) && /kjv/i.test(raw)) {
        pills.push('Tyndale / KJV 1611');
      } else if (/asv/i.test(raw) && /rsv/i.test(raw)) {
        pills.push('ASV / RSV');
      } else {
        pills.push(raw);
      }
    }
    pills.push('Modern English (ESV / BSB / WEB)');
    return pills;
  }, [book.flowDiagram.nodes]);

  const witnessPlates = useMemo(() => {
    const witnesses = book.manuscriptIds
      .map((id) => manuscriptsById.get(id))
      .filter((ms): ms is Manuscript => Boolean(ms));
    const withImages = witnesses.filter((m) => Boolean(m.imagePath));
    const withoutImages = witnesses.filter((m) => !m.imagePath);
    return [...withImages, ...withoutImages].slice(0, 10);
  }, [book.manuscriptIds, manuscriptsById]);

  const lightboxMs = lightboxMsId ? manuscriptsById.get(lightboxMsId) ?? null : null;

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
      book.witnessCoveragePercentages.length > 0 ||
      book.textualAssumptionsSummary.keyExamples.length > 0,
  );

  const folioStyle = {
    '--sf-leather': palette.leather,
    '--sf-leather-dark': palette.leatherDark,
    '--sf-leather-hi': palette.leatherHighlight,
    '--sf-gold': palette.gold,
    '--sf-gold-bright': palette.goldBright,
  } as React.CSSProperties;

  const handleInspectRow = (tradition: ManuscriptTradition, ms: Manuscript | null) => {
    if (tradition === 'septuagint' && ms && ms.tradition !== 'septuagint') {
      if (onInspectTradition) {
        onInspectTradition('septuagint');
        return;
      }
    }
    if (ms && onInspectSource) {
      onInspectSource(ms.id);
      return;
    }
    onInspectTradition?.(tradition);
  };

  const lightboxModal =
    lightboxMs && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="sf-lightbox-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${lightboxMs.name} manuscript plate`}
            data-testid="overview-plate-lightbox"
            onClick={() => {
              setLightboxMsId(null);
              setLightboxZoomed(false);
            }}
          >
            <div className="sf-lightbox-panel" onClick={(e) => e.stopPropagation()}>
              <div className="sf-lightbox-head">
                <div className="sf-lightbox-title-block">
                  <div className="sf-lightbox-eyebrow">
                    <span style={{ color: getTraditionColor(lightboxMs.tradition) }}>
                      {getTraditionLabel(lightboxMs.tradition)}
                    </span>
                    <span>·</span>
                    <span className="archival-siglum">{formatSuperscripts(lightboxMs.siglum)}</span>
                  </div>
                  <h3 className="font-serif sf-lightbox-title">{lightboxMs.name}</h3>
                  <div className="sf-lightbox-meta font-mono">
                    {lightboxMs.dateDisplay} · ~{Math.round(lightboxMs.ageYears2026).toLocaleString()} yrs ·{' '}
                    {lightboxMs.language}
                  </div>
                </div>
                <button
                  type="button"
                  className="sf-lightbox-close"
                  onClick={() => {
                    setLightboxMsId(null);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Close plate preview"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="sf-lightbox-media">
                {lightboxMs.imagePath ? (
                  <div
                    className={`sf-lightbox-img-wrap ${lightboxZoomed ? 'is-zoomed' : ''}`}
                    onClick={() => setLightboxZoomed((prev) => !prev)}
                    title={lightboxZoomed ? 'Tap to fit' : 'Tap to zoom'}
                  >
                    <img
                      src={assetUrl(lightboxMs.imagePath)}
                      alt={`${lightboxMs.name} (${lightboxMs.siglum})`}
                      className="sf-lightbox-img"
                    />
                    <span className="sf-lightbox-zoom-pill">
                      {lightboxZoomed ? <ZoomOut size={13} /> : <ZoomIn size={13} />}
                      <span>{lightboxZoomed ? 'Fit' : 'Zoom'}</span>
                    </span>
                  </div>
                ) : (
                  <div className="sf-lightbox-placeholder">
                    <span className="archival-siglum">{formatSuperscripts(lightboxMs.siglum)}</span>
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
                <p className="sf-lightbox-desc">{lightboxMs.significance}</p>
              )}

              <div className="sf-lightbox-footer">
                <span className="sf-lightbox-repo">{lightboxMs.repository}</span>
                {onInspectSource && (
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
                    <span>Inspect Source</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>,
          getModalPortalRoot(),
        )
      : null;

  return (
    <div
      className="sf-folio"
      style={folioStyle}
      data-testid="scroll-overview-folio"
    >
      {/* Section 1: Illuminated Title & Plain-English Origin (Above the Fold) */}
      <header className="sf-hero" data-tour="overview-hero">
        <div className="sf-hero-top">
          <div className="sf-emblem-crest" title={`Volume ${toRomanNumeral(book.order)}`}>
            {goldEmblemSvg ? (
              <div
                className="sf-gold-emblem"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: goldEmblemSvg }}
              />
            ) : (
              <span className="sf-spine-roman font-serif">{toRomanNumeral(book.order)}</span>
            )}
          </div>

          <div className="sf-hero-titles">
            <div className="sf-eyebrow">
              Book {book.order} of 66 · {book.testament === 'OT' ? 'Old Testament' : 'New Testament'}
            </div>
            <h1 className="sf-title">{book.name}</h1>
          </div>
        </div>

        <p className="sf-meta-line">
          {readableOverview?.estimatedWritten && (
            <>
              <span>{readableOverview.estimatedWritten}</span>
              <span aria-hidden="true"> · </span>
            </>
          )}
          <span>
            {book.chapterCount} {book.chapterCount === 1 ? 'chapter' : 'chapters'}
          </span>
          <span aria-hidden="true"> · </span>
          <span>
            Oldest ~{Math.round(book.oldestSourceAgeYears).toLocaleString()} yrs
            {oldestMs && (
              <>
                {' ('}
                <button
                  type="button"
                  className="sf-inline-siglum-btn"
                  onClick={() => setLightboxMsId(oldestMs.id)}
                  title={`Inspect ${oldestMs.name}`}
                >
                  {getShortSiglum(oldestMs)}
                </button>
                {')'}
              </>
            )}
          </span>
        </p>

        {readableOverview?.aboutTheBook && (
          <p className="sf-about-prose" data-testid="overview-about-text">
            {readableOverview.aboutTheBook}
          </p>
        )}

        <div className="sf-hero-cta-row">
          <button
            type="button"
            className="sf-read-inline-btn"
            onClick={() => onReadBook(1)}
            data-testid="sf-read-inline-cta"
          >
            <BookOpen size={14} aria-hidden="true" />
            <span>Read {book.name} (Ch. 1)</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Section 2: Mobile-Native Source Provenance Chain (Zero Sankey, 1-Glance Funnel) */}
      <section
        className="sf-section sf-provenance-section"
        aria-labelledby="sf-provenance-heading"
        data-tour="scroll-provenance-chain"
        data-testid="scroll-provenance-chain"
      >
        <h2 id="sf-provenance-heading" className="sf-section-title">
          How Sources Shaped {book.name}
        </h2>

        {/* Step 1 · Ancient Witnesses */}
        <div className="sf-step-block">
          <div className="sf-step-label">1 · Ancient Witnesses</div>

          <div
            className="sf-basis-bar"
            role="img"
            aria-label={`Source basis breakdown for ${book.name}`}
          >
            {book.sourcePercentages.map((item) => (
              <div
                key={item.key}
                className="sf-basis-segment"
                style={{
                  width: `${Math.max(1.5, item.percentage)}%`,
                  backgroundColor: getTraditionColor(item.tradition),
                }}
                title={`${item.label}: ${item.percentage}%`}
              />
            ))}
          </div>

          <div className="sf-witness-list">
            {witnessRows.map((row) => {
              const interactive = Boolean(onInspectSource || onInspectTradition);
              return (
                <button
                  key={row.key}
                  type="button"
                  className="sf-witness-row"
                  disabled={!interactive}
                  onClick={() => handleInspectRow(row.tradition, row.ms)}
                  data-testid={`sf-witness-${row.key}`}
                >
                  <span
                    className="sf-witness-fill"
                    aria-hidden="true"
                    style={{
                      width: `${Math.min(100, Math.max(3, row.percentage))}%`,
                      backgroundColor: row.color,
                    }}
                  />
                  <span className="sf-witness-row-inner">
                    <span
                      className="sf-witness-dot"
                      style={{ backgroundColor: row.color }}
                      aria-hidden="true"
                    />
                    <span className="sf-witness-text">
                      <strong className="sf-witness-trad">{row.traditionName}</strong>
                      <span className="sf-witness-sep" aria-hidden="true">
                        {' · '}
                      </span>
                      <span className="sf-witness-ms">{row.detailText}</span>
                    </span>
                    <span className="sf-witness-pct font-mono">{row.percentageText}</span>
                    {interactive && (
                      <ChevronRight
                        size={13}
                        className="sf-witness-chevron"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Connector 1 */}
        <div className="sf-chain-connector" aria-hidden="true">
          <span className="sf-chain-arrow">↓</span>
          <span className="sf-chain-label">
            {book.manuscriptIds.length} surviving{' '}
            {book.manuscriptIds.length === 1 ? 'witness' : 'witnesses'} → Critical Text
          </span>
        </div>

        {/* Step 2 · Critical Text & Textual Stability */}
        <div className="sf-step-block">
          <div className="sf-step-label">2 · Critical Text &amp; Textual Stability</div>
          <div className="sf-critical-band">
            <div className="sf-critical-main">
              <div className="sf-critical-title">
                {formatSuperscripts(
                  criticalTextNode?.label ??
                    (book.testament === 'OT'
                      ? 'Biblia Hebraica Stuttgartensia (BHS)'
                      : 'Nestle-Aland NA28 / UBS5'),
                )}
              </div>
              {criticalTextNode?.sublabel && (
                <div className="sf-critical-sub">
                  {formatSuperscripts(criticalTextNode.sublabel)}
                </div>
              )}
            </div>
            <span
              className="sf-stability-pill"
              title={friendlyStability.hint}
              data-testid="sf-stability-pill"
            >
              {friendlyStability.label} · ~
              {book.textualAssumptionsSummary.totalVariantNotesEstimate} notes
            </span>
          </div>
        </div>

        {/* Connector 2 */}
        <div className="sf-chain-connector" aria-hidden="true">
          <span className="sf-chain-arrow">↓</span>
          <span className="sf-chain-label">translated through</span>
        </div>

        {/* Step 3 · English Translation Lineage */}
        <div className="sf-step-block">
          <div className="sf-step-label">3 · English Translation Lineage</div>
          <div className="sf-lineage-chain" aria-label="English translation lineage">
            {translationLineagePills.map((era, idx) => (
              <React.Fragment key={`${era}-${idx}`}>
                {idx > 0 && (
                  <span className="sf-lineage-arrow" aria-hidden="true">
                    →
                  </span>
                )}
                <span
                  className={`sf-lineage-pill ${
                    idx === translationLineagePills.length - 1 ? 'is-modern' : ''
                  }`}
                >
                  {era}
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Historical Witness Plates */}
      {witnessPlates.length > 0 && (
        <section className="sf-section" aria-labelledby="sf-plates-heading">
          <div className="sf-plates-head">
            <h2 id="sf-plates-heading" className="sf-section-title">
              Historical Witness Plates
            </h2>
            <span className="sf-plates-hint">Tap plate to zoom</span>
          </div>
          <div className="sf-plates-strip no-scrollbar">
            {witnessPlates.map((ms) => {
              const col = getCollectionForManuscript(ms.id);
              const tradColor = getTraditionColor(ms.tradition);
              return (
                <button
                  key={ms.id}
                  type="button"
                  className="sf-plate-card"
                  onClick={() => setLightboxMsId(ms.id)}
                  data-testid={`overview-plate-${ms.id}`}
                >
                  {ms.imagePath ? (
                    <img
                      src={assetUrl(ms.imagePath)}
                      alt={`${ms.name} (${ms.siglum})`}
                      className="sf-plate-thumb"
                      loading="lazy"
                    />
                  ) : (
                    <div className="sf-plate-placeholder">
                      <span className="archival-siglum">{getShortSiglum(ms)}</span>
                      <span className="font-mono" style={{ fontSize: '0.66rem' }}>
                        {ms.dateDisplay}
                      </span>
                    </div>
                  )}
                  <div className="sf-plate-body">
                    <div className="sf-plate-trad" style={{ color: tradColor }}>
                      <span>{getTraditionLabel(ms.tradition)}</span>
                      <ExternalLink size={10} aria-hidden="true" />
                    </div>
                    <div className="sf-plate-name font-serif">{ms.name}</div>
                    <div className="sf-plate-meta font-mono">
                      {getShortSiglum(ms)} · {ms.dateDisplay}
                    </div>
                    {col && <span className="sf-plate-col">{col.shortLabel}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 4: Collapsible Scholar & Witness Coverage Notes (Collapsed by Default, P4) */}
      {hasScholarDetails && (
        <section className="sf-section">
          <details className="sf-scholar-details" data-testid="overview-scholar-notes">
            <summary className="sf-scholar-summary">
              Scholar &amp; Witness Coverage Notes
            </summary>
            <div className="sf-scholar-body">
              {readableOverview?.sourceVariance && (
                <div className="sf-scholar-block">
                  <div className="sf-scholar-eyebrow">How Ancient Copies Compare</div>
                  <p>{readableOverview.sourceVariance}</p>
                </div>
              )}

              {readableOverview?.whatWeLearn && (
                <div className="sf-scholar-block">
                  <div className="sf-scholar-eyebrow">What We Learn</div>
                  <p>{readableOverview.whatWeLearn}</p>
                </div>
              )}

              {book.languages.length > 0 && (
                <div className="sf-scholar-block">
                  <div className="sf-scholar-eyebrow">Original Languages</div>
                  <div className="sf-lang-pills">
                    {book.languages.map((lang) => (
                      <span key={lang.language} className="sf-lang-pill">
                        <span>{lang.language}</span>
                        <strong className="font-mono">{lang.percentage}%</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {book.witnessCoveragePercentages.length > 0 && (
                <div className="sf-scholar-block">
                  <div className="sf-scholar-eyebrow">Surviving Witness Coverage</div>
                  <div className="sf-coverage-list">
                    {book.witnessCoveragePercentages.map((cov) => {
                      const color = getTraditionColor(cov.tradition);
                      return (
                        <div key={cov.key} className="sf-coverage-item">
                          <div className="sf-coverage-row">
                            {onInspectTradition ? (
                              <button
                                type="button"
                                className="sf-trad-link"
                                onClick={() => onInspectTradition(cov.tradition)}
                              >
                                <span
                                  className="archival-legend-swatch"
                                  style={{ backgroundColor: color }}
                                />
                                <span>{formatSuperscripts(cov.label)}</span>
                              </button>
                            ) : (
                              <span className="sf-trad-static">
                                <span
                                  className="archival-legend-swatch"
                                  style={{ backgroundColor: color }}
                                />
                                <span>{formatSuperscripts(cov.label)}</span>
                              </span>
                            )}
                            <span className="font-mono sf-pct-val">{cov.percentage}%</span>
                          </div>
                          <div className="sf-cov-track">
                            <div
                              className="sf-cov-fill"
                              style={{
                                width: `${Math.min(100, Math.max(0, cov.percentage))}%`,
                                backgroundColor: color,
                              }}
                            />
                          </div>
                          {cov.description && (
                            <div className="sf-coverage-note">
                              {formatSuperscripts(cov.description)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {book.textualAssumptionsSummary.keyExamples.length > 0 && (
                <div className="sf-scholar-block">
                  <div className="sf-scholar-eyebrow">
                    Key Variant Examples (~{book.textualAssumptionsSummary.totalVariantNotesEstimate} notes)
                  </div>
                  <ul className="sf-scholar-examples">
                    {book.textualAssumptionsSummary.keyExamples.slice(0, 4).map((ex, i) => (
                      <li key={i}>{formatSuperscripts(ex)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        </section>
      )}

      {/* Section 5: Jump to Chapter (Omitted for single-chapter books per P1) */}
      {book.chapterCount > 1 && (
        <section className="sf-section" aria-labelledby="sf-chapters-heading">
          <div className="sf-chapters-head">
            <h2 id="sf-chapters-heading" className="sf-section-title">
              Jump to Chapter ({book.chapterCount})
            </h2>
            <p className="sf-section-sub">
              Tap any chapter to open scripture inside this scroll.
            </p>
          </div>

          <div className="sf-chapter-grid" role="list" aria-label={`Chapters in ${book.name}`}>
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
                  className={`sf-ch-pill ${spotlightVerse !== undefined ? 'has-spotlight' : ''}`}
                  data-testid={`overview-ch-${ch}`}
                  title={titleHint}
                  onClick={() => onReadBook(ch, spotlightVerse)}
                >
                  <span className="font-mono sf-ch-num">{ch}</span>
                  {spotlightVerse !== undefined && (
                    <span
                      className="sf-ch-star"
                      aria-label="Curated study"
                      title="Curated verse study"
                    >
                      ✦
                    </span>
                  )}
                  {hasAncient && (
                    <span
                      className="sf-ch-ancient-dot"
                      aria-label="Early DSS or papyrus witness"
                      title="Early DSS or papyrus witness"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="sf-chapter-legend">
            <span>
              <span className="sf-ch-star is-inline" aria-hidden="true">
                ✦
              </span>
              Curated verse study
            </span>
            <span>
              <span className="sf-ch-ancient-dot is-inline" aria-hidden="true" />
              Pre-350 CE / DSS witness
            </span>
          </div>
        </section>
      )}

      {lightboxModal}
    </div>
  );
};

export default ScrollOverviewFolio;

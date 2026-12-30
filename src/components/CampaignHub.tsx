import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  Compass,
  Download,
  ExternalLink,
  Eye,
  Layers,
  Maximize2,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  ThumbsDown,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { getWordInsights, type WordInsightBundle } from '../data/wordInsights';
import type { WordSearchQuery } from '../types/mobile';
import { assetUrl } from '../utils/assetUrl';
import {
  approveCleanVerse,
  clampBoxPct,
  deriveScholarHandle,
  fetchCampaignDetail,
  fetchCampaignsList,
  fetchContributorProfile,
  getCampaignVoterUid,
  getEffectiveContributorName,
  getSpixPatchExportUrl,
  getStoredContributorName,
  hasPromptedContributorName,
  markContributorPromptSeen,
  saveContributorProfile,
  submitCampaignVote,
  type BoxPct,
  type CampaignActivityItem,
  type CampaignDetailResponse,
  type CampaignLeaderboardEntry,
  type CampaignQueueMode,
  type CampaignSummary,
  type CampaignVerdict,
  type CampaignVerseGroup,
  type CampaignWordItem,
  type ContributorProfile,
} from '../utils/campaignApi';
import { hapticLight, hapticMedium, hapticSelection } from '../utils/haptics';
import { getModalPortalRoot } from '../utils/portalRoot';
import { trackEngagementEvent } from '../utils/authEngagementApi';
import '../styles/campaignHub.css';

export interface CampaignHubProps {
  isOpen?: boolean;
  initialCampaignSlug?: string;
  onClose: () => void;
  onOpenClassicExpedition?: () => void;
  onOpenWordSearch?: (query: WordSearchQuery) => void;
  onExploreConcordance?: (query: WordSearchQuery) => void;
  onCampaignUpdated?: () => void;
  onBeforeFirstFix?: (proceed: () => void) => void;
}

type CampaignTab = 'verify' | 'verses' | 'stewards';
type VerseFilter = 'all' | 'needs-witness' | 'unverified';
type LeaderboardScope = 'campaign' | 'all-time';
type BoxVisualKind = 'confirmed' | 'user-validated' | 'proposed' | 'flagged' | 'ai';

interface ZoomState {
  zoom: number;
  panX: number;
  panY: number;
}

interface ToastState {
  id: number;
  tone: 'confirmed' | 'proposal' | 'flagged';
  text: string;
  actionLabel?: string;
}

const DEFAULT_ZOOM: ZoomState = { zoom: 1, panX: 0, panY: 0 };

const GREEK_CHAR_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const UNCIAL_GREEK_MANUSCRIPT_IDS = new Set([
  'codex-sinaiticus',
  'codex-vaticanus',
  'codex-alexandrinus',
  'codex-bezae',
  'codex-washingtonianus',
  'p1',
  'p9',
  'p13',
  'p46',
  'p52',
  'p66',
  'p72',
  'p75',
  'p-fouad-266',
]);
const NON_GREEK_CODEX_IDS = new Set([
  'codex-amiatinus',
  'codex-ambrosianus-syriac',
]);

function isUncialGreekManuscript(manuscriptId?: string, language?: string): boolean {
  if (!manuscriptId) return false;
  const id = manuscriptId.trim().toLowerCase();
  if (!id || NON_GREEK_CODEX_IDS.has(id)) return false;
  if (language && !/greek/i.test(language)) return false;
  return UNCIAL_GREEK_MANUSCRIPT_IDS.has(id) || /^(codex-|p\d|p-)/i.test(id);
}

function formatManuscriptScript(
  text: string,
  manuscriptId?: string,
  language?: string,
): string {
  if (!text) return text;
  const hasGreek = GREEK_CHAR_RE.test(text);
  const isGreekLang = Boolean(language && /greek/i.test(language));
  if (!hasGreek && !isGreekLang) return text;
  if (!isUncialGreekManuscript(manuscriptId, language ?? (hasGreek ? 'Greek' : undefined))) {
    return text;
  }
  if (!hasGreek) return text;
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/ς/g, 'Σ');
}

function isHebrewWord(item: CampaignWordItem): boolean {
  if (/hebrew|aramaic/i.test(item.language || '')) return true;
  return /[\u0590-\u05FF]/.test(item.ancientWord || item.origWord || '');
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function clampZoomPan(
  zoom: number,
  panX: number,
  panY: number,
  vpW: number,
  vpH: number,
): ZoomState {
  const z = clamp(zoom, 1, 5);
  if (z <= 1.01) return { zoom: 1, panX: 0, panY: 0 };
  const minX = Math.min(0, vpW * (1 - z));
  const minY = Math.min(0, vpH * (1 - z));
  return {
    zoom: Number(z.toFixed(3)),
    panX: clamp(panX, minX, 0),
    panY: clamp(panY, minY, 0),
  };
}

function unionBoxes(boxes: Array<BoxPct | null | undefined>): BoxPct | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    if (!b || b.w <= 0 || b.h <= 0) continue;
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  if (!Number.isFinite(minX)) return null;
  return {
    x: minX,
    y: minY,
    w: Math.max(0.8, maxX - minX),
    h: Math.max(0.8, maxY - minY),
  };
}

function computeCampaignCrop(
  item: CampaignWordItem,
  focusBox: BoxPct,
  compareBox: BoxPct | null,
  viewMode: 'zoomed' | 'full',
  targetAspect = 1.45,
): {
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  stageAspect: number;
} {
  const imgAspect =
    item.imageWidth > 0 && item.imageHeight > 0
      ? item.imageWidth / item.imageHeight
      : 0.72;

  if (viewMode === 'full') {
    return {
      cropX: 0,
      cropY: 0,
      cropW: 100,
      cropH: 100,
      stageAspect: clamp(imgAspect, 0.45, 2.5),
    };
  }

  const combined = unionBoxes([focusBox, compareBox]) ?? focusBox;
  const vpAspect = clamp(targetAspect, 0.7, 2.5);
  let cropW = clamp(Math.max(combined.w + 18, 28), 24, 100);
  let cropH = (cropW * imgAspect) / vpAspect;
  const minNeededH = Math.min(82, Math.max(combined.h + 10, 14));
  if (cropH < minNeededH) {
    cropH = minNeededH;
    cropW = clamp((cropH * vpAspect) / imgAspect, 24, 100);
  }
  if (cropH > 100) {
    cropH = 100;
    cropW = clamp((cropH * vpAspect) / imgAspect, 24, 100);
  }

  const cx = combined.x + combined.w / 2;
  const cy = combined.y + combined.h / 2;
  const cropX = clamp(cx - cropW / 2, 0, 100 - cropW);
  const cropY = clamp(cy - cropH / 2, 0, 100 - cropH);
  const stageAspect = (cropW * imgAspect) / cropH;

  return { cropX, cropY, cropW, cropH, stageAspect };
}

function computeZoomPreviewCrop(
  box: BoxPct,
  imageWidth: number,
  imageHeight: number,
  frameAspect = 128 / 54,
): {
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  guideLeftPct: number;
  guideTopPct: number;
  guideWidthPct: number;
  guideHeightPct: number;
} {
  const imgAspect = imageWidth > 0 && imageHeight > 0 ? imageWidth / imageHeight : 0.75;
  let cropW = clamp(Math.max(box.w * 1.55, box.w + 3.2, 6), 4, 96);
  let cropH = (cropW * imgAspect) / frameAspect;
  const minH = Math.max(box.h * 1.55, box.h + 1.4, 2.6);
  if (cropH < minH) {
    cropH = clamp(minH, 2.6, 96);
    cropW = clamp((cropH * frameAspect) / imgAspect, 4, 96);
  }
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const cropX = clamp(cx - cropW / 2, 0, 100 - cropW);
  const cropY = clamp(cy - cropH / 2, 0, 100 - cropH);

  return {
    cropX,
    cropY,
    cropW,
    cropH,
    guideLeftPct: ((box.x - cropX) / cropW) * 100,
    guideTopPct: ((box.y - cropY) / cropH) * 100,
    guideWidthPct: (box.w / cropW) * 100,
    guideHeightPct: (box.h / cropH) * 100,
  };
}

function getWordDisplayBox(item: CampaignWordItem): BoxPct | null {
  return item.displayBoxPct ?? item.latestProposalBoxPct ?? item.aiBoxPct;
}

function resolveBoxVisualKind(item: CampaignWordItem, voterUid: string): BoxVisualKind {
  const isConfirmed =
    item.status === 'validated' &&
    (!item.validatedBy ||
      item.validatedBy === 'super_user' ||
      item.validatedBy === 'community_consensus');
  if (isConfirmed) return 'confirmed';
  if (item.status === 'proposed') {
    if (item.proposedByUid && item.proposedByUid === voterUid) {
      return 'user-validated';
    }
    return 'proposed';
  }
  if (item.userVerdict === 'yes' || item.userVerdict === 'fix') {
    return 'user-validated';
  }
  if (
    item.userVerdict === 'down' ||
    item.userVerdict === 'unreadable' ||
    item.flagged ||
    item.noVotes > 0
  ) {
    return 'flagged';
  }
  return 'ai';
}

function getPeekStatusInfo(
  item: CampaignWordItem,
  voterUid: string,
): { label: string; tone: 'confirmed' | 'yours' | 'proposed' | 'flagged' | 'ai' } {
  if (item.exceptionReason === 'illegible_scroll') {
    return { label: '🌫 Hard to read', tone: 'flagged' };
  }
  const kind = resolveBoxVisualKind(item, voterUid);
  switch (kind) {
    case 'confirmed':
      return { label: 'Confirmed', tone: 'confirmed' };
    case 'user-validated':
      return { label: 'Your witness', tone: 'yours' };
    case 'proposed':
      return { label: 'Proposed', tone: 'proposed' };
    case 'flagged':
      return { label: 'Needs eyes', tone: 'flagged' };
    case 'ai':
    default:
      if (item.moeTier === 'tier1_consensus') {
        return { label: 'Kraken CTC', tone: 'ai' };
      }
      if (
        item.moeTier === 'tier2_needs_review' ||
        item.moeTier === 'tier3_approximate' ||
        item.moeTier === 'dss_cv_ocr'
      ) {
        return { label: 'Needs eyes', tone: 'flagged' };
      }
      return { label: 'AI aligned', tone: 'ai' };
  }
}

function getBoxClassName(kind: BoxVisualKind): string {
  switch (kind) {
    case 'confirmed':
      return 'is-box-confirmed';
    case 'user-validated':
      return 'is-box-user-validated';
    case 'proposed':
      return 'is-box-proposed';
    case 'flagged':
      return 'is-box-flagged';
    case 'ai':
    default:
      return 'is-box-ai';
  }
}

function getVerseChipClass(item: CampaignWordItem, voterUid: string): string {
  const kind = resolveBoxVisualKind(item, voterUid);
  switch (kind) {
    case 'confirmed':
      return 'is-confirmed';
    case 'user-validated':
      return 'is-yours';
    case 'proposed':
      return 'is-proposed';
    case 'flagged':
      return 'is-flagged';
    case 'ai':
    default:
      if (item.moeTier === 'tier1_consensus') return 'is-neural';
      if (
        item.moeTier === 'tier2_needs_review' ||
        item.moeTier === 'tier3_approximate' ||
        item.moeTier === 'dss_cv_ocr'
      ) {
        return 'is-exception';
      }
      return 'is-ai';
  }
}

function getCampaignCoverageMetrics(camp: CampaignSummary | null | undefined) {
  const total = Math.max(0, camp?.totalWords ?? 0);
  const confirmed = Math.max(0, camp?.confirmedWords ?? 0);
  const neuralAligned = Math.max(0, camp?.neuralAlignedWords ?? 0);
  const needsHuman = Math.max(
    0,
    camp?.needsHumanWords ?? Math.max(0, total - confirmed - neuralAligned),
  );
  const confirmedPct =
    camp?.pctHumanConfirmed ??
    (total > 0 ? Math.round((confirmed / total) * 1000) / 10 : 0);
  const neuralPct =
    total > 0
      ? Math.min(
          Math.max(0, 100 - confirmedPct),
          Math.round((neuralAligned / total) * 1000) / 10,
        )
      : 0;
  const pctAlignedOrConfirmed =
    camp?.pctAlignedOrConfirmed ??
    (total > 0 ? Math.round(((confirmed + neuralAligned) / total) * 1000) / 10 : 0);

  return {
    total,
    confirmed,
    neuralAligned,
    needsHuman,
    confirmedPct,
    neuralPct,
    pctAlignedOrConfirmed,
  };
}

function getCampaignFocusPill(camp: CampaignSummary): string {
  if (camp.slug === 'community-second-witness') {
    const pending =
      camp.proposedCount ??
      camp.remainingProposed ??
      camp.awaitingSecondWitnessCount ??
      camp.proposedWords ??
      0;
    return pending > 0
      ? `Community 2nd Witness · ${pending} Proposed`
      : 'Community 2nd Witness';
  }
  if (camp.slug === 'finish-jonah') {
    const exceptions = camp.needsHumanWords ?? camp.exceptionQueueCount ?? 12;
    return `Complete OT Book · ${exceptions} Exceptions!`;
  }
  if (camp.slug === 'finish-1john') {
    const exceptions = camp.needsHumanWords ?? camp.exceptionQueueCount ?? 192;
    return `Complete NT Book · ${exceptions} Exceptions`;
  }
  if (camp.slug === 'dss-isaiah') {
    return '2,100-yr-old 1QIsaᵃ Frontier';
  }
  return camp.seasonTag;
}

function getVerseCoverageMetrics(v: CampaignVerseGroup) {
  const totalCount = Math.max(0, v.totalCount || v.words.length);
  const confirmedCount = Math.max(0, v.confirmedCount || 0);
  const inferredNeural = v.words.filter(
    (w) =>
      w.status !== 'validated' &&
      w.status !== 'proposed' &&
      !w.flagged &&
      w.moeTier === 'tier1_consensus',
  ).length;
  const neuralAlignedCount = Math.max(
    0,
    v.neuralAlignedCount ?? v.neuralAlignedWords ?? inferredNeural,
  );
  const inferredNeedsHuman = v.words.filter(
    (w) =>
      w.status !== 'validated' &&
      (w.flagged ||
        w.moeTier === 'tier2_needs_review' ||
        w.moeTier === 'tier3_approximate' ||
        w.moeTier === 'dss_cv_ocr'),
  ).length;
  const needsHumanCount = Math.max(
    0,
    v.needsHumanCount ??
      v.needsHumanWords ??
      (inferredNeedsHuman > 0
        ? inferredNeedsHuman
        : Math.max(0, totalCount - confirmedCount - neuralAlignedCount)),
  );
  const confirmedPct =
    totalCount > 0 ? Math.min(100, Math.round((confirmedCount / totalCount) * 1000) / 10) : 0;
  const neuralPct =
    totalCount > 0
      ? Math.min(
          Math.max(0, 100 - confirmedPct),
          Math.round((neuralAlignedCount / totalCount) * 1000) / 10,
        )
      : 0;

  const hasMoeTiers = v.words.some((w) => Boolean(w.moeTier));
  const unvotedCleanWords = v.words.filter(
    (w) =>
      w.status !== 'validated' &&
      w.status !== 'proposed' &&
      !w.flagged &&
      !w.userVerdict &&
      (hasMoeTiers ? w.moeTier === 'tier1_consensus' : true),
  );

  return {
    totalCount,
    confirmedCount,
    neuralAlignedCount,
    needsHumanCount,
    confirmedPct,
    neuralPct,
    unvotedCleanWords,
  };
}

function buildDiagnosticBadge(item: CampaignWordItem): {
  label: string;
  tone: 'warning' | 'dss' | 'clean' | 'verified';
} | null {
  const tier = item.moeTier ?? null;
  const reason = (item.exceptionReason || '').trim();
  const conf =
    typeof item.neuralConfidence === 'number' && Number.isFinite(item.neuralConfidence)
      ? item.neuralConfidence
      : null;
  const confStr = conf !== null ? conf.toFixed(2) : null;

  if (
    item.status === 'validated' &&
    (tier === 'hand_verified' ||
      item.validatedBy === 'community_consensus' ||
      item.validatedBy === 'super_user')
  ) {
    return {
      label: confStr ? `✓ Human Verified (${confStr})` : '✓ Human Verified',
      tone: 'verified',
    };
  }

  if (reason === 'illegible_scroll') {
    return {
      label: '🌫 Marked hard to read',
      tone: 'warning',
    };
  }

  if (tier === 'dss_cv_ocr') {
    const detail =
      reason && !/^dead sea scroll/i.test(reason) ? ` (${reason})` : '';
    return {
      label: `📜 Dead Sea Scroll OCR · Needs human check${detail}`,
      tone: 'dss',
    };
  }

  if (tier === 'tier3_approximate' || tier === 'tier2_needs_review') {
    if (/line[- ]?split|column/i.test(reason)) {
      return {
        label: `✂ ${reason}`,
        tone: 'warning',
      };
    }
    if (/nomen|nomina|sacr/i.test(reason)) {
      return {
        label: `✦ ${reason}`,
        tone: 'warning',
      };
    }
    if (reason) {
      const hasNum = /\d+\.\d+/.test(reason);
      const suffix = !hasNum && /conf/i.test(reason) && confStr ? ` (${confStr})` : '';
      return {
        label: `⚠ ${reason}${suffix}`,
        tone: 'warning',
      };
    }
    return {
      label: confStr
        ? `⚠ Low neural confidence (${confStr})`
        : '⚠ Needs human review',
      tone: 'warning',
    };
  }

  if (item.flagged || item.noVotes > 0) {
    return {
      label: reason
        ? `⚠ ${reason}`
        : confStr
          ? `⚠ Flagged for human review (${confStr})`
          : '⚠ Flagged for human review',
      tone: 'warning',
    };
  }

  if (tier === 'hand_verified') {
    return {
      label: item.yesVotes >= 1
        ? '✓ 1st witness recorded · Needs 2nd'
        : '✓ Needs human verification',
      tone: 'clean',
    };
  }

  if (tier === 'tier1_consensus') {
    return {
      label: confStr ? `✓ Clean Kraken CTC (${confStr})` : '✓ Clean Kraken CTC',
      tone: 'clean',
    };
  }

  if (reason) {
    return {
      label: `⚠ ${reason}`,
      tone: 'warning',
    };
  }

  if (item.manuscriptId === '1qisa-a') {
    return {
      label: '📜 Dead Sea Scroll OCR · Needs human check',
      tone: 'dss',
    };
  }

  if (confStr) {
    return {
      label: `✓ Clean Kraken CTC (${confStr})`,
      tone: 'clean',
    };
  }

  return null;
}

function buildCompactStatusPill(
  item: CampaignWordItem,
  boxKind: BoxVisualKind,
  isForeignProposal: boolean,
  isProposingFix: boolean,
  diagnosticBadge: { label: string; tone: 'warning' | 'dss' | 'clean' | 'verified' } | null,
): { label: string; tone: 'proposal' | 'confirmed' | 'warning' | 'dss' | 'clean' } {
  if (isProposingFix) {
    return { label: '✎ Drag or resize box', tone: 'proposal' };
  }
  if (item.exceptionReason === 'illegible_scroll') {
    return { label: '🌫 Marked hard to read', tone: 'warning' };
  }
  if (boxKind === 'confirmed') {
    const names = item.confirmedByNames?.length
      ? item.confirmedByNames.join(' & ')
      : 'Consensus';
    return { label: `✓ Confirmed · ${names}`, tone: 'confirmed' };
  }
  if (isForeignProposal) {
    return {
      label: `Proposal · ${item.proposedByName || 'Steward'}`,
      tone: 'proposal',
    };
  }
  if (item.status === 'proposed') {
    return { label: 'Your proposal · Needs 2nd', tone: 'proposal' };
  }
  if (item.status === 'pending_consensus' && item.yesVotes >= 1) {
    return { label: '1st witness · Needs 2nd', tone: 'clean' };
  }
  if (boxKind === 'flagged') {
    const reason = (item.exceptionReason || '').trim();
    return {
      label: reason ? `⚠ Flagged · ${reason}` : '⚠ Flagged · Needs eyes',
      tone: 'warning',
    };
  }
  const tier = item.moeTier ?? null;
  const conf =
    typeof item.neuralConfidence === 'number' && Number.isFinite(item.neuralConfidence)
      ? item.neuralConfidence.toFixed(2)
      : null;
  if (tier === 'dss_cv_ocr' || item.manuscriptId === '1qisa-a') {
    return { label: '📜 DSS OCR', tone: 'dss' };
  }
  if (tier === 'tier2_needs_review' || tier === 'tier3_approximate') {
    const reason = (item.exceptionReason || '').trim();
    if (reason) {
      return {
        label: diagnosticBadge?.label ?? `⚠ ${reason}`,
        tone: 'warning',
      };
    }
    return {
      label: conf ? `⚠ Low conf ${conf}` : '⚠ Needs review',
      tone: 'warning',
    };
  }
  if (tier === 'tier1_consensus') {
    return {
      label: conf ? `✓ Kraken ${conf}` : '✓ Kraken CTC',
      tone: 'clean',
    };
  }
  if (diagnosticBadge) {
    return {
      label: diagnosticBadge.label,
      tone: diagnosticBadge.tone === 'verified' ? 'confirmed' : diagnosticBadge.tone,
    };
  }
  return { label: 'Needs eyes', tone: 'clean' };
}

function formatRelativeTime(ts: number): string {
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function renderHighlightedEnglishVerse(
  fullVerse: string,
  targetPhrase?: string | null,
  gloss?: string | null,
): React.ReactNode {
  if (!fullVerse) return null;
  const candidates = [targetPhrase, gloss]
    .map((s) => (s || '').trim())
    .filter((s) => s.length >= 2);

  for (const cand of candidates) {
    const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b(${escaped})\\b`, 'i');
    const match = re.exec(fullVerse);
    if (match && match.index !== undefined) {
      const idx = match.index;
      const len = match[0].length;
      return (
        <>
          {fullVerse.slice(0, idx)}
          <mark className="ch-eng-highlight">{fullVerse.slice(idx, idx + len)}</mark>
          {fullVerse.slice(idx + len)}
        </>
      );
    }
  }
  return fullVerse;
}

function buildInsightChipLabel(bundle: WordInsightBundle | null): string | null {
  if (!bundle) return null;
  const primaryNote = bundle.scribalNotes[0];
  if (primaryNote?.category === 'nomina-sacra') {
    const form = primaryNote.highlightForms?.[0];
    return form ? `Nomina Sacra ${form}` : 'Nomina Sacra';
  }
  if (primaryNote?.category === 'tetragrammaton') {
    return 'YHWH · LORD · Names of God';
  }
  if (bundle.wordFamily) {
    return `${bundle.wordFamily.title} · Search`;
  }
  if (primaryNote?.category === 'manuscript-script') {
    return primaryNote.title.split('·')[0].slice(0, 28);
  }
  return primaryNote?.title ?? null;
}

export const CampaignHub: React.FC<CampaignHubProps> = ({
  isOpen = true,
  initialCampaignSlug = 'community-second-witness',
  onClose,
  onOpenClassicExpedition,
  onOpenWordSearch,
  onExploreConcordance,
  onCampaignUpdated,
  onBeforeFirstFix,
}) => {
  const handleConcordanceSearch = onExploreConcordance ?? onOpenWordSearch;
  const voterUid = useMemo(() => getCampaignVoterUid(), []);
  const scholarHandle = useMemo(() => deriveScholarHandle(voterUid), [voterUid]);

  const [displayName, setDisplayName] = useState<string>(() => getEffectiveContributorName());
  const [hasCustomName, setHasCustomName] = useState<boolean>(() =>
    Boolean(getStoredContributorName()),
  );

  const normalizeSlug = (slug: string) =>
    slug === 'advent-nativity' ? 'community-second-witness' : slug;
  const [activeSlug, setActiveSlug] = useState<string>(() => normalizeSlug(initialCampaignSlug));
  useEffect(() => {
    if (initialCampaignSlug) {
      setActiveSlug(normalizeSlug(initialCampaignSlug));
    }
  }, [initialCampaignSlug]);
  const [activeTab, setActiveTab] = useState<CampaignTab>('verify');
  const [queueMode, setQueueMode] = useState<CampaignQueueMode>('exceptions');
  const [queueSwitching, setQueueSwitching] = useState<boolean>(false);
  const [verseFilter, setVerseFilter] = useState<VerseFilter>('all');
  const [leaderboardScope, setLeaderboardScope] = useState<LeaderboardScope>('campaign');
  const [approvingVerseKey, setApprovingVerseKey] = useState<string | null>(null);

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [globalActivity, setGlobalActivity] = useState<CampaignActivityItem[]>([]);
  const [globalLeaderboardFallback, setGlobalLeaderboardFallback] = useState<
    CampaignLeaderboardEntry[]
  >([]);
  const [detail, setDetail] = useState<CampaignDetailResponse | null>(null);
  const loadedSlugRef = useRef<string | null>(null);
  const [myProfile, setMyProfile] = useState<ContributorProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [queueCursor, setQueueCursor] = useState<number>(0);
  const [focusedWordKey, setFocusedWordKey] = useState<string | null>(null);
  const [skippedKeys, setSkippedKeys] = useState<Record<string, true>>({});
  const [compareAiBox, setCompareAiBox] = useState<boolean>(false);
  const [showNeighborBoxes, setShowNeighborBoxes] = useState<boolean>(true);
  const [peekWordKey, setPeekWordKey] = useState<string | null>(null);
  const [folioViewMode, setFolioViewMode] = useState<'zoomed' | 'full'>('zoomed');

  const [isProposingFix, setIsProposingFix] = useState<boolean>(false);
  const [draftBox, setDraftBox] = useState<BoxPct | null>(null);
  const [flagMenuOpen, setFlagMenuOpen] = useState<boolean>(false);
  const [flagMenuPos, setFlagMenuPos] = useState<{ bottom: number; left: number } | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [switcherOpen, setSwitcherOpen] = useState<boolean>(false);
  const [identityOpen, setIdentityOpen] = useState<boolean>(false);
  const [identityDraft, setIdentityDraft] = useState<string>(
    () => getStoredContributorName() ?? '',
  );
  const [identitySaving, setIdentitySaving] = useState<boolean>(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [insightOpen, setInsightOpen] = useState<boolean>(false);

  // Zoom & Pan state + Pointer gesture refs
  const [zoomState, setZoomState] = useState<ZoomState>(DEFAULT_ZOOM);
  const zoomStateRef = useRef<ZoomState>(DEFAULT_ZOOM);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 340, h: 240 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const flagBtnRef = useRef<HTMLButtonElement | null>(null);
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const suppressNextClickUntilRef = useRef<number>(0);
  const gestureRef = useRef<{
    mode: 'pinch' | 'pan';
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    pinchStartDist: number;
    pinchStartZoom: number;
    pinchStartPanX: number;
    pinchStartPanY: number;
    pinchStartMidX: number;
    pinchStartMidY: number;
  } | null>(null);
  const boxDragRef = useRef<{
    pointerId: number;
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
    startX: number;
    startY: number;
    startBox: BoxPct;
    preDragSnapshot: BoxPct;
    stageW: number;
    stageH: number;
    moved: boolean;
  } | null>(null);

  const updateZoomState = useCallback((next: ZoomState) => {
    zoomStateRef.current = next;
    setZoomState(next);
  }, []);

  const applyZoomAroundPoint = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const vpEl = viewportRef.current;
      const rect = vpEl?.getBoundingClientRect();
      const vpW = rect?.width || 320;
      const vpH = rect?.height || 220;
      const cur = zoomStateRef.current;
      const nextZoom = clamp(nextZoomRaw, 1, 5);
      if (nextZoom <= 1.02) {
        updateZoomState(DEFAULT_ZOOM);
        return;
      }
      const anchorX =
        clientX !== undefined && rect ? clamp(clientX - rect.left, 0, vpW) : vpW / 2;
      const anchorY =
        clientY !== undefined && rect ? clamp(clientY - rect.top, 0, vpH) : vpH / 2;
      const lx = (anchorX - cur.panX) / cur.zoom;
      const ly = (anchorY - cur.panY) / cur.zoom;
      const nextPanX = anchorX - lx * nextZoom;
      const nextPanY = anchorY - ly * nextZoom;
      updateZoomState(clampZoomPan(nextZoom, nextPanX, nextPanY, vpW, vpH));
    },
    [updateZoomState],
  );

  const loadCampaignData = useCallback(
    async (slug: string, opts?: { silent?: boolean; mode?: CampaignQueueMode }) => {
      const targetMode = opts?.mode ?? queueMode;
      const isSameSlugSilent = Boolean(opts?.silent);
      if (!isSameSlugSilent) {
        setLoading(true);
      } else {
        setQueueSwitching(true);
      }
      setLoadError(null);
      try {
        const [listRes, detailRes, profileRes] = await Promise.all([
          fetchCampaignsList(),
          fetchCampaignDetail(slug, voterUid, targetMode, 80),
          fetchContributorProfile(voterUid).catch(() => null),
        ]);
        if (Array.isArray(listRes.campaigns)) {
          setCampaigns(listRes.campaigns.filter((c) => c.slug !== 'advent-nativity'));
        }
        if (Array.isArray(listRes.activity)) {
          setGlobalActivity(listRes.activity);
        }
        if (Array.isArray(listRes.leaderboard)) {
          setGlobalLeaderboardFallback(listRes.leaderboard);
        }
        setDetail(detailRes);
        loadedSlugRef.current = slug;
        if (profileRes) {
          setMyProfile(profileRes);
          if (profileRes.displayName && getStoredContributorName()) {
            setDisplayName(profileRes.displayName);
          }
        }
      } catch (err) {
        if (!isSameSlugSilent) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load campaign ledger right now.',
          );
        }
      } finally {
        if (!isSameSlugSilent) {
          setLoading(false);
        }
        setQueueSwitching(false);
      }
    },
    [queueMode, voterUid],
  );

  useEffect(() => {
    if (!isOpen) return;
    const silent = loadedSlugRef.current === activeSlug;
    void loadCampaignData(activeSlug, { silent, mode: queueMode });
  }, [activeSlug, isOpen, loadCampaignData, queueMode]);

  // Layered Escape key handling (ux-auditor P9)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      if (flagMenuOpen) {
        setFlagMenuOpen(false);
        return;
      }
      if (insightOpen) {
        setInsightOpen(false);
        return;
      }
      if (switcherOpen) {
        setSwitcherOpen(false);
        return;
      }
      if (identityOpen) {
        setIdentityOpen(false);
        return;
      }
      if (isProposingFix) {
        setIsProposingFix(false);
        setDraftBox(null);
        return;
      }
      if (peekWordKey) {
        setPeekWordKey(null);
        return;
      }
      void hapticLight();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    flagMenuOpen,
    identityOpen,
    insightOpen,
    isOpen,
    isProposingFix,
    onClose,
    peekWordKey,
    switcherOpen,
  ]);

  const activeCampaign = useMemo<CampaignSummary | null>(() => {
    if (detail?.campaign) return detail.campaign;
    return campaigns.find((c) => c.slug === activeSlug) ?? campaigns[0] ?? null;
  }, [activeSlug, campaigns, detail]);

  const visibleQueue = useMemo(() => {
    const raw = detail?.queue ?? [];
    const unskipped = raw.filter((w) => !skippedKeys[w.wordKey]);
    return unskipped.length > 0 ? unskipped : raw;
  }, [detail, skippedKeys]);

  const allVerseWordsByKey = useMemo(() => {
    const map = new Map<string, CampaignWordItem>();
    for (const v of detail?.verses ?? []) {
      for (const w of v.words) {
        map.set(w.wordKey, w);
      }
    }
    for (const q of detail?.queue ?? []) {
      if (!map.has(q.wordKey)) map.set(q.wordKey, q);
    }
    return map;
  }, [detail]);

  const activeItem = useMemo<CampaignWordItem | null>(() => {
    if (focusedWordKey) {
      const found = allVerseWordsByKey.get(focusedWordKey);
      if (found) return found;
    }
    if (visibleQueue.length === 0) return null;
    const safeIdx = Math.max(0, Math.min(visibleQueue.length - 1, queueCursor));
    return visibleQueue[safeIdx] ?? null;
  }, [allVerseWordsByKey, focusedWordKey, queueCursor, visibleQueue]);

  // Reset zoom, edit state, peek, flag menu, and compare toggle when switching active word or folio view mode
  useEffect(() => {
    updateZoomState(DEFAULT_ZOOM);
    setIsProposingFix(false);
    setDraftBox(null);
    setCompareAiBox(false);
    setPeekWordKey(null);
    setFlagMenuOpen(false);
    setInsightOpen(false);
    activePointersRef.current.clear();
    gestureRef.current = null;
    boxDragRef.current = null;
  }, [activeItem?.wordKey, folioViewMode, updateZoomState]);

  useEffect(() => {
    if (activeTab !== 'verify' || isProposingFix) {
      setFlagMenuOpen(false);
    }
  }, [activeTab, isProposingFix]);

  // Auto-dismiss toast quietly after 5.5s
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Non-passive wheel/touchmove + window pointer listeners for zoom, pan, and box drag
  useEffect(() => {
    if (!isOpen || activeTab !== 'verify') return;

    const onWindowPointerMove = (e: PointerEvent) => {
      const ptrMap = activePointersRef.current;
      if (ptrMap.has(e.pointerId)) {
        ptrMap.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (boxDragRef.current && boxDragRef.current.pointerId === e.pointerId) {
        const drag = boxDragRef.current;
        const dxPx = e.clientX - drag.startX;
        const dyPx = e.clientY - drag.startY;
        if (Math.hypot(dxPx, dyPx) > 2) {
          drag.moved = true;
          suppressNextClickUntilRef.current = performance.now() + 350;
        }
        const dxPct = (dxPx / Math.max(20, drag.stageW)) * 100;
        const dyPct = (dyPx / Math.max(20, drag.stageH)) * 100;
        const sb = drag.startBox;
        let next: BoxPct = { ...sb };
        const minSize = 0.35;

        if (drag.mode === 'move') {
          next.x = clamp(sb.x + dxPct, 0, 100 - sb.w);
          next.y = clamp(sb.y + dyPct, 0, 100 - sb.h);
        } else {
          let left = sb.x;
          let top = sb.y;
          let right = sb.x + sb.w;
          let bottom = sb.y + sb.h;
          if (drag.mode === 'nw' || drag.mode === 'sw' || drag.mode === 'w') {
            left = clamp(sb.x + dxPct, 0, right - minSize);
          }
          if (drag.mode === 'ne' || drag.mode === 'se' || drag.mode === 'e') {
            right = clamp(sb.x + sb.w + dxPct, left + minSize, 100);
          }
          if (drag.mode === 'nw' || drag.mode === 'ne' || drag.mode === 'n') {
            top = clamp(sb.y + dyPct, 0, bottom - minSize);
          }
          if (drag.mode === 'sw' || drag.mode === 'se' || drag.mode === 's') {
            bottom = clamp(sb.y + sb.h + dyPct, top + minSize, 100);
          }
          next = {
            x: left,
            y: top,
            w: right - left,
            h: bottom - top,
          };
        }
        setDraftBox(clampBoxPct(next));
        return;
      }

      if (!ptrMap.has(e.pointerId)) return;
      const sess = gestureRef.current;
      const vpEl = viewportRef.current;
      if (!sess || !vpEl) return;
      const rect = vpEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      if (sess.mode === 'pinch' && ptrMap.size >= 2) {
        const pts = Array.from(ptrMap.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const nextZoom = clamp(
          sess.pinchStartZoom * (dist / Math.max(10, sess.pinchStartDist)),
          1,
          5,
        );
        const lx = (sess.pinchStartMidX - sess.pinchStartPanX) / sess.pinchStartZoom;
        const ly = (sess.pinchStartMidY - sess.pinchStartPanY) / sess.pinchStartZoom;
        const nextPanX = midX - lx * nextZoom;
        const nextPanY = midY - ly * nextZoom;
        suppressNextClickUntilRef.current = performance.now() + 450;
        updateZoomState(clampZoomPan(nextZoom, nextPanX, nextPanY, rect.width, rect.height));
      } else if (sess.mode === 'pan' && ptrMap.size === 1) {
        const dx = e.clientX - sess.startX;
        const dy = e.clientY - sess.startY;
        if (Math.hypot(dx, dy) > 4) {
          suppressNextClickUntilRef.current = performance.now() + 400;
        }
        const cur = zoomStateRef.current;
        updateZoomState(
          clampZoomPan(
            cur.zoom,
            sess.startPanX + dx,
            sess.startPanY + dy,
            rect.width,
            rect.height,
          ),
        );
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      if (boxDragRef.current && boxDragRef.current.pointerId === e.pointerId) {
        boxDragRef.current = null;
      }
      const ptrMap = activePointersRef.current;
      if (!ptrMap.has(e.pointerId)) return;
      ptrMap.delete(e.pointerId);
      if (ptrMap.size === 0) {
        gestureRef.current = null;
        return;
      }
      if (ptrMap.size === 1 && gestureRef.current?.mode === 'pinch') {
        const [rem] = Array.from(ptrMap.values());
        const cur = zoomStateRef.current;
        if (cur.zoom > 1.02) {
          gestureRef.current = {
            ...gestureRef.current,
            mode: 'pan',
            startX: rem.x,
            startY: rem.y,
            startPanX: cur.panX,
            startPanY: cur.panY,
          };
        } else {
          gestureRef.current = null;
        }
      }
    };

    const vpEl = viewportRef.current;
    const onWheel = (e: WheelEvent) => {
      if (!vpEl) return;
      const cur = zoomStateRef.current;
      const shouldZoom =
        e.ctrlKey || isProposingFix || e.deltaY < 0 || cur.zoom > 1.02;
      if (!shouldZoom) return;
      e.preventDefault();
      e.stopPropagation();
      const factor = Math.exp(-e.deltaY * 0.0055);
      applyZoomAroundPoint(cur.zoom * factor, e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const cur = zoomStateRef.current;
      if (
        e.touches.length >= 2 ||
        activePointersRef.current.size >= 2 ||
        cur.zoom > 1.02 ||
        isProposingFix
      ) {
        if (e.cancelable) e.preventDefault();
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    vpEl?.addEventListener('wheel', onWheel, { passive: false });
    vpEl?.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      vpEl?.removeEventListener('wheel', onWheel);
      vpEl?.removeEventListener('touchmove', onTouchMove);
    };
  }, [activeTab, applyZoomAroundPoint, isOpen, isProposingFix, updateZoomState]);

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (
      (e.target as HTMLElement | null)?.closest(
        '.ch-zoom-controls, .ch-folio-toggle, .ch-neighbors-toggle',
      )
    ) {
      return;
    }
    const ptrMap = activePointersRef.current;
    ptrMap.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (ptrMap.size === 2) {
      // Cancel any 1-finger drag immediately and restore pre-drag snapshot
      if (boxDragRef.current) {
        const snapshot = boxDragRef.current.preDragSnapshot;
        boxDragRef.current = null;
        setDraftBox(snapshot);
      }
      suppressNextClickUntilRef.current = performance.now() + 450;
      const pts = Array.from(ptrMap.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const rect = viewportRef.current?.getBoundingClientRect();
      const cur = zoomStateRef.current;
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startPanX: cur.panX,
        startPanY: cur.panY,
        pinchStartDist: dist,
        pinchStartZoom: cur.zoom,
        pinchStartPanX: cur.panX,
        pinchStartPanY: cur.panY,
        pinchStartMidX: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0),
        pinchStartMidY: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0),
      };
      return;
    }

    if (ptrMap.size === 1) {
      if (boxDragRef.current) return;
      const cur = zoomStateRef.current;
      if (cur.zoom > 1.02) {
        gestureRef.current = {
          mode: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          startPanX: cur.panX,
          startPanY: cur.panY,
          pinchStartDist: 0,
          pinchStartZoom: cur.zoom,
          pinchStartPanX: cur.panX,
          pinchStartPanY: cur.panY,
          pinchStartMidX: 0,
          pinchStartMidY: 0,
        };
      }
    }
  };

  const startBoxDrag = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w',
  ) => {
    if (!draftBox) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointersRef.current.size >= 2 || boxDragRef.current) {
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic pointer capture errors
    }
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (!stageRect || !stageRect.width || !stageRect.height) return;
    boxDragRef.current = {
      pointerId: e.pointerId,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...draftBox },
      preDragSnapshot: { ...draftBox },
      stageW: stageRect.width,
      stageH: stageRect.height,
      moved: false,
    };
  };

  // Observe Zone B manuscript viewport dimensions so crop fills available height without stretching
  useEffect(() => {
    if (!isOpen || activeTab !== 'verify') return;
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 20 && r.height > 20) {
        setViewportSize((prev) =>
          Math.abs(prev.w - r.width) < 1 && Math.abs(prev.h - r.height) < 1
            ? prev
            : { w: r.width, h: r.height },
        );
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, activeTab, activeItem?.wordKey, isProposingFix]);

  const handleSaveInlineName = async (rawName: string) => {
    const res = await saveContributorProfile(rawName, activeSlug);
    if (res.displayName && res.displayName.length >= 2) {
      setDisplayName(res.displayName);
      setHasCustomName(true);
      setIdentityOpen(false);
      setIdentityError(null);
      if (res.profile) setMyProfile(res.profile);
      void loadCampaignData(activeSlug, { silent: true });
    } else if (res.error) {
      setIdentityError(res.error);
    }
  };

  const handleSkipInlineName = () => {
    markContributorPromptSeen();
    setDisplayName(scholarHandle);
    setHasCustomName(false);
  };

  const handleVote = async (verdict: CampaignVerdict, proposedBox?: BoxPct | null) => {
    if (!activeItem || submitting) return;
    setFlagMenuOpen(false);
    setSubmitting(true);
    const targetItem = activeItem;
    const isSecondWitnessOnProposal =
      verdict === 'yes' &&
      targetItem.status === 'proposed' &&
      targetItem.proposedByUid !== voterUid;
    const proposerName = targetItem.proposedByName || 'a fellow steward';
    const wordScript = formatManuscriptScript(
      targetItem.ancientWord || targetItem.origWord,
      targetItem.manuscriptId,
      targetItem.language,
    );
    const refLabel = `${targetItem.bookName} ${targetItem.chapter}:${targetItem.verse}`;

    try {
      const res = await submitCampaignVote({
        wordKey: targetItem.wordKey,
        verdict,
        proposedBoxPct: proposedBox ?? null,
        contributorName: displayName,
        voterUid,
        campaignSlug: activeCampaign?.slug ?? activeSlug,
      });

      if (res.contributor) {
        setMyProfile(res.contributor);
      }

      const shouldOfferName = !hasCustomName && !hasPromptedContributorName();
      if (shouldOfferName) {
        markContributorPromptSeen();
      }
      const actionLabel = shouldOfferName ? 'Set your name →' : undefined;

      if (verdict === 'fix') {
        void trackEngagementEvent('propose_mapping_fix', {
          source: 'campaign_hub',
          wordKey: targetItem.wordKey,
          campaignSlug: activeCampaign?.slug ?? activeSlug,
        });
        setToast({
          id: Date.now(),
          tone: 'proposal',
          text: shouldOfferName
            ? `Saved as ${displayName} · Proposal live for 2nd witness.`
            : `Proposal live! Shown for the next witness to confirm.`,
          actionLabel,
        });
      } else if (verdict === 'unreadable') {
        setSkippedKeys((prev) => ({ ...prev, [targetItem.wordKey]: true }));
        setToast({
          id: Date.now(),
          tone: 'flagged',
          text: shouldOfferName
            ? `Saved as ${displayName} · Marked too hard to read · Skipped to next word`
            : `Marked too hard to read · Skipped to next word`,
          actionLabel,
        });
      } else if (verdict === 'down') {
        setToast({
          id: Date.now(),
          tone: 'flagged',
          text: shouldOfferName
            ? `Saved as ${displayName} · Flagged ${refLabel} for review.`
            : `Flagged ${refLabel} (${wordScript}) for community inspection.`,
          actionLabel,
        });
      } else if (res.promoted || isSecondWitnessOnProposal) {
        void trackEngagementEvent('validate_word', {
          source: 'campaign_hub',
          wordKey: targetItem.wordKey,
          campaignSlug: activeCampaign?.slug ?? activeSlug,
        });
        const partner =
          res.confirmedByNames?.find(
            (n) => n.toLowerCase() !== displayName.toLowerCase(),
          ) || proposerName;
        setToast({
          id: Date.now(),
          tone: 'confirmed',
          text: shouldOfferName
            ? `Saved as ${displayName} · Confirmed ${refLabel} with ${partner}!`
            : `Confirmed! You & ${partner} verified ${refLabel} (${wordScript}).`,
          actionLabel,
        });
      } else {
        void trackEngagementEvent('validate_word', {
          source: 'campaign_hub',
          wordKey: targetItem.wordKey,
          campaignSlug: activeCampaign?.slug ?? activeSlug,
        });
        setToast({
          id: Date.now(),
          tone: 'confirmed',
          text: shouldOfferName
            ? `Saved as ${displayName} · 1 more witness makes it official.`
            : `Witness recorded on ${refLabel} (${wordScript}) · 1 more makes it official.`,
          actionLabel,
        });
      }

      setIsProposingFix(false);
      setDraftBox(null);
      setFocusedWordKey(null);
      setQueueCursor(0);
      await loadCampaignData(activeSlug, { silent: true, mode: queueMode });
      onCampaignUpdated?.();
    } catch (err) {
      setToast({
        id: Date.now(),
        tone: 'flagged',
        text: err instanceof Error ? err.message : 'Could not save verification right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveCleanVerse = async (v: CampaignVerseGroup) => {
    const verseKey = `${v.bookId}-${v.chapter}-${v.verse}`;
    if (approvingVerseKey) return;
    const { unvotedCleanWords } = getVerseCoverageMetrics(v);
    const manuscriptIds = Array.from(
      new Set(
        (unvotedCleanWords.length > 0 ? unvotedCleanWords : v.words)
          .map((w) => w.manuscriptId)
          .filter(Boolean),
      ),
    );
    if (manuscriptIds.length === 0) return;

    setApprovingVerseKey(verseKey);
    try {
      let totalApproved = 0;
      let totalPromoted = 0;
      let latestContributor: ContributorProfile | null = null;

      for (const manuscriptId of manuscriptIds) {
        const res = await approveCleanVerse({
          bookId: v.bookId,
          chapter: v.chapter,
          verse: v.verse,
          manuscriptId,
          voterUid,
          contributorName: displayName,
          campaignSlug: activeCampaign?.slug ?? activeSlug,
        });
        totalApproved += res.approvedCount ?? 0;
        totalPromoted += res.promotedCount ?? 0;
        if (res.contributor) latestContributor = res.contributor;
      }

      if (latestContributor) {
        setMyProfile(latestContributor);
      }

      if (totalApproved > 0) {
        void trackEngagementEvent('approve_clean_verse', {
          source: 'campaign_hub',
          bookId: v.bookId,
          chapter: v.chapter,
          verse: v.verse,
          count: totalApproved,
        });
      }

      setToast({
        id: Date.now(),
        tone: 'confirmed',
        text:
          totalPromoted > 0
            ? `Confirmed ${v.ref}! ${totalApproved} clean Kraken words approved (${totalPromoted} promoted to 2-witness verified).`
            : totalApproved > 0
              ? `Approved ${totalApproved} clean Kraken words in ${v.ref} · 1 more witness finalizes.`
              : `All clean Kraken words in ${v.ref} already have your witness.`,
      });

      await loadCampaignData(activeSlug, { silent: true, mode: queueMode });
      onCampaignUpdated?.();
    } catch (err) {
      setToast({
        id: Date.now(),
        tone: 'flagged',
        text: err instanceof Error ? err.message : 'Could not approve clean verse right now.',
      });
    } finally {
      setApprovingVerseKey(null);
    }
  };

  const handleSkipItem = () => {
    if (!activeItem) return;
    void hapticLight();
    if (focusedWordKey) {
      setFocusedWordKey(null);
      setQueueCursor(0);
      return;
    }
    setSkippedKeys((prev) => ({ ...prev, [activeItem.wordKey]: true }));
    setQueueCursor(0);
  };

  const activeDisplayBox = useMemo<BoxPct | null>(() => {
    if (!activeItem) return null;
    return getWordDisplayBox(activeItem);
  }, [activeItem]);

  const verseSiblingWords = useMemo<CampaignWordItem[]>(() => {
    if (!activeItem || !detail?.verses) return [];
    const matchingVerses = detail.verses.filter(
      (v) =>
        v.bookId === activeItem.bookId &&
        v.chapter === activeItem.chapter &&
        v.verse === activeItem.verse,
    );
    const fallbackVerses =
      matchingVerses.length > 0
        ? matchingVerses
        : detail.verses.filter(
            (v) => v.ref === `${activeItem.bookName} ${activeItem.chapter}:${activeItem.verse}`,
          );
    const allWords = fallbackVerses.flatMap((v) => v.words ?? []);
    const msWords = allWords.filter((w) => w.manuscriptId === activeItem.manuscriptId);
    const chosen = msWords.length > 0 ? msWords : allWords;
    const seen = new Set<string>();
    const deduped: CampaignWordItem[] = [];
    for (const w of chosen) {
      if (seen.has(w.wordKey)) continue;
      seen.add(w.wordKey);
      deduped.push(w);
    }
    if (!seen.has(activeItem.wordKey)) {
      deduped.push(activeItem);
    }
    deduped.sort((a, b) => (a.wordIdx ?? 0) - (b.wordIdx ?? 0));
    return deduped;
  }, [activeItem, detail?.verses]);

  const sameFolioSiblingWords = useMemo<CampaignWordItem[]>(() => {
    if (!activeItem) return [];
    return verseSiblingWords.filter((w) => {
      if (w.wordKey === activeItem.wordKey) return false;
      if (w.imagePath && activeItem.imagePath && w.imagePath !== activeItem.imagePath) {
        return false;
      }
      return Boolean(getWordDisplayBox(w));
    });
  }, [activeItem, verseSiblingWords]);

  const peekedWord = useMemo<CampaignWordItem | null>(() => {
    if (!peekWordKey) return null;
    return verseSiblingWords.find((w) => w.wordKey === peekWordKey) ?? null;
  }, [peekWordKey, verseSiblingWords]);

  const peekedBoxForCrop = useMemo<BoxPct | null>(() => {
    if (!peekedWord || !activeItem) return null;
    if (
      peekedWord.imagePath &&
      activeItem.imagePath &&
      peekedWord.imagePath !== activeItem.imagePath
    ) {
      return null;
    }
    return getWordDisplayBox(peekedWord);
  }, [activeItem, peekedWord]);

  // Auto-center active target word pill inside horizontal verse ribbon without scrolling the page vertically
  useEffect(() => {
    if (!isOpen || activeTab !== 'verify' || isProposingFix) return;
    const container = ribbonRef.current;
    if (!container) return;
    const targetEl = container.querySelector<HTMLElement>('[data-ribbon-target="true"]');
    if (!targetEl) return;
    const raf = window.requestAnimationFrame(() => {
      const cRect = container.getBoundingClientRect();
      const tRect = targetEl.getBoundingClientRect();
      if (!cRect.width || !tRect.width) return;
      const delta = tRect.left + tRect.width / 2 - (cRect.left + cRect.width / 2);
      if (Math.abs(delta) > 2) {
        container.scrollLeft += delta;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeItem?.wordKey, activeTab, isOpen, isProposingFix, verseSiblingWords.length]);

  const measuredViewportAspect =
    viewportSize.w > 20 && viewportSize.h > 20 ? viewportSize.w / viewportSize.h : 1.45;

  const crop = useMemo(() => {
    if (!activeItem || !activeDisplayBox) return null;
    const extraCompareBox = unionBoxes([
      compareAiBox ? activeItem.aiBoxPct : null,
      !isProposingFix ? peekedBoxForCrop : null,
    ]);
    return computeCampaignCrop(
      activeItem,
      activeDisplayBox,
      extraCompareBox,
      folioViewMode,
      measuredViewportAspect,
    );
  }, [
    activeDisplayBox,
    activeItem,
    compareAiBox,
    folioViewMode,
    isProposingFix,
    measuredViewportAspect,
    peekedBoxForCrop,
  ]);

  const previewGeometry = useMemo(() => {
    if (!activeItem) return null;
    const box =
      (isProposingFix && draftBox) ||
      (!isProposingFix && peekedBoxForCrop) ||
      activeDisplayBox;
    if (!box) return null;
    return computeZoomPreviewCrop(box, activeItem.imageWidth, activeItem.imageHeight, 56 / 44);
  }, [activeDisplayBox, activeItem, draftBox, isProposingFix, peekedBoxForCrop]);

  const wordInsights = useMemo<WordInsightBundle | null>(() => {
    if (!activeItem) return null;
    return getWordInsights({
      originalWord: activeItem.origWord,
      ancientWord: activeItem.ancientWord,
      gloss: activeItem.gloss,
      manuscriptId: activeItem.manuscriptId,
      language: activeItem.language,
    });
  }, [activeItem]);

  const insightChipLabel = useMemo(
    () => buildInsightChipLabel(wordInsights),
    [wordInsights],
  );

  const diagnosticBadge = useMemo(
    () => (activeItem ? buildDiagnosticBadge(activeItem) : null),
    [activeItem],
  );

  const filteredVerses = useMemo(() => {
    const all = detail?.verses ?? [];
    if (verseFilter === 'needs-witness') {
      return all.filter((v) => v.proposedCount > 0 || v.flaggedCount > 0);
    }
    if (verseFilter === 'unverified') {
      return all.filter((v) => v.confirmedCount < v.totalCount);
    }
    return all;
  }, [detail, verseFilter]);

  const leaderboardRows = useMemo<CampaignLeaderboardEntry[]>(() => {
    if (leaderboardScope === 'campaign') {
      return detail?.leaderboard ?? [];
    }
    return detail?.globalLeaderboard ?? globalLeaderboardFallback;
  }, [detail, globalLeaderboardFallback, leaderboardScope]);

  const activityRows = useMemo<CampaignActivityItem[]>(() => {
    if (detail?.recentActivity && detail.recentActivity.length > 0) {
      return detail.recentActivity;
    }
    return globalActivity;
  }, [detail, globalActivity]);

  if (!isOpen) return null;

  const portalRoot = typeof document !== 'undefined' ? getModalPortalRoot() : null;
  const activeBoxKind = activeItem ? resolveBoxVisualKind(activeItem, voterUid) : 'ai';
  const coverage = getCampaignCoverageMetrics(activeCampaign);
  const awaitingSecondCount =
    activeCampaign?.proposedCount ??
    activeCampaign?.remainingProposed ??
    activeCampaign?.awaitingSecondWitnessCount ??
    0;
  const exceptionQueueCount =
    detail?.exceptionQueueCount ??
    activeCampaign?.exceptionQueueCount ??
    activeCampaign?.needsHumanWords ??
    (queueMode === 'exceptions' ? visibleQueue.length : coverage.needsHuman);
  const allQueueCount =
    detail?.allQueueCount ??
    activeCampaign?.allQueueCount ??
    Math.max(0, coverage.total - coverage.confirmed);

  const isForeignProposal = Boolean(
    activeItem &&
      activeItem.status === 'proposed' &&
      activeItem.proposedByUid !== voterUid,
  );
  const canCompareAi = Boolean(
    activeItem &&
      activeItem.status === 'proposed' &&
      activeItem.aiBoxPct &&
      activeDisplayBox &&
      (Math.abs(activeItem.aiBoxPct.x - activeDisplayBox.x) > 0.2 ||
        Math.abs(activeItem.aiBoxPct.y - activeDisplayBox.y) > 0.2),
  );

  const statusPill = activeItem
    ? buildCompactStatusPill(
        activeItem,
        activeBoxKind,
        isForeignProposal,
        isProposingFix,
        diagnosticBadge,
      )
    : null;

  const vpW = Math.max(1, viewportSize.w);
  const vpH = Math.max(1, viewportSize.h);
  const vpRatio = vpW / vpH;
  const stageRatio = crop?.stageAspect ?? vpRatio;
  let cropFrameW = vpW;
  let cropFrameH = vpH;
  if (Math.abs(vpRatio - stageRatio) > 0.01) {
    if (vpRatio > stageRatio) {
      cropFrameH = vpH;
      cropFrameW = vpH * stageRatio;
    } else {
      cropFrameW = vpW;
      cropFrameH = vpW / stageRatio;
    }
  }

  const shortCampaignTitle =
    activeCampaign?.title.replace(/\s*·.*$/, '') || 'Approve Proposed Mappings';

  return (
    <section
      className="ch-shell"
      data-testid="campaign-hub"
      aria-label="Manuscript Validation Campaign Hub"
    >
      {/* 1. Slim Unified Top Header (<= 46px + integrated 3px 3-layer coverage hairline) */}
      <header className="ch-header">
        <button
          type="button"
          className="ch-header-btn ch-back-btn"
          data-testid="ch-back-btn"
          onClick={() => {
            void hapticLight();
            onClose();
          }}
          aria-label="Back to 3D Bible"
        >
          <ChevronLeft size={15} aria-hidden="true" />
          <span className="ch-back-label">Bible</span>
        </button>

        <button
          type="button"
          className="ch-header-btn ch-campaign-pill"
          data-testid="ch-campaign-switcher-btn"
          onClick={() => {
            void hapticSelection();
            setSwitcherOpen(true);
          }}
          aria-label="Switch active campaign"
        >
          <span className="ch-campaign-pill-label">{shortCampaignTitle}</span>
          {activeCampaign && (
            <span className="ch-campaign-pill-pct">
              · {Math.round(coverage.pctAlignedOrConfirmed)}%
            </span>
          )}
          <ChevronDown size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
        </button>

        <button
          type="button"
          className="ch-header-btn ch-identity-pill"
          data-testid="ch-identity-btn"
          onClick={() => {
            void hapticSelection();
            setIdentityDraft(getStoredContributorName() ?? '');
            setIdentityError(null);
            setIdentityOpen(true);
          }}
          aria-label="Edit your display name on the witness ledger"
        >
          <Pencil size={10} aria-hidden="true" />
          <span className="ch-identity-pill-name">{displayName}</span>
        </button>

        {/* Integrated 3px bottom hairline progress bar (zero extra vertical pixels) */}
        <div
          className="ch-header-coverage-bar"
          data-testid="ch-hero-progress-track"
          role="progressbar"
          aria-valuenow={Math.round(coverage.pctAlignedOrConfirmed)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Campaign 3-layer coverage progress"
        >
          <div
            className="ch-progress-fill-confirmed"
            style={{ width: `${Math.min(100, coverage.confirmedPct)}%` }}
          />
          <div
            className="ch-progress-fill-neural"
            style={{
              width: `${Math.min(Math.max(0, 100 - coverage.confirmedPct), coverage.neuralPct)}%`,
            }}
          />
        </div>
      </header>

      {/* 2. Slim 3-Tab Bar (~36px) */}
      <nav className="ch-tabs" data-testid="ch-tabs" aria-label="Campaign views">
        <button
          type="button"
          className={`ch-tab-btn${activeTab === 'verify' ? ' is-active' : ''}`}
          data-testid="ch-tab-verify"
          onClick={() => {
            void hapticSelection();
            setActiveTab('verify');
          }}
        >
          <span>Verify</span>
          {(queueMode === 'exceptions' ? exceptionQueueCount : allQueueCount) > 0 && (
            <span className="ch-tab-count">
              {queueMode === 'exceptions' ? exceptionQueueCount : allQueueCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`ch-tab-btn${activeTab === 'verses' ? ' is-active' : ''}`}
          data-testid="ch-tab-verses"
          onClick={() => {
            void hapticSelection();
            setActiveTab('verses');
          }}
        >
          <span>Verses</span>
          {detail?.verses && <span className="ch-tab-count">{detail.verses.length}</span>}
        </button>

        <button
          type="button"
          className={`ch-tab-btn${activeTab === 'stewards' ? ' is-active' : ''}`}
          data-testid="ch-tab-stewards"
          onClick={() => {
            void hapticSelection();
            setActiveTab('stewards');
          }}
        >
          <span>Stewards</span>
        </button>
      </nav>

      {/* Main Content */}
      <main className={`ch-main${activeTab === 'verify' ? ' ch-main--verify' : ''}`}>
        {toast && (
          <div
            className={`ch-toast${
              toast.tone === 'proposal'
                ? ' is-proposal'
                : toast.tone === 'flagged'
                  ? ' is-flagged'
                  : ''
            }`}
            role="status"
            data-testid="ch-toast"
          >
            <span className="ch-toast-text">{toast.text}</span>
            {toast.actionLabel && (
              <button
                type="button"
                className="ch-toast-action"
                data-testid="ch-toast-set-name-btn"
                onClick={() => {
                  void hapticSelection();
                  markContributorPromptSeen();
                  setToast(null);
                  setIdentityDraft(getStoredContributorName() ?? '');
                  setIdentityError(null);
                  setIdentityOpen(true);
                }}
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              className="ch-toast-close"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {loading && !detail ? (
          <div className="ch-empty-queue-card">
            <h2 className="ch-empty-queue-title">Opening Manuscript Ledger…</h2>
            <p className="ch-empty-queue-body">
              Loading ancient folio alignments and live community witness progress.
            </p>
          </div>
        ) : loadError && !detail ? (
          <div className="ch-empty-queue-card">
            <h2 className="ch-empty-queue-title">Connection Paused</h2>
            <p className="ch-empty-queue-body">{loadError}</p>
            <button
              type="button"
              className="ch-dock-btn ch-dock-btn--fix"
              onClick={() => void loadCampaignData(activeSlug, { mode: queueMode })}
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* ================= TAB 1: ZERO-SCROLL VERIFY WORKSPACE ================= */}
        {activeTab === 'verify' && detail && (
          <div className="ch-verify-viewport" data-testid="ch-verify-viewport">
            {!activeItem || !crop || !activeDisplayBox ? (
              <>
                <div className="ch-verify-status-strip" data-testid="ch-verify-mode-bar">
                  <span className="ch-status-pill is-clean">
                    <span className="ch-status-pill-text">
                      {queueSwitching ? 'Updating…' : 'Queue complete'}
                    </span>
                  </span>
                  <div className="ch-seg-toggle ch-seg-toggle--compact" role="group" aria-label="Verification queue mode">
                    <button
                      type="button"
                      className={`ch-seg-btn${queueMode === 'exceptions' ? ' is-active' : ''}`}
                      data-testid="ch-mode-exceptions"
                      onClick={() => {
                        if (queueMode === 'exceptions') return;
                        void hapticSelection();
                        setFocusedWordKey(null);
                        setQueueCursor(0);
                        setSkippedKeys({});
                        setQueueMode('exceptions');
                      }}
                    >
                      Needs Eyes {exceptionQueueCount}
                    </button>
                    <button
                      type="button"
                      className={`ch-seg-btn${queueMode === 'all' ? ' is-active' : ''}`}
                      data-testid="ch-mode-all"
                      onClick={() => {
                        if (queueMode === 'all') return;
                        void hapticSelection();
                        setFocusedWordKey(null);
                        setQueueCursor(0);
                        setSkippedKeys({});
                        setQueueMode('all');
                      }}
                    >
                      All {allQueueCount}
                    </button>
                  </div>
                </div>

                <div className="ch-empty-queue-wrap">
                  <div className="ch-empty-queue-card" data-testid="ch-empty-queue">
                    <h2 className="ch-empty-queue-title">
                      {queueMode === 'exceptions'
                        ? 'All Exceptions Reviewed'
                        : 'All Queued Words Reviewed'}
                    </h2>
                    <p className="ch-empty-queue-body">
                      Thank you, {displayName}. You have reviewed every{' '}
                      {queueMode === 'exceptions' ? 'exception and scroll item' : 'open word'} in{' '}
                      <strong>{activeCampaign?.title}</strong>.
                    </p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {queueMode === 'exceptions' && allQueueCount > 0 && (
                        <button
                          type="button"
                          className="ch-dock-btn ch-dock-btn--primary"
                          onClick={() => {
                            setFocusedWordKey(null);
                            setQueueCursor(0);
                            setQueueMode('all');
                          }}
                        >
                          Review All Words ({allQueueCount})
                        </button>
                      )}
                      <button
                        type="button"
                        className="ch-dock-btn ch-dock-btn--fix"
                        onClick={() => setActiveTab('verses')}
                      >
                        Browse Verses
                      </button>
                      <button
                        type="button"
                        className="ch-dock-btn"
                        onClick={() => setSwitcherOpen(true)}
                      >
                        Switch Campaign
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Zone A: Single-Line Slim Status + Mode Strip (~28-30px) */}
                <div className="ch-verify-status-strip" data-testid="ch-verify-mode-bar">
                  <div className="ch-status-left">
                    {statusPill && (
                      <span
                        className={`ch-status-pill is-${statusPill.tone}`}
                        data-testid="ch-context-banner"
                        title={statusPill.label}
                      >
                        <span className="ch-status-pill-text">
                          {queueSwitching ? 'Updating…' : statusPill.label}
                        </span>
                      </span>
                    )}
                    {canCompareAi && !isProposingFix && (
                      <button
                        type="button"
                        className={`ch-compare-btn${compareAiBox ? ' is-active' : ''}`}
                        data-testid="ch-compare-ai-btn"
                        onClick={() => {
                          void hapticSelection();
                          setCompareAiBox((prev) => !prev);
                        }}
                        aria-label={compareAiBox ? 'Hide AI bounding box' : 'Compare AI bounding box'}
                      >
                        <Eye size={11} aria-hidden="true" />
                        <span>{compareAiBox ? 'Hide AI' : 'AI'}</span>
                      </button>
                    )}
                  </div>

                  <div
                    className="ch-seg-toggle ch-seg-toggle--compact"
                    role="group"
                    aria-label="Verification queue mode"
                  >
                    <button
                      type="button"
                      className={`ch-seg-btn${queueMode === 'exceptions' ? ' is-active' : ''}`}
                      data-testid="ch-mode-exceptions"
                      onClick={() => {
                        if (queueMode === 'exceptions') return;
                        void hapticSelection();
                        setFocusedWordKey(null);
                        setQueueCursor(0);
                        setSkippedKeys({});
                        setQueueMode('exceptions');
                      }}
                    >
                      Needs Eyes {exceptionQueueCount}
                    </button>
                    <button
                      type="button"
                      className={`ch-seg-btn${queueMode === 'all' ? ' is-active' : ''}`}
                      data-testid="ch-mode-all"
                      onClick={() => {
                        if (queueMode === 'all') return;
                        void hapticSelection();
                        setFocusedWordKey(null);
                        setQueueCursor(0);
                        setSkippedKeys({});
                        setQueueMode('all');
                      }}
                    >
                      All {allQueueCount}
                    </button>
                  </div>
                </div>

                {/* Responsive Verify Workspace Grid (1-col zero-scroll on mobile, 2-col on desktop) */}
                <div className="ch-verify-grid">
                  {/* Zone B: Flexible Manuscript Scan Canvas */}
                  <div
                    ref={viewportRef}
                    className={`ch-manuscript-viewport${
                      zoomState.zoom > 1.02 ? ' is-zoomed' : ''
                    }${isProposingFix ? ' is-editing' : ''}`}
                    data-testid="ch-manuscript-viewport"
                    data-zoom-level={zoomState.zoom.toFixed(2)}
                    data-validation-state={activeBoxKind}
                    onPointerDown={handleViewportPointerDown}
                  >
                    <div
                      className="ch-zoom-layer"
                      style={{
                        transform: `translate3d(${zoomState.panX}px, ${zoomState.panY}px, 0) scale(${zoomState.zoom})`,
                      }}
                    >
                      <div
                        className="ch-crop-frame"
                        style={{
                          width: `${cropFrameW}px`,
                          height: `${cropFrameH}px`,
                        }}
                      >
                        <div
                          ref={stageRef}
                          className="ch-pixel-stage"
                          style={{
                            width: `${(100 / crop.cropW) * 100}%`,
                            height: `${(100 / crop.cropH) * 100}%`,
                            left: `${(-crop.cropX / crop.cropW) * 100}%`,
                            top: `${(-crop.cropY / crop.cropH) * 100}%`,
                          }}
                        >
                          <img
                            src={assetUrl(activeItem.imagePath)}
                            alt={`${activeItem.manuscriptName} · ${activeItem.bookName} ${activeItem.chapter}:${activeItem.verse}`}
                            className="ch-pixel-img"
                            draggable={false}
                          />

                          {showNeighborBoxes &&
                            sameFolioSiblingWords.map((w) => {
                              const nBox = getWordDisplayBox(w);
                              if (!nBox) return null;
                              const nKind = resolveBoxVisualKind(w, voterUid);
                              const isPeeked = !isProposingFix && peekWordKey === w.wordKey;
                              const nScript = formatManuscriptScript(
                                w.ancientWord || w.origWord,
                                w.manuscriptId,
                                w.language,
                              );
                              return (
                                <div
                                  key={w.wordKey}
                                  role={isProposingFix ? undefined : 'button'}
                                  tabIndex={isProposingFix ? undefined : 0}
                                  aria-label={
                                    isProposingFix
                                      ? undefined
                                      : `Inspect ${nScript}${w.gloss ? ` (${w.gloss})` : ''}`
                                  }
                                  className={`ch-neighbor-box ${getBoxClassName(nKind)}${
                                    isPeeked ? ' is-peeked' : ''
                                  }${isProposingFix ? ' is-editing-bg' : ''}`}
                                  data-testid="ch-neighbor-box"
                                  data-word-key={w.wordKey}
                                  data-box-state={nKind}
                                  style={{
                                    left: `${nBox.x}%`,
                                    top: `${nBox.y}%`,
                                    width: `${nBox.w}%`,
                                    height: `${nBox.h}%`,
                                  }}
                                  onClick={
                                    isProposingFix
                                      ? undefined
                                      : (e) => {
                                          e.stopPropagation();
                                          if (
                                            suppressNextClickUntilRef.current > performance.now()
                                          ) {
                                            return;
                                          }
                                          void hapticSelection();
                                          setPeekWordKey((prev) =>
                                            prev === w.wordKey ? null : w.wordKey,
                                          );
                                        }
                                  }
                                  onKeyDown={
                                    isProposingFix
                                      ? undefined
                                      : (e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            void hapticSelection();
                                            setPeekWordKey((prev) =>
                                              prev === w.wordKey ? null : w.wordKey,
                                            );
                                          }
                                        }
                                  }
                                >
                                  {isPeeked && (
                                    <span
                                      className={`ch-neighbor-peek-label${
                                        nBox.y < 10 ? ' is-below' : ''
                                      }`}
                                      data-testid="ch-neighbor-peek-label"
                                    >
                                      {isHebrewWord(w) ? (
                                        <bdi dir="rtl" lang="he">
                                          {nScript}
                                        </bdi>
                                      ) : (
                                        <span>{nScript}</span>
                                      )}
                                      {w.gloss ? ` · ${w.gloss}` : ''}
                                    </span>
                                  )}
                                </div>
                              );
                            })}

                          {!isProposingFix && (
                            <>
                              {compareAiBox && activeItem.aiBoxPct && (
                                <div
                                  className="ch-box-ai-compare"
                                  data-testid="ch-ai-compare-box"
                                  style={{
                                    left: `${activeItem.aiBoxPct.x}%`,
                                    top: `${activeItem.aiBoxPct.y}%`,
                                    width: `${activeItem.aiBoxPct.w}%`,
                                    height: `${activeItem.aiBoxPct.h}%`,
                                  }}
                                >
                                  <span className="ch-box-ai-compare-tag">AI</span>
                                </div>
                              )}

                              <div
                                className={`ch-word-box ${getBoxClassName(activeBoxKind)}`}
                                data-testid="ch-active-word-box"
                                data-box-state={activeBoxKind}
                                style={{
                                  left: `${activeDisplayBox.x}%`,
                                  top: `${activeDisplayBox.y}%`,
                                  width: `${activeDisplayBox.w}%`,
                                  height: `${activeDisplayBox.h}%`,
                                }}
                              />
                            </>
                          )}

                          {isProposingFix && draftBox && (
                            <div
                              className="ch-edit-overlay"
                              data-testid="ch-edit-overlay"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (
                                  boxDragRef.current ||
                                  suppressNextClickUntilRef.current > performance.now()
                                ) {
                                  return;
                                }
                                const rect = stageRef.current?.getBoundingClientRect();
                                if (!rect || !rect.width || !rect.height) return;
                                const fullX = ((e.clientX - rect.left) / rect.width) * 100;
                                const fullY = ((e.clientY - rect.top) / rect.height) * 100;
                                setDraftBox((prev) =>
                                  prev
                                    ? clampBoxPct({
                                        x: fullX - prev.w / 2,
                                        y: fullY - prev.h / 2,
                                        w: prev.w,
                                        h: prev.h,
                                      })
                                    : prev,
                                );
                              }}
                            >
                              <div
                                className="ch-edit-box"
                                data-testid="ch-edit-box"
                                style={{
                                  left: `${draftBox.x}%`,
                                  top: `${draftBox.y}%`,
                                  width: `${draftBox.w}%`,
                                  height: `${draftBox.h}%`,
                                }}
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => {
                                  if (
                                    (e.target as HTMLElement | null)?.closest(
                                      '.ch-edit-corner, .ch-edit-edge',
                                    )
                                  ) {
                                    return;
                                  }
                                  startBoxDrag(e, 'move');
                                }}
                              >
                                <div
                                  className="ch-edit-edge is-n"
                                  data-testid="ch-edit-edge-n"
                                  onPointerDown={(e) => startBoxDrag(e, 'n')}
                                />
                                <div
                                  className="ch-edit-edge is-s"
                                  data-testid="ch-edit-edge-s"
                                  onPointerDown={(e) => startBoxDrag(e, 's')}
                                />
                                <div
                                  className="ch-edit-edge is-e"
                                  data-testid="ch-edit-edge-e"
                                  onPointerDown={(e) => startBoxDrag(e, 'e')}
                                />
                                <div
                                  className="ch-edit-edge is-w"
                                  data-testid="ch-edit-edge-w"
                                  onPointerDown={(e) => startBoxDrag(e, 'w')}
                                />
                                <div
                                  className="ch-edit-corner is-nw"
                                  data-testid="ch-edit-corner-nw"
                                  onPointerDown={(e) => startBoxDrag(e, 'nw')}
                                />
                                <div
                                  className="ch-edit-corner is-ne"
                                  data-testid="ch-edit-corner-ne"
                                  onPointerDown={(e) => startBoxDrag(e, 'ne')}
                                />
                                <div
                                  className="ch-edit-corner is-sw"
                                  data-testid="ch-edit-corner-sw"
                                  onPointerDown={(e) => startBoxDrag(e, 'sw')}
                                />
                                <div
                                  className="ch-edit-corner is-se"
                                  data-testid="ch-edit-corner-se"
                                  onPointerDown={(e) => startBoxDrag(e, 'se')}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Floating Zoom Controls (− | Reset | +) */}
                    <div className="ch-zoom-hud">
                      <div
                        className="ch-zoom-controls"
                        data-testid="ch-zoom-controls"
                        role="group"
                        aria-label="Manuscript zoom controls"
                      >
                        <button
                          type="button"
                          className="ch-zoom-btn"
                          data-testid="ch-zoom-out-btn"
                          aria-label="Zoom out"
                          disabled={zoomState.zoom <= 1.02}
                          onClick={(e) => {
                            e.stopPropagation();
                            void hapticSelection();
                            const next = zoomState.zoom / 1.35;
                            applyZoomAroundPoint(next <= 1.08 ? 1 : next);
                          }}
                        >
                          −
                        </button>
                        <button
                          type="button"
                          className="ch-zoom-readout"
                          data-testid="ch-zoom-reset-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (zoomState.zoom <= 1.02) return;
                            void hapticLight();
                            updateZoomState(DEFAULT_ZOOM);
                          }}
                        >
                          {zoomState.zoom > 1.02
                            ? `${zoomState.zoom.toFixed(1)}×`
                            : '1×'}
                        </button>
                        <button
                          type="button"
                          className="ch-zoom-btn"
                          data-testid="ch-zoom-in-btn"
                          aria-label="Zoom in"
                          disabled={zoomState.zoom >= 4.95}
                          onClick={(e) => {
                            e.stopPropagation();
                            void hapticSelection();
                            applyZoomAroundPoint(zoomState.zoom * 1.38);
                          }}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="ch-canvas-right-hud">
                      <button
                        type="button"
                        className={`ch-neighbors-toggle${showNeighborBoxes ? ' is-active' : ''}`}
                        data-testid="ch-neighbors-toggle"
                        aria-pressed={showNeighborBoxes}
                        aria-label={
                          showNeighborBoxes
                            ? 'Hide surrounding verse words'
                            : 'Show surrounding verse words'
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          void hapticSelection();
                          setShowNeighborBoxes((prev) => !prev);
                        }}
                      >
                        <Layers size={10} aria-hidden="true" />
                        <span>Words</span>
                      </button>

                      <button
                        type="button"
                        className="ch-folio-toggle"
                        data-testid="ch-folio-mode-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          void hapticSelection();
                          setFolioViewMode((m) => (m === 'zoomed' ? 'full' : 'zoomed'));
                        }}
                      >
                        {folioViewMode === 'zoomed' ? (
                          <>
                            <Maximize2 size={10} aria-hidden="true" />
                            <span>Full Folio</span>
                          </>
                        ) : (
                          <>
                            <ZoomIn size={10} aria-hidden="true" />
                            <span>Focus</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Right / Bottom Info Column: Zone C (Target Word + Context) + Zone D (Pinned Action Dock) */}
                  <div className="ch-verify-info-col">
                    {/* Zone C: Compact Target Word + Context Strip + Interactive Verse Ribbon */}
                    <div
                      className={`ch-word-context-card${isProposingFix ? ' is-editing' : ''}`}
                      data-testid="ch-verse-header"
                    >
                      {isProposingFix ? (
                        <div className="ch-edit-hint-row">
                          <div className="ch-edit-hint-copy">
                            <span className="ch-edit-hint-label">
                              Drag or resize the box around{' '}
                              {isHebrewWord(activeItem) ? (
                                <bdi dir="rtl" lang="he" className="ch-target-script is-hebrew is-inline">
                                  {activeItem.ancientWord || activeItem.origWord}
                                </bdi>
                              ) : (
                                <span className="ch-target-script is-greek is-inline">
                                  {formatManuscriptScript(
                                    activeItem.ancientWord || activeItem.origWord,
                                    activeItem.manuscriptId,
                                    activeItem.language,
                                  )}
                                </span>
                              )}
                              {activeItem.gloss ? ` (“${activeItem.gloss}”)` : ''}
                            </span>
                            <button
                              type="button"
                              className="ch-edit-unreadable-btn"
                              data-testid="ch-edit-unreadable-btn"
                              disabled={submitting}
                              onClick={() => {
                                void hapticSelection();
                                void handleVote('unreadable');
                              }}
                            >
                              Too hard to read?
                            </button>
                          </div>
                          {previewGeometry && (
                            <div className="ch-preview-frame-mini" data-testid="ch-zoom-preview" aria-hidden="true">
                              <div
                                className="ch-preview-stage"
                                style={{
                                  width: `${(100 / previewGeometry.cropW) * 100}%`,
                                  height: `${(100 / previewGeometry.cropH) * 100}%`,
                                  left: `${(-previewGeometry.cropX / previewGeometry.cropW) * 100}%`,
                                  top: `${(-previewGeometry.cropY / previewGeometry.cropH) * 100}%`,
                                }}
                              >
                                <img
                                  src={assetUrl(activeItem.imagePath)}
                                  alt=""
                                  className="ch-pixel-img"
                                  draggable={false}
                                />
                              </div>
                              <div
                                className="ch-preview-box-guide"
                                style={{
                                  left: `${previewGeometry.guideLeftPct}%`,
                                  top: `${previewGeometry.guideTopPct}%`,
                                  width: `${previewGeometry.guideWidthPct}%`,
                                  height: `${previewGeometry.guideHeightPct}%`,
                                }}
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="ch-context-row">
                            <div className="ch-context-main">
                              {peekedWord ? (
                                <>
                                  {(() => {
                                    const peekStatus = getPeekStatusInfo(peekedWord, voterUid);
                                    const peekOnOtherFolio = Boolean(
                                      peekedWord.imagePath &&
                                        activeItem.imagePath &&
                                        peekedWord.imagePath !== activeItem.imagePath,
                                    );
                                    return (
                                      <>
                                        <div className="ch-verse-meta-row">
                                          <span className="ch-peek-meta-left">
                                            <span
                                              className={`ch-peek-status-badge is-${peekStatus.tone}`}
                                              data-testid="ch-peek-status"
                                            >
                                              {peekStatus.label}
                                            </span>
                                            {peekOnOtherFolio && (
                                              <span className="ch-peek-folio-note">
                                                Other folio
                                              </span>
                                            )}
                                          </span>
                                          <span className="ch-verse-meta-actions">
                                            <button
                                              type="button"
                                              className="ch-peek-action-btn"
                                              data-testid="ch-peek-clear-btn"
                                              onClick={() => {
                                                void hapticSelection();
                                                setPeekWordKey(null);
                                              }}
                                            >
                                              ← Target
                                            </button>
                                            <button
                                              type="button"
                                              className="ch-peek-action-btn is-primary"
                                              data-testid="ch-peek-verify-btn"
                                              onClick={() => {
                                                void hapticSelection();
                                                setPeekWordKey(null);
                                                setFocusedWordKey(peekedWord.wordKey);
                                              }}
                                            >
                                              Verify this
                                            </button>
                                          </span>
                                        </div>

                                        <div className="ch-target-row">
                                          <div className="ch-target-script-group">
                                            {isHebrewWord(peekedWord) ? (
                                              <bdi
                                                dir="rtl"
                                                lang="he"
                                                className="ch-target-script is-hebrew"
                                              >
                                                {peekedWord.ancientWord || peekedWord.origWord}
                                              </bdi>
                                            ) : (
                                              <span className="ch-target-script is-greek">
                                                {formatManuscriptScript(
                                                  peekedWord.ancientWord || peekedWord.origWord,
                                                  peekedWord.manuscriptId,
                                                  peekedWord.language,
                                                )}
                                              </span>
                                            )}
                                            {peekedWord.translit && (
                                              <span className="ch-target-translit">
                                                {peekedWord.translit}
                                              </span>
                                            )}
                                            {peekedWord.gloss && (
                                              <span className="ch-target-gloss">
                                                “{peekedWord.gloss}”
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </>
                                    );
                                  })()}
                                </>
                              ) : (
                                <>
                                  <div className="ch-verse-meta-row">
                                    <span className="ch-verse-ref" data-testid="ch-verse-ref">
                                      {activeItem.bookName} {activeItem.chapter}:{activeItem.verse} ·{' '}
                                      {activeItem.manuscriptName}
                                    </span>
                                    <span className="ch-verse-meta-actions">
                                      <button
                                        type="button"
                                        className="ch-verse-drawer-btn"
                                        data-testid="ch-open-verse-insight-btn"
                                        onClick={() => {
                                          void hapticSelection();
                                          setInsightOpen(true);
                                        }}
                                        aria-label="Open full verse and word insight"
                                      >
                                        <BookOpen size={10} aria-hidden="true" />
                                        <span>Verse</span>
                                      </button>
                                      {wordInsights && insightChipLabel && (
                                        <button
                                          type="button"
                                          className="ch-insight-chip"
                                          data-testid="ch-insight-chip"
                                          onClick={() => {
                                            void hapticSelection();
                                            setInsightOpen(true);
                                          }}
                                        >
                                          <Sparkles size={10} aria-hidden="true" />
                                          <span>Insight</span>
                                        </button>
                                      )}
                                    </span>
                                  </div>

                                  <div className="ch-target-row">
                                    <div className="ch-target-script-group">
                                      {isHebrewWord(activeItem) ? (
                                        <bdi dir="rtl" lang="he" className="ch-target-script is-hebrew">
                                          {activeItem.ancientWord || activeItem.origWord}
                                        </bdi>
                                      ) : (
                                        <span className="ch-target-script is-greek">
                                          {formatManuscriptScript(
                                            activeItem.ancientWord || activeItem.origWord,
                                            activeItem.manuscriptId,
                                            activeItem.language,
                                          )}
                                        </span>
                                      )}
                                      {activeItem.translit && (
                                        <span className="ch-target-translit">{activeItem.translit}</span>
                                      )}
                                      {activeItem.gloss && (
                                        <span className="ch-target-gloss">“{activeItem.gloss}”</span>
                                      )}
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>

                            {previewGeometry && (
                              <div
                                className="ch-preview-frame-mini"
                                data-testid="ch-zoom-preview"
                                aria-hidden="true"
                              >
                                <div
                                  className="ch-preview-stage"
                                  style={{
                                    width: `${(100 / previewGeometry.cropW) * 100}%`,
                                    height: `${(100 / previewGeometry.cropH) * 100}%`,
                                    left: `${(-previewGeometry.cropX / previewGeometry.cropW) * 100}%`,
                                    top: `${(-previewGeometry.cropY / previewGeometry.cropH) * 100}%`,
                                  }}
                                >
                                  <img
                                    src={assetUrl(activeItem.imagePath)}
                                    alt=""
                                    className="ch-pixel-img"
                                    draggable={false}
                                  />
                                </div>
                                <div
                                  className="ch-preview-box-guide"
                                  style={{
                                    left: `${previewGeometry.guideLeftPct}%`,
                                    top: `${previewGeometry.guideTopPct}%`,
                                    width: `${previewGeometry.guideWidthPct}%`,
                                    height: `${previewGeometry.guideHeightPct}%`,
                                  }}
                                />
                              </div>
                            )}
                          </div>

                          {activeItem.fullVerseEn && (
                            <button
                              type="button"
                              className="ch-english-verse-btn"
                              onClick={() => {
                                void hapticSelection();
                                setInsightOpen(true);
                              }}
                              aria-label="Open full verse and word insight"
                            >
                              <span className="ch-english-verse ch-english-verse--clamped">
                                {renderHighlightedEnglishVerse(
                                  activeItem.fullVerseEn,
                                  activeItem.englishPhrase,
                                  activeItem.gloss,
                                )}
                              </span>
                            </button>
                          )}

                          {verseSiblingWords.length > 0 && (
                            <div
                              ref={ribbonRef}
                              className="ch-verse-ribbon"
                              data-testid="ch-verse-ribbon"
                              dir={isHebrewWord(activeItem) ? 'rtl' : 'ltr'}
                              role="group"
                              aria-label="Verse word order"
                            >
                              {verseSiblingWords.map((w) => {
                                const isTarget = w.wordKey === activeItem.wordKey;
                                const isPeeked = !isTarget && peekWordKey === w.wordKey;
                                const rKind = resolveBoxVisualKind(w, voterUid);
                                const rScript = formatManuscriptScript(
                                  w.ancientWord || w.origWord,
                                  w.manuscriptId,
                                  w.language,
                                );
                                return (
                                  <button
                                    key={w.wordKey}
                                    type="button"
                                    data-testid="ch-ribbon-pill"
                                    data-word-key={w.wordKey}
                                    data-ribbon-target={isTarget ? 'true' : undefined}
                                    aria-current={isTarget ? 'true' : undefined}
                                    aria-label={`${rScript}${w.gloss ? ` (${w.gloss})` : ''}`}
                                    className={`ch-ribbon-pill${isTarget ? ' is-target' : ''}${
                                      isPeeked ? ' is-peeked' : ''
                                    }`}
                                    onClick={() => {
                                      void hapticSelection();
                                      if (isTarget) {
                                        setPeekWordKey(null);
                                      } else {
                                        setPeekWordKey((prev) =>
                                          prev === w.wordKey ? null : w.wordKey,
                                        );
                                      }
                                    }}
                                  >
                                    <span
                                      className={`ch-ribbon-dot is-${rKind}`}
                                      aria-hidden="true"
                                    />
                                    <span className="ch-ribbon-script">{rScript}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Zone D: Pinned Bottom Action Dock (0.0px layout shift) */}
                    <div className="ch-action-dock" data-testid="ch-action-dock">
                      {isProposingFix ? (
                        <>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--proposal-save"
                            data-testid="ch-save-proposal-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticMedium();
                              void handleVote('fix', draftBox);
                            }}
                          >
                            <Check size={14} aria-hidden="true" />
                            <span>{submitting ? 'Saving…' : 'Save Fix'}</span>
                          </button>
                          <button
                            type="button"
                            className="ch-dock-btn"
                            data-testid="ch-reset-proposal-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticSelection();
                              setDraftBox(clampBoxPct(activeDisplayBox));
                            }}
                          >
                            <RotateCcw size={13} aria-hidden="true" />
                            <span>Reset</span>
                          </button>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--skip"
                            data-testid="ch-cancel-proposal-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticLight();
                              setIsProposingFix(false);
                              setDraftBox(null);
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : isForeignProposal ? (
                        <>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--primary"
                            data-testid="ch-confirm-proposal-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticMedium();
                              void handleVote('yes');
                            }}
                          >
                            <Check size={14} aria-hidden="true" />
                            <span>Confirm 2nd</span>
                          </button>
                          <button
                            ref={flagBtnRef}
                            type="button"
                            className={`ch-dock-btn ch-dock-btn--flag${
                              flagMenuOpen ? ' is-open' : ''
                            }`}
                            data-testid="ch-flag-btn"
                            disabled={submitting}
                            aria-haspopup="menu"
                            aria-expanded={flagMenuOpen}
                            aria-label="Flag box or mark scroll hard to read"
                            onClick={() => {
                              void hapticSelection();
                              if (flagMenuOpen) {
                                setFlagMenuOpen(false);
                                return;
                              }
                              const btnRect = flagBtnRef.current?.getBoundingClientRect();
                              const isBody = !portalRoot || portalRoot === document.body;
                              const rootRect = isBody
                                ? {
                                    left: 0,
                                    width:
                                      typeof window !== 'undefined' ? window.innerWidth : 375,
                                    bottom:
                                      typeof window !== 'undefined' ? window.innerHeight : 667,
                                  }
                                : portalRoot.getBoundingClientRect();
                              if (btnRect) {
                                const menuW = Math.min(286, rootRect.width - 20);
                                const rawLeft =
                                  btnRect.left - rootRect.left + btnRect.width / 2 - menuW / 2;
                                const left = clamp(
                                  rawLeft,
                                  10,
                                  Math.max(10, rootRect.width - menuW - 10),
                                );
                                const bottom = Math.max(64, rootRect.bottom - btnRect.top + 8);
                                setFlagMenuPos({ bottom, left });
                              } else {
                                setFlagMenuPos({ bottom: 68, left: 10 });
                              }
                              setFlagMenuOpen(true);
                            }}
                          >
                            <ThumbsDown size={13} aria-hidden="true" />
                            <span>Flag</span>
                          </button>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--fix"
                            data-testid="ch-adjust-proposal-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticSelection();
                              const openFixEditor = () => {
                                setFlagMenuOpen(false);
                                setDraftBox(clampBoxPct(activeDisplayBox));
                                setIsProposingFix(true);
                              };
                              if (onBeforeFirstFix) {
                                onBeforeFirstFix(openFixEditor);
                              } else {
                                openFixEditor();
                              }
                            }}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            <span>Adjust</span>
                          </button>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--skip"
                            data-testid="ch-skip-btn"
                            disabled={submitting}
                            onClick={handleSkipItem}
                          >
                            Skip
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--primary"
                            data-testid="ch-accurate-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticMedium();
                              void handleVote('yes');
                            }}
                          >
                            <Check size={14} aria-hidden="true" />
                            <span>Accurate</span>
                          </button>
                          <button
                            ref={flagBtnRef}
                            type="button"
                            className={`ch-dock-btn ch-dock-btn--flag${
                              flagMenuOpen ? ' is-open' : ''
                            }`}
                            data-testid="ch-flag-btn"
                            disabled={submitting}
                            aria-haspopup="menu"
                            aria-expanded={flagMenuOpen}
                            aria-label="Flag box or mark scroll hard to read"
                            onClick={() => {
                              void hapticSelection();
                              if (flagMenuOpen) {
                                setFlagMenuOpen(false);
                                return;
                              }
                              const btnRect = flagBtnRef.current?.getBoundingClientRect();
                              const isBody = !portalRoot || portalRoot === document.body;
                              const rootRect = isBody
                                ? {
                                    left: 0,
                                    width:
                                      typeof window !== 'undefined' ? window.innerWidth : 375,
                                    bottom:
                                      typeof window !== 'undefined' ? window.innerHeight : 667,
                                  }
                                : portalRoot.getBoundingClientRect();
                              if (btnRect) {
                                const menuW = Math.min(286, rootRect.width - 20);
                                const rawLeft =
                                  btnRect.left - rootRect.left + btnRect.width / 2 - menuW / 2;
                                const left = clamp(
                                  rawLeft,
                                  10,
                                  Math.max(10, rootRect.width - menuW - 10),
                                );
                                const bottom = Math.max(64, rootRect.bottom - btnRect.top + 8);
                                setFlagMenuPos({ bottom, left });
                              } else {
                                setFlagMenuPos({ bottom: 68, left: 10 });
                              }
                              setFlagMenuOpen(true);
                            }}
                          >
                            <ThumbsDown size={13} aria-hidden="true" />
                            <span>Flag</span>
                          </button>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--fix"
                            data-testid="ch-propose-fix-btn"
                            disabled={submitting}
                            onClick={() => {
                              void hapticSelection();
                              const openFixEditor = () => {
                                setFlagMenuOpen(false);
                                setDraftBox(clampBoxPct(activeDisplayBox));
                                setIsProposingFix(true);
                              };
                              if (onBeforeFirstFix) {
                                onBeforeFirstFix(openFixEditor);
                              } else {
                                openFixEditor();
                              }
                            }}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            <span>Fix</span>
                          </button>
                          <button
                            type="button"
                            className="ch-dock-btn ch-dock-btn--skip"
                            data-testid="ch-skip-btn"
                            disabled={submitting}
                            onClick={handleSkipItem}
                          >
                            Skip
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= TAB 2: VERSES ================= */}
        {activeTab === 'verses' && detail && (
          <div className="ch-verses-wrap" data-testid="ch-verses-board">
            {/* Full 3-Layer Coverage Summary Card (scrolls cleanly inside Verses tab) */}
            <section className="ch-coverage-card" data-testid="ch-hero-strip">
              <div className="ch-hero-top">
                <span className="ch-season-tag">
                  {activeCampaign ? getCampaignFocusPill(activeCampaign) : 'COMMUNITY 2ND WITNESS'}
                </span>
                <span className="ch-hero-progress-label" data-testid="ch-hero-progress-label">
                  {activeCampaign
                    ? `${coverage.pctAlignedOrConfirmed}% aligned · ${coverage.confirmed}/${coverage.total} confirmed`
                    : 'Loading campaign progress…'}
                </span>
              </div>

              <div className="ch-progress-track">
                <div
                  className="ch-progress-fill-confirmed"
                  style={{ width: `${Math.min(100, coverage.confirmedPct)}%` }}
                />
                <div
                  className="ch-progress-fill-neural"
                  style={{
                    width: `${Math.min(Math.max(0, 100 - coverage.confirmedPct), coverage.neuralPct)}%`,
                  }}
                />
              </div>

              <div className="ch-hero-legend-row" data-testid="ch-coverage-legend">
                <span className="ch-legend-item">
                  <span className="ch-legend-dot is-confirmed" aria-hidden="true" />
                  <span>{coverage.confirmed} Human Confirmed</span>
                </span>
                <span className="ch-legend-item">
                  <span className="ch-legend-dot is-neural" aria-hidden="true" />
                  <span>{coverage.neuralAligned} Neural-Aligned (Kraken CTC)</span>
                </span>
                <span className="ch-legend-item">
                  <span className="ch-legend-dot is-needs-eyes" aria-hidden="true" />
                  <span>{coverage.needsHuman} Needs Human Eyes</span>
                </span>
              </div>

              <div className="ch-hero-counters">
                <button
                  type="button"
                  className="ch-awaiting-pill"
                  data-testid="ch-awaiting-pill"
                  onClick={() => {
                    void hapticSelection();
                    setFocusedWordKey(null);
                    setQueueCursor(0);
                    setQueueMode('exceptions');
                    setActiveTab('verify');
                  }}
                >
                  <span className="ch-awaiting-dot" aria-hidden="true" />
                  <span>
                    {awaitingSecondCount}{' '}
                    {awaitingSecondCount === 1
                      ? 'proposal awaiting a 2nd witness'
                      : 'proposals awaiting a 2nd witness'}
                  </span>
                </button>

                <span className="ch-contrib-stat">
                  <Users size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                  {activeCampaign?.contributorCount ?? 0} contributors
                </span>
              </div>
            </section>
            <div className="ch-filter-row" role="group" aria-label="Filter verses">
              <button
                type="button"
                className={`ch-filter-pill${verseFilter === 'all' ? ' is-active' : ''}`}
                onClick={() => setVerseFilter('all')}
              >
                All Verses ({detail.verses.length})
              </button>
              <button
                type="button"
                className={`ch-filter-pill${verseFilter === 'needs-witness' ? ' is-active' : ''}`}
                onClick={() => setVerseFilter('needs-witness')}
              >
                Awaiting 2nd Witness
              </button>
              <button
                type="button"
                className={`ch-filter-pill${verseFilter === 'unverified' ? ' is-active' : ''}`}
                onClick={() => setVerseFilter('unverified')}
              >
                In Progress
              </button>
            </div>

            {filteredVerses.map((v) => {
              const verseKey = `${v.bookId}-${v.chapter}-${v.verse}`;
              const vm = getVerseCoverageMetrics(v);
              const isApproving = approvingVerseKey === verseKey;
              const allCleanWitnessed =
                v.words.length > 0 && vm.unvotedCleanWords.length === 0;

              const jumpToVerse = () => {
                const target =
                  v.words.find((w) => w.status === 'proposed') ??
                  v.words.find(
                    (w) =>
                      w.status !== 'validated' &&
                      (w.flagged ||
                        w.moeTier === 'tier2_needs_review' ||
                        w.moeTier === 'tier3_approximate' ||
                        w.moeTier === 'dss_cv_ocr'),
                  ) ??
                  v.words.find((w) => w.status !== 'validated') ??
                  v.words[0];
                if (!target) return;
                void hapticSelection();
                setFocusedWordKey(target.wordKey);
                setActiveTab('verify');
              };

              return (
                <article
                  key={verseKey}
                  className="ch-verse-board-card"
                  data-testid="ch-verse-card"
                >
                  <button
                    type="button"
                    className="ch-verse-board-head"
                    onClick={jumpToVerse}
                  >
                    <span className="ch-verse-board-title">{v.ref}</span>
                    <span className="ch-verse-board-stats">
                      <span>
                        {vm.confirmedCount} confirmed · {vm.neuralAlignedCount} neural-aligned ·{' '}
                        {vm.needsHumanCount} exceptions
                      </span>
                      {v.proposedCount > 0 && (
                        <span style={{ color: '#7dd3fc' }}>· {v.proposedCount} proposed</span>
                      )}
                      <ArrowRight size={13} aria-hidden="true" />
                    </span>
                  </button>

                  <div className="ch-progress-track">
                    <div
                      className="ch-progress-fill-confirmed"
                      style={{ width: `${Math.min(100, vm.confirmedPct)}%` }}
                    />
                    <div
                      className="ch-progress-fill-neural"
                      style={{
                        width: `${Math.min(Math.max(0, 100 - vm.confirmedPct), vm.neuralPct)}%`,
                      }}
                    />
                  </div>

                  {v.fullVerseEn && <p className="ch-verse-board-en">{v.fullVerseEn}</p>}

                  {vm.neuralAlignedCount > 0 && (
                    <div className="ch-verse-batch-row">
                      <button
                        type="button"
                        className="ch-approve-verse-btn"
                        data-testid="ch-approve-verse-btn"
                        disabled={isApproving || allCleanWitnessed}
                        onClick={() => {
                          void hapticMedium();
                          void handleApproveCleanVerse(v);
                        }}
                      >
                        <span>
                          {isApproving
                            ? 'Approving…'
                            : allCleanWitnessed
                              ? '✓ Clean Words Witnessed'
                              : '✓ Approve Clean Verse'}
                        </span>
                      </button>
                      <span className="ch-verse-batch-hint">
                        {vm.unvotedCleanWords.length > 0
                          ? `${vm.unvotedCleanWords.length} clean Kraken words`
                          : `${vm.neuralAlignedCount} clean Kraken words`}
                      </span>
                    </div>
                  )}

                  <div className="ch-verse-word-chips">
                    {v.words.map((w) => {
                      const chipScript = formatManuscriptScript(
                        w.ancientWord || w.origWord,
                        w.manuscriptId,
                        w.language,
                      );
                      return (
                        <button
                          key={w.wordKey}
                          type="button"
                          className={`ch-word-chip ${getVerseChipClass(w, voterUid)}`}
                          data-testid="ch-verse-word-chip"
                          aria-label={`${chipScript} — ${w.gloss} (${w.displayState})`}
                          onClick={() => {
                            void hapticSelection();
                            setFocusedWordKey(w.wordKey);
                            setActiveTab('verify');
                          }}
                        >
                          {isHebrewWord(w) ? (
                            <bdi dir="rtl" lang="he">
                              {chipScript}
                            </bdi>
                          ) : (
                            <span>{chipScript}</span>
                          )}
                          {w.gloss && <span className="ch-word-chip-gloss">{w.gloss}</span>}
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* ================= TAB 3: STEWARDS ================= */}
        {activeTab === 'stewards' && (
          <div className="ch-stewards-wrap" data-testid="ch-stewards-board">
            {/* Concise Campaign Coverage Summary */}
            <section className="ch-coverage-card ch-coverage-card--compact" data-testid="ch-stewards-coverage">
              <div className="ch-hero-top">
                <span className="ch-season-tag">
                  {activeCampaign ? getCampaignFocusPill(activeCampaign) : 'Active Campaign'}
                </span>
                <span className="ch-hero-progress-label">
                  {coverage.pctAlignedOrConfirmed}% aligned · {coverage.confirmed}/{coverage.total}
                </span>
              </div>
              <div className="ch-progress-track">
                <div
                  className="ch-progress-fill-confirmed"
                  style={{ width: `${Math.min(100, coverage.confirmedPct)}%` }}
                />
                <div
                  className="ch-progress-fill-neural"
                  style={{
                    width: `${Math.min(Math.max(0, 100 - coverage.confirmedPct), coverage.neuralPct)}%`,
                  }}
                />
              </div>
              <div className="ch-hero-counters">
                <span className="ch-switcher-desc">
                  {coverage.confirmed} confirmed · {coverage.neuralAligned} neural-aligned ·{' '}
                  {coverage.needsHuman} need eyes
                </span>
                <span className="ch-contrib-stat">
                  <Users size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} aria-hidden="true" />
                  {activeCampaign?.contributorCount ?? 0} contributors
                </span>
              </div>
            </section>

            {/* Leaderboard */}
            <section className="ch-card" data-testid="ch-leaderboard">
              <div className="ch-card-head">
                <h2 className="ch-card-title">Stewards Leaderboard</h2>
                <div className="ch-seg-toggle" role="group" aria-label="Leaderboard scope">
                  <button
                    type="button"
                    className={`ch-seg-btn${leaderboardScope === 'campaign' ? ' is-active' : ''}`}
                    onClick={() => setLeaderboardScope('campaign')}
                  >
                    This Campaign
                  </button>
                  <button
                    type="button"
                    className={`ch-seg-btn${leaderboardScope === 'all-time' ? ' is-active' : ''}`}
                    onClick={() => setLeaderboardScope('all-time')}
                  >
                    All-Time
                  </button>
                </div>
              </div>

              {leaderboardRows.length === 0 ? (
                <p className="ch-empty-queue-body" style={{ textAlign: 'left' }}>
                  No steward contributions recorded in this campaign yet. Confirm or propose a
                  word to sign the first entry on the ledger.
                </p>
              ) : (
                <table className="ch-lb-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Steward</th>
                      <th className="is-num">Confirmed</th>
                      <th className="is-num">Proposals</th>
                      <th className="is-num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboardRows.map((row) => {
                      const isYou = row.voterUid === voterUid;
                      const confirmed =
                        leaderboardScope === 'campaign'
                          ? (row.campaignConfirmations ?? row.confirmationsCount)
                          : row.confirmationsCount;
                      const proposals =
                        leaderboardScope === 'campaign'
                          ? (row.campaignProposals ?? row.proposalsCount)
                          : row.proposalsCount;
                      const total =
                        leaderboardScope === 'campaign'
                          ? (row.campaignVerifications ?? row.verificationsCount)
                          : row.verificationsCount;
                      return (
                        <tr key={row.voterUid} className={`ch-lb-row${isYou ? ' is-you' : ''}`}>
                          <td>{row.rank}</td>
                          <td>
                            <span>{row.displayName}</span>
                            {isYou && <span className="ch-you-badge">You</span>}
                          </td>
                          <td className="is-num">{confirmed}</td>
                          <td className="is-num">{proposals}</td>
                          <td className="is-num">{total}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {myProfile &&
                !leaderboardRows.some((r) => r.voterUid === voterUid) && (
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--ch-ink-muted)',
                      paddingTop: 4,
                      borderTop: '1px solid var(--ch-border)',
                    }}
                  >
                    Your ledger stats ({displayName}):{' '}
                    <strong style={{ color: 'var(--ch-gold)' }}>
                      {myProfile.verificationsCount} total
                    </strong>{' '}
                    · {myProfile.confirmationsCount} confirmed · {myProfile.proposalsCount}{' '}
                    proposals
                  </div>
                )}
            </section>

            {/* Live Witness Ledger */}
            <section className="ch-card" data-testid="ch-activity-feed">
              <div className="ch-card-head">
                <h2 className="ch-card-title">Live Witness Ledger</h2>
                <span className="ch-season-tag">Recent Activity</span>
              </div>

              {activityRows.length === 0 ? (
                <p className="ch-empty-queue-body" style={{ textAlign: 'left' }}>
                  Recent confirmations and proposals will appear here in real time.
                </p>
              ) : (
                <div className="ch-activity-list">
                  {activityRows.slice(0, 12).map((act) => (
                    <div key={act.id} className="ch-activity-item">
                      <span>{act.message}</span>
                      <span className="ch-activity-time">
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Open-Science CC0-1.0 Scripture Pixels Archive Card */}
            <section className="ch-card ch-spix-card" data-testid="ch-spix-export-card">
              <div className="ch-card-head">
                <h2 className="ch-card-title">Open-Science Archive</h2>
                <span className="ch-season-tag">CC0-1.0 · .spix.json</span>
              </div>
              <p className="ch-spix-body">
                Every 2-witness confirmation strengthens the open CC0-1.0 Scripture Pixels (
                <code>.spix.json</code>) archive for Bible scholars worldwide.
              </p>
              <div className="ch-spix-actions">
                <a
                  href={getSpixPatchExportUrl(activeCampaign?.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="ch-spix-btn ch-spix-btn--primary"
                  data-testid="ch-spix-download-link"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Download .spix.json Patch</span>
                </a>
                <a
                  href="https://github.com/joeyspinny/scripture-pixels"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ch-spix-btn"
                  data-testid="ch-spix-repo-link"
                >
                  <span>joeyspinny/scripture-pixels</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </section>

            {/* Quiet Secondary Card: Classic Timed Expedition */}
            {onOpenClassicExpedition && (
              <div className="ch-expedition-card" data-testid="ch-classic-expedition-card">
                <div className="ch-expedition-copy">
                  <span className="ch-expedition-title">Scroll Seek Expedition</span>
                  <span className="ch-expedition-sub">
                    Prefer a timed speed-hunt through the Library of Alexandria?
                  </span>
                </div>
                <button
                  type="button"
                  className="ch-expedition-btn"
                  data-testid="ch-open-expedition-btn"
                  onClick={() => {
                    void hapticSelection();
                    onOpenClassicExpedition();
                  }}
                >
                  <Compass size={14} aria-hidden="true" />
                  <span>Play Timed Scroll Seek Expedition</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ================= PORTALED CAMPAIGN SWITCHER SHEET ================= */}
      {switcherOpen &&
        portalRoot &&
        createPortal(
          <div
            className="ch-modal-backdrop"
            data-testid="ch-campaign-switcher-sheet"
            onClick={() => setSwitcherOpen(false)}
          >
            <div
              className="ch-modal-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Choose verification campaign"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ch-modal-head">
                <h2 className="ch-modal-title">Scripture Pixels Campaigns</h2>
                <button
                  type="button"
                  className="ch-modal-close"
                  onClick={() => setSwitcherOpen(false)}
                  aria-label="Close campaign switcher"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="ch-hero-legend-row" aria-label="Coverage progress legend">
                <span className="ch-legend-item">
                  <span className="ch-legend-dot is-confirmed" aria-hidden="true" />
                  <span>Human Confirmed</span>
                </span>
                <span className="ch-legend-item">
                  <span className="ch-legend-dot is-neural" aria-hidden="true" />
                  <span>Neural-Aligned (Kraken CTC)</span>
                </span>
                <span className="ch-legend-item">
                  <span className="ch-legend-dot is-needs-eyes" aria-hidden="true" />
                  <span>Needs Human Eyes</span>
                </span>
              </div>

              {campaigns.map((camp) => {
                const isSelected = camp.slug === activeSlug;
                const cCov = getCampaignCoverageMetrics(camp);
                return (
                  <button
                    key={camp.slug}
                    type="button"
                    className={`ch-switcher-item${isSelected ? ' is-selected' : ''}`}
                    data-testid={`ch-switch-${camp.slug}`}
                    onClick={() => {
                      void hapticSelection();
                      setActiveSlug(camp.slug);
                      setQueueMode('exceptions');
                      setFocusedWordKey(null);
                      setQueueCursor(0);
                      setSkippedKeys({});
                      setSwitcherOpen(false);
                    }}
                  >
                    <div className="ch-switcher-top">
                      <span className="ch-season-tag">{getCampaignFocusPill(camp)}</span>
                      <span className="ch-switcher-pct">
                        {cCov.pctAlignedOrConfirmed}% aligned · {cCov.confirmed}/{cCov.total}
                      </span>
                    </div>
                    <span className="ch-switcher-name">{camp.title}</span>
                    <div className="ch-progress-track">
                      <div
                        className="ch-progress-fill-confirmed"
                        style={{ width: `${Math.min(100, cCov.confirmedPct)}%` }}
                      />
                      <div
                        className="ch-progress-fill-neural"
                        style={{
                          width: `${Math.min(Math.max(0, 100 - cCov.confirmedPct), cCov.neuralPct)}%`,
                        }}
                      />
                    </div>
                    <p className="ch-switcher-desc">
                      {cCov.confirmed} confirmed · {cCov.neuralAligned} neural-aligned ·{' '}
                      {cCov.needsHuman} need eyes · {camp.contributorCount} contributors
                      {camp.awaitingSecondWitnessCount > 0
                        ? ` · ${camp.awaitingSecondWitnessCount} awaiting 2nd witness`
                        : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>,
          portalRoot,
        )}

      {/* ================= PORTALED CONTRIBUTOR IDENTITY SHEET ================= */}
      {identityOpen &&
        portalRoot &&
        createPortal(
          <div
            className="ch-modal-backdrop"
            data-testid="ch-identity-sheet"
            onClick={() => setIdentityOpen(false)}
          >
            <form
              className="ch-modal-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Your name on the witness ledger"
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setIdentitySaving(true);
                await handleSaveInlineName(identityDraft);
                setIdentitySaving(false);
              }}
            >
              <div className="ch-modal-head">
                <h2 className="ch-modal-title">Your Name on the Ledger</h2>
                <button
                  type="button"
                  className="ch-modal-close"
                  onClick={() => setIdentityOpen(false)}
                  aria-label="Close name editor"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="ch-switcher-desc" style={{ fontSize: 12.5 }}>
                Your name appears alongside your confirmations and box proposals (for example,
                “Proposed by Joey S.”). No account or password is required.
              </p>

              <input
                type="text"
                className="ch-inline-name-input"
                data-testid="ch-identity-input"
                style={{ height: 38, borderRadius: 10 }}
                placeholder={`e.g. Joey S. (or keep ${scholarHandle})`}
                maxLength={32}
                value={identityDraft}
                onChange={(e) => {
                  setIdentityDraft(e.target.value);
                  if (identityError) setIdentityError(null);
                }}
                autoFocus
              />

              {identityError && (
                <div style={{ fontSize: 12, color: '#fca5a5' }}>{identityError}</div>
              )}

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                {!hasCustomName && (
                  <button
                    type="button"
                    className="ch-dock-btn ch-dock-btn--skip"
                    onClick={() => {
                      handleSkipInlineName();
                      setIdentityOpen(false);
                    }}
                  >
                    Use {scholarHandle}
                  </button>
                )}
                <button
                  type="button"
                  className="ch-dock-btn"
                  onClick={() => setIdentityOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ch-dock-btn ch-dock-btn--primary"
                  data-testid="ch-identity-save-btn"
                  style={{ flex: '0 0 auto', padding: '0 16px' }}
                  disabled={identitySaving || identityDraft.trim().length < 2}
                >
                  {identitySaving ? 'Saving…' : 'Save Name'}
                </button>
              </div>
            </form>
          </div>,
          portalRoot,
        )}

      {/* ================= PORTALED VERSE & WORD INSIGHT DRAWER ================= */}
      {insightOpen &&
        activeItem &&
        portalRoot &&
        createPortal(
          <div
            className="ch-modal-backdrop"
            data-testid="ch-insight-popover"
            onClick={() => setInsightOpen(false)}
          >
            <div
              className="ch-modal-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Verse and word insights"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ch-modal-head">
                <h2 className="ch-modal-title">Verse &amp; Word Insight</h2>
                <button
                  type="button"
                  className="ch-modal-close"
                  onClick={() => setInsightOpen(false)}
                  aria-label="Close insight"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="ch-insight-verse-block">
                <div className="ch-verse-meta-row">
                  <span className="ch-verse-ref">
                    {activeItem.bookName} {activeItem.chapter}:{activeItem.verse} ·{' '}
                    {activeItem.manuscriptName}
                  </span>
                  <span className="ch-verse-folio">
                    {activeItem.folio}
                    {activeItem.dateDisplay ? ` · ${activeItem.dateDisplay}` : ''}
                  </span>
                </div>

                <div className="ch-target-script-group" style={{ marginTop: 4 }}>
                  {isHebrewWord(activeItem) ? (
                    <bdi dir="rtl" lang="he" className="ch-target-script is-hebrew">
                      {activeItem.ancientWord || activeItem.origWord}
                    </bdi>
                  ) : (
                    <span className="ch-target-script is-greek">
                      {formatManuscriptScript(
                        activeItem.ancientWord || activeItem.origWord,
                        activeItem.manuscriptId,
                        activeItem.language,
                      )}
                    </span>
                  )}
                  {activeItem.translit && (
                    <span className="ch-target-translit">{activeItem.translit}</span>
                  )}
                  {activeItem.gloss && (
                    <span className="ch-target-gloss">“{activeItem.gloss}”</span>
                  )}
                </div>

                <p className="ch-insight-full-verse">
                  {renderHighlightedEnglishVerse(
                    activeItem.fullVerseEn,
                    activeItem.englishPhrase,
                    activeItem.gloss,
                  )}
                </p>

                {diagnosticBadge && (
                  <div className="ch-diagnostic-row">
                    <span
                      className={`ch-exception-badge is-${diagnosticBadge.tone}`}
                      data-testid="ch-exception-badge"
                    >
                      {diagnosticBadge.label}
                    </span>
                  </div>
                )}
              </div>

              {wordInsights &&
                wordInsights.scribalNotes.map((note) => (
                  <div key={note.id} className="ch-insight-note-block">
                    <span className="ch-insight-note-badge">{note.badge}</span>
                    <h3 className="ch-insight-note-title">{note.title}</h3>
                    <p className="ch-insight-note-body">{note.body}</p>
                  </div>
                ))}

              {wordInsights?.wordFamily && (
                <div className="ch-insight-note-block">
                  <span className="ch-insight-note-badge">
                    {wordInsights.wordFamily.badge}
                  </span>
                  <h3 className="ch-insight-note-title">{wordInsights.wordFamily.title}</h3>
                  <p className="ch-insight-note-body">{wordInsights.wordFamily.summary}</p>
                  <div className="ch-related-chips">
                    {wordInsights.wordFamily.relatedWords.map((rw) => (
                      <button
                        key={rw.strongs}
                        type="button"
                        className="ch-related-chip"
                        data-testid="ch-related-word-chip"
                        onClick={() => {
                          void hapticSelection();
                          setInsightOpen(false);
                          if (handleConcordanceSearch) {
                            handleConcordanceSearch({
                              strongs: rw.strongs,
                              originalWord: rw.lemma,
                              transliteration: rw.translit,
                              gloss: rw.englishLabel,
                              sourceVerseRef: `${activeItem.bookName} ${activeItem.chapter}:${activeItem.verse}`,
                            });
                          }
                        }}
                      >
                        <strong>{rw.lemma}</strong>
                        <span>{rw.translit}</span>
                        <span style={{ opacity: 0.72 }}>· {rw.englishLabel}</span>
                        {handleConcordanceSearch && <Search size={11} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>,
          portalRoot,
        )}
      {/* ================= PORTALED 2-OPTION FLAG MENU ================= */}
      {flagMenuOpen &&
        activeItem &&
        !isProposingFix &&
        portalRoot &&
        createPortal(
          <>
            <div
              className="ch-flag-backdrop"
              data-testid="ch-flag-backdrop"
              onClick={() => setFlagMenuOpen(false)}
            />
            <div
              className="ch-flag-menu"
              data-testid="ch-flag-menu"
              role="menu"
              aria-label="Flag word options"
              style={
                flagMenuPos
                  ? { bottom: `${flagMenuPos.bottom}px`, left: `${flagMenuPos.left}px` }
                  : { bottom: '68px', left: '10px' }
              }
            >
              <button
                type="button"
                role="menuitem"
                className="ch-flag-menu-item"
                data-testid="ch-flag-misplaced"
                disabled={submitting}
                onClick={() => {
                  void hapticSelection();
                  void handleVote('down');
                }}
              >
                <span className="ch-flag-menu-title">⚠ Box is misplaced</span>
                <span className="ch-flag-menu-sub">
                  Highlighting the wrong word or split region
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ch-flag-menu-item"
                data-testid="ch-flag-unreadable"
                disabled={submitting}
                onClick={() => {
                  void hapticSelection();
                  void handleVote('unreadable');
                }}
              >
                <span className="ch-flag-menu-title">🌫 Scroll too hard to read</span>
                <span className="ch-flag-menu-sub">
                  Faded ink, damaged scroll, or dense script (e.g. Sinaiticus)
                </span>
              </button>
            </div>
          </>,
          portalRoot,
        )}
    </section>
  );
};

export default CampaignHub;

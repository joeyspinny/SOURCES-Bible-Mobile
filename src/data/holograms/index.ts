import type { BookHologramArt } from './types';
import { ART_GROUP_1 } from './artGroup1';
import { ART_GROUP_2 } from './artGroup2';
import { ART_GROUP_3 } from './artGroup3';
import { ART_GROUP_4 } from './artGroup4';
import { ART_GROUP_5 } from './artGroup5';
import { ART_GROUP_6 } from './artGroup6';

export type { BookHologramArt } from './types';

export const ALL_BOOK_HOLOGRAMS: BookHologramArt[] = [
  ...ART_GROUP_1,
  ...ART_GROUP_2,
  ...ART_GROUP_3,
  ...ART_GROUP_4,
  ...ART_GROUP_5,
  ...ART_GROUP_6,
];

export const BOOK_HOLOGRAMS_BY_ID: Record<string, BookHologramArt> =
  ALL_BOOK_HOLOGRAMS.reduce<Record<string, BookHologramArt>>((acc, art) => {
    acc[art.bookId] = art;
    return acc;
  }, {});

export function getBookHologram(bookId: string): BookHologramArt | undefined {
  return BOOK_HOLOGRAMS_BY_ID[bookId];
}

function buildAuroraDefs(
  palette: [string, string, string],
  suffix = ''
): string {
  const [primaryGlow, secondaryMist, highlight] = palette;
  const s = suffix ? `-${suffix}` : '';
  return `<defs>
    <linearGradient id="auroraFill${s}" x1="12%" y1="0%" x2="88%" y2="100%">
      <stop offset="0%" stop-color="${highlight}" stop-opacity="0.94" />
      <stop offset="38%" stop-color="${primaryGlow}" stop-opacity="0.76" />
      <stop offset="76%" stop-color="${secondaryMist}" stop-opacity="0.38" />
      <stop offset="100%" stop-color="${secondaryMist}" stop-opacity="0.04" />
    </linearGradient>
    <linearGradient id="auroraSoft${s}" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="${primaryGlow}" stop-opacity="0.54" />
      <stop offset="56%" stop-color="${secondaryMist}" stop-opacity="0.26" />
      <stop offset="100%" stop-color="${secondaryMist}" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="auroraStroke${s}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E8FFFF" stop-opacity="0.96" />
      <stop offset="36%" stop-color="${primaryGlow}" stop-opacity="0.95" />
      <stop offset="72%" stop-color="${highlight}" stop-opacity="0.88" />
      <stop offset="100%" stop-color="${secondaryMist}" stop-opacity="0.52" />
    </linearGradient>
    <filter id="auroraGlow${s}" x="-28%" y="-28%" width="156%" height="156%">
      <feGaussianBlur stdDeviation="2.6" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>`;
}

export function buildHologramSvgString(art: BookHologramArt): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" class="cosmic-holo-svg" role="img" aria-label="${art.title}">
  ${buildAuroraDefs(art.palette)}
  ${art.svgInner}
</svg>`;
}

export function buildScopedHologramSvgString(
  art: BookHologramArt,
  scopeSuffix: string
): string {
  const safeScope = `${art.bookId}-${scopeSuffix}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const scopedInner = art.svgInner
    .replace(/url\(#auroraFill\)/g, `url(#auroraFill-${safeScope})`)
    .replace(/url\(#auroraSoft\)/g, `url(#auroraSoft-${safeScope})`)
    .replace(/url\(#auroraStroke\)/g, `url(#auroraStroke-${safeScope})`)
    .replace(/url\(#auroraGlow\)/g, `url(#auroraGlow-${safeScope})`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" class="cosmic-holo-svg" aria-hidden="true">
  ${buildAuroraDefs(art.palette, safeScope)}
  ${scopedInner}
</svg>`;
}

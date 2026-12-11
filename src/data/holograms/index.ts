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

/**
 * Re-themes a book's conceptual vector artwork into embossed 24k metallic gold leaf
 * for collector's leather covers, spines, and illuminated overview pages.
 */
export function buildGoldFoilSvgString(
  art: BookHologramArt,
  scopeSuffix = 'gold'
): string {
  const safeScope = `${art.bookId}-${scopeSuffix}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const goldDefs = `<defs>
    <linearGradient id="auroraFill-${safeScope}" x1="10%" y1="0%" x2="90%" y2="100%">
      <stop offset="0%" stop-color="#FFF2C2" stop-opacity="0.92" />
      <stop offset="38%" stop-color="#E4BD62" stop-opacity="0.72" />
      <stop offset="76%" stop-color="#BA8B2E" stop-opacity="0.40" />
      <stop offset="100%" stop-color="#8C641B" stop-opacity="0.10" />
    </linearGradient>
    <linearGradient id="auroraSoft-${safeScope}" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#F6DC93" stop-opacity="0.42" />
      <stop offset="56%" stop-color="#C89A3D" stop-opacity="0.20" />
      <stop offset="100%" stop-color="#9A7123" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="auroraStroke-${safeScope}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF6D1" stop-opacity="0.98" />
      <stop offset="38%" stop-color="#ECC76D" stop-opacity="0.96" />
      <stop offset="74%" stop-color="#CE9E3C" stop-opacity="0.92" />
      <stop offset="100%" stop-color="#A87A24" stop-opacity="0.76" />
    </linearGradient>
    <filter id="auroraGlow-${safeScope}" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="1.4" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>`;

  const goldInner = art.svgInner
    .replace(/url\(#auroraFill\)/g, `url(#auroraFill-${safeScope})`)
    .replace(/url\(#auroraSoft\)/g, `url(#auroraSoft-${safeScope})`)
    .replace(/url\(#auroraStroke\)/g, `url(#auroraStroke-${safeScope})`)
    .replace(/url\(#auroraGlow\)/g, `url(#auroraGlow-${safeScope})`)
    .replace(/#E8FFFF/gi, '#FFF4C7')
    .replace(/#42F5C5/gi, '#ECC76D')
    .replace(/#AE7BFF/gi, '#C99B3B')
    .replace(/#5ED8FF/gi, '#F4D88B')
    .replace(/#FFD87A/gi, '#FFE8A3');

  const safeLabel = art.title
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="200" viewBox="0 0 240 200" role="img" aria-label="${safeLabel}">
  ${goldDefs}
  ${goldInner}
</svg>`;
}


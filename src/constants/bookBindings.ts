import type { BookAnalysis } from '../types/bible';

export interface BookBindingPalette {
  /** Primary Morocco leather / fine cloth binding color */
  leather: string;
  /** Deeper leather shade for raised spine bands, bevels & recessed panel */
  leatherDark: string;
  /** Subtle warm highlight edge */
  leatherHighlight: string;
  /** Gold foil accent tone harmonized with the leather */
  gold: string;
  /** Bright champagne gold specular highlight */
  goldBright: string;
  /** Spine cloth headband accent color */
  headband: string;
}

/**
 * Aristocratic collector's library binding colors grouped by traditional biblical divisions.
 * Intentionally harmonizes with the warm archival parchment backdrop (#F7F4EE) — no legend needed.
 */
const CATEGORY_BINDINGS: Record<string, BookBindingPalette> = {
  // Old Testament
  Pentateuch: {
    leather: '#1F3A5F', // Deep Royal Indigo (Torah)
    leatherDark: '#132640',
    leatherHighlight: '#2E517F',
    gold: '#D8B15E',
    goldBright: '#F6DF9C',
    headband: '#9E3D2E',
  },
  Historical: {
    leather: '#6E3B28', // Burnished Saddle Chestnut
    leatherDark: '#4B2518',
    leatherHighlight: '#8B4E37',
    gold: '#D9B363',
    goldBright: '#F7E2A4',
    headband: '#2C4959',
  },
  'Wisdom & Poetry': {
    leather: '#1F5256', // Imperial Verdigris Teal
    leatherDark: '#13363A',
    leatherHighlight: '#2F6E73',
    gold: '#DFBA68',
    goldBright: '#F9E6AC',
    headband: '#A56F34',
  },
  'Major Prophets': {
    leather: '#61212E', // Deep Oxblood Burgundy
    leatherDark: '#3F131C',
    leatherHighlight: '#803141',
    gold: '#DFB967',
    goldBright: '#F8E3A5',
    headband: '#C49A45',
  },
  'Minor Prophets': {
    leather: '#964930', // Warm Terracotta Sienna
    leatherDark: '#6A301D',
    leatherHighlight: '#B45E42',
    gold: '#E4C072',
    goldBright: '#FBE8B0',
    headband: '#294052',
  },

  // New Testament
  Gospels: {
    leather: '#8F601E', // Burnished Antique Amber-Bronze
    leatherDark: '#624010',
    leatherHighlight: '#B07A2E',
    gold: '#EBD08A',
    goldBright: '#FFF1C2',
    headband: '#6C252E',
  },
  Acts: {
    leather: '#2C543B', // Deep Heritage Forest Emerald
    leatherDark: '#1B3826',
    leatherHighlight: '#3E7051',
    gold: '#DFB968',
    goldBright: '#F8E4A6',
    headband: '#8F5B24',
  },
  'Pauline Epistles': {
    leather: '#2C4868', // Mediterranean Slate-Cobalt
    leatherDark: '#1C3048',
    leatherHighlight: '#3F6289',
    gold: '#DFBA69',
    goldBright: '#F8E5AA',
    headband: '#8B4631',
  },
  'General Epistles': {
    leather: '#522E54', // Royal Amethyst-Plum
    leatherDark: '#351B37',
    leatherHighlight: '#6E4270',
    gold: '#E1BC6C',
    goldBright: '#F9E6AC',
    headband: '#9D6E2E',
  },
  Apocalyptic: {
    leather: '#2D1B28', // Obsidian Velvet-Crimson (Revelation)
    leatherDark: '#1A0E17',
    leatherHighlight: '#472B3F',
    gold: '#E6C272',
    goldBright: '#FCEAB4',
    headband: '#9E312B',
  },
};

const FALLBACK_BINDING: BookBindingPalette = CATEGORY_BINDINGS['Pentateuch'];

export function getBookBindingPalette(book: Pick<BookAnalysis, 'category'>): BookBindingPalette {
  return CATEGORY_BINDINGS[book.category] ?? FALLBACK_BINDING;
}

const ROMAN_PAIRS: Array<[number, string]> = [
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRomanNumeral(num: number): string {
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of ROMAN_PAIRS) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

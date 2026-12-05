import type { BookHologramArt } from './types';

export const ART_GROUP_1: BookHologramArt[] = [
  {
    bookId: 'genesis',
    title: 'Cosmic Creation',
    motif:
      'Radiant swirling celestial light and crescent earth over primordial waters with the Tree of Life silhouette',
    palette: ['#42F5C5', '#AE7BFF', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 32,162 C 36,92 64,26 120,16 C 176,26 204,92 208,162 C 176,174 64,174 32,162 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <path d="M 42,84 C 66,30 174,28 198,84 C 176,54 64,54 42,84 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="86" ry="10" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes & interior structure -->
      <circle cx="120" cy="30" r="10" fill="url(#auroraFill)" opacity="0.7" filter="url(#auroraGlow)" />
      <path d="M 86,112 A 38,38 0 1 0 156,124 A 33,33 0 1 1 86,112 Z" fill="url(#auroraFill)" opacity="0.68" />
      <path d="M 115,122 C 115,104 116,92 117,80 L 123,80 C 124,92 125,104 125,122 C 132,128 142,131 150,132 C 138,133 128,130 120,127 C 112,130 102,133 90,132 C 98,131 108,128 115,122 Z" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 120,42 C 98,42 84,56 88,72 C 92,84 106,86 120,84 C 134,86 148,84 152,72 C 156,56 142,42 120,42 Z" fill="url(#auroraFill)" opacity="0.58" />
      <path d="M 28,154 Q 62,140 96,152 Q 124,162 156,148 Q 186,138 212,154 L 212,168 Q 120,176 28,168 Z" fill="url(#auroraFill)" opacity="0.55" />

      <!-- Layer 3: Crisp luminous contours, fine etching & highlights -->
      <path d="M 48,96 C 48,46 84,22 120,22 C 156,22 192,46 192,96 C 192,124 170,142 146,144" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 62,110 C 58,66 86,38 120,38 C 154,38 182,66 178,110" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 86,112 A 38,38 0 1 0 156,124" fill="none" stroke="url(#auroraStroke)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 120,84 L 120,52 M 120,74 L 103,60 M 120,70 L 137,58 M 120,62 L 108,49 M 120,60 L 132,48" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 88,72 C 84,56 98,42 120,42 C 142,42 156,56 152,72" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 30,152 Q 62,140 94,152 T 158,150 T 210,152" fill="none" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 40,162 Q 80,154 120,162 T 200,160" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="120" y1="14" x2="120" y2="22" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <line x1="104" y1="22" x2="110" y2="26" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <line x1="136" y1="22" x2="130" y2="26" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 86,112 A 38,38 0 0 0 116,144" fill="none" stroke="#E8FFFF" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="120" cy="30" r="3.5" fill="#E8FFFF" />
      <circle cx="52" cy="44" r="1.6" fill="#E8FFFF" />
      <circle cx="188" cy="44" r="1.5" fill="#E8FFFF" />
      <circle cx="38" cy="112" r="1.2" fill="#E8FFFF" />
      <circle cx="202" cy="112" r="1.3" fill="#E8FFFF" />
      <circle cx="72" cy="28" r="1.1" fill="#E8FFFF" />
      <circle cx="168" cy="28" r="1.1" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'exodus',
    title: 'Parted Red Sea',
    motif:
      'Towering curved walls of turbulent sea water with a glowing dry pathway and pillar of fire rising between them',
    palette: ['#5ED8FF', '#42F5C5', '#FFD87A'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 24,166 L 26,48 Q 62,24 98,52 L 96,166 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <path d="M 216,166 L 214,48 Q 178,24 142,52 L 144,166 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="88" ry="10" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes & interior structure -->
      <path d="M 28,166 C 28,118 32,72 52,44 C 66,26 94,28 102,48 C 92,42 82,50 82,66 C 82,92 88,128 96,166 Z" fill="url(#auroraFill)" opacity="0.68" />
      <path d="M 212,166 C 212,118 208,72 188,44 C 174,26 146,28 138,48 C 148,42 158,50 158,66 C 158,92 152,128 144,166 Z" fill="url(#auroraFill)" opacity="0.68" />
      <path d="M 120,14 C 132,34 134,56 126,78 C 133,96 130,118 124,134 L 116,134 C 110,118 107,96 114,78 C 106,56 108,34 120,14 Z" fill="url(#auroraFill)" opacity="0.74" filter="url(#auroraGlow)" />
      <polygon points="106,134 134,134 156,172 84,172" fill="url(#auroraFill)" opacity="0.58" />

      <!-- Layer 3: Crisp luminous contours, wave crests & highlights -->
      <path d="M 28,166 C 28,118 32,72 52,44 C 66,26 94,28 102,48" fill="none" stroke="url(#auroraStroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 102,48 C 90,44 82,54 83,70 C 84,98 88,132 96,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 38,154 C 40,114 44,78 60,54 C 70,40 84,42 88,52" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 52,158 C 54,122 58,92 70,70 C 76,60 82,62 84,72" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 212,166 C 212,118 208,72 188,44 C 174,26 146,28 138,48" fill="none" stroke="url(#auroraStroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 138,48 C 150,44 158,54 157,70 C 156,98 152,132 144,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 202,154 C 200,114 196,78 180,54 C 170,40 156,42 152,52" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 188,158 C 186,122 182,92 170,70 C 164,60 158,62 156,72" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 120,16 C 128,36 128,58 120,82 C 112,102 115,120 120,134" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" />
      <path d="M 120,24 C 113,44 114,66 122,90 C 127,108 124,122 120,134" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <line x1="106" y1="134" x2="84" y2="172" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linecap="round" />
      <line x1="134" y1="134" x2="156" y2="172" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linecap="round" />
      <line x1="120" y1="138" x2="120" y2="170" stroke="#E8FFFF" stroke-width="1.2" stroke-dasharray="4 5" stroke-linecap="round" />
      <path d="M 74,34 Q 88,26 98,38" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <path d="M 166,34 Q 152,26 142,38" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="102" cy="48" r="1.8" fill="#E8FFFF" />
      <circle cx="138" cy="48" r="1.8" fill="#E8FFFF" />
      <circle cx="94" cy="30" r="1.3" fill="#E8FFFF" />
      <circle cx="146" cy="30" r="1.3" fill="#E8FFFF" />
      <circle cx="120" cy="14" r="1.6" fill="#E8FFFF" />
      <circle cx="44" cy="30" r="1.2" fill="#E8FFFF" />
      <circle cx="196" cy="30" r="1.2" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'leviticus',
    title: 'Sanctuary Menorah',
    motif:
      'Ornate seven-branched golden lampstand with flickering flames and rising curls of incense smoke above an altar',
    palette: ['#FFD87A', '#42F5C5', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 42,168 C 44,96 72,22 120,16 C 168,22 196,96 198,168 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="34" rx="54" ry="18" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="80" ry="10" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes & interior structure -->
      <polygon points="74,142 82,148 82,166 72,172 168,172 158,166 158,148 166,142" fill="url(#auroraFill)" opacity="0.62" />
      <polygon points="100,136 140,136 134,128 106,128" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 117,58 L 123,58 L 123,128 L 117,128 Z" fill="url(#auroraFill)" opacity="0.75" />
      <path d="M 56,52 C 52,44 56,36 56,36 C 56,36 60,44 56,52 Z" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 76,52 C 72,44 76,36 76,36 C 76,36 80,44 76,52 Z" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 96,52 C 92,44 96,36 96,36 C 96,36 100,44 96,52 Z" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 120,52 C 114,42 120,30 120,30 C 120,30 126,42 120,52 Z" fill="url(#auroraFill)" opacity="0.75" filter="url(#auroraGlow)" />
      <path d="M 144,52 C 140,44 144,36 144,36 C 144,36 148,44 144,52 Z" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 164,52 C 160,44 164,36 164,36 C 164,36 168,44 164,52 Z" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 184,52 C 180,44 184,36 184,36 C 184,36 188,44 184,52 Z" fill="url(#auroraFill)" opacity="0.72" />

      <!-- Layer 3: Crisp luminous contours, knops, incense curls & highlights -->
      <path d="M 56,56 C 56,104 82,118 120,118 C 158,118 184,104 184,56" fill="none" stroke="url(#auroraStroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 76,56 C 76,92 94,102 120,102 C 146,102 164,92 164,56" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 96,56 C 96,78 106,86 120,86 C 134,86 144,78 144,56" fill="none" stroke="url(#auroraStroke)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="120" y1="56" x2="120" y2="128" stroke="url(#auroraStroke)" stroke-width="2.1" stroke-linecap="round" />
      <path d="M 52,54 Q 56,60 60,54 M 72,54 Q 76,60 80,54 M 92,54 Q 96,60 100,54 M 115,54 Q 120,60 125,54 M 140,54 Q 144,60 148,54 M 160,54 Q 164,60 168,54 M 180,54 Q 184,60 188,54" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="120" cy="70" r="3" fill="url(#auroraFill)" stroke="url(#auroraStroke)" stroke-width="1.2" />
      <circle cx="120" cy="86" r="3.2" fill="url(#auroraFill)" stroke="url(#auroraStroke)" stroke-width="1.2" />
      <circle cx="120" cy="102" r="3.4" fill="url(#auroraFill)" stroke="url(#auroraStroke)" stroke-width="1.2" />
      <circle cx="120" cy="118" r="3.6" fill="url(#auroraFill)" stroke="url(#auroraStroke)" stroke-width="1.2" />
      <path d="M 74,142 L 82,148 L 158,148 L 166,142 M 82,148 L 82,166 L 72,172 M 158,148 L 158,166 L 168,172 M 92,156 L 148,156" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 120,28 C 114,22 126,18 120,12" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 96,34 C 90,26 104,22 98,14" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <path d="M 144,34 C 150,26 136,22 142,14" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <circle cx="56" cy="44" r="1.4" fill="#E8FFFF" />
      <circle cx="76" cy="44" r="1.4" fill="#E8FFFF" />
      <circle cx="96" cy="44" r="1.4" fill="#E8FFFF" />
      <circle cx="120" cy="41" r="1.9" fill="#E8FFFF" />
      <circle cx="144" cy="44" r="1.4" fill="#E8FFFF" />
      <circle cx="164" cy="44" r="1.4" fill="#E8FFFF" />
      <circle cx="184" cy="44" r="1.4" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'numbers',
    title: 'Bronze Serpent',
    motif:
      'Sinuous serpent coiled around a lifted standard pole over desert encampment tents and guiding cloud pillar',
    palette: ['#42F5C5', '#FFD87A', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 62,152 C 58,108 66,40 120,16 C 174,40 182,108 178,152 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <path d="M 24,166 Q 120,140 216,166 L 216,176 L 24,176 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="86" ry="9" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes & interior structure -->
      <path d="M 86,128 C 72,118 74,94 88,84 C 76,68 84,42 104,36 C 106,20 134,20 136,36 C 156,42 164,68 152,84 C 166,94 168,118 154,128 Z" fill="url(#auroraFill)" opacity="0.48" />
      <polygon points="118,24 122,24 122,164 118,164" fill="url(#auroraFill)" opacity="0.72" />
      <polygon points="94,46 146,46 144,50 96,50" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 112,116 C 98,110 98,96 118,90 C 138,84 142,70 120,64 C 98,58 98,42 120,38 C 130,36 138,30 144,34 C 148,38 140,44 132,42 C 114,42 110,52 126,58 C 148,66 148,86 122,96 C 106,102 108,110 118,114 Z" fill="url(#auroraFill)" opacity="0.75" filter="url(#auroraGlow)" />
      <polygon points="34,164 56,136 78,164" fill="url(#auroraFill)" opacity="0.62" />
      <polygon points="62,166 80,144 98,166" fill="url(#auroraFill)" opacity="0.58" />
      <polygon points="142,166 160,144 178,166" fill="url(#auroraFill)" opacity="0.58" />
      <polygon points="162,164 184,136 206,164" fill="url(#auroraFill)" opacity="0.62" />

      <!-- Layer 3: Crisp luminous contours, scales, tents & highlights -->
      <path d="M 88,122 C 74,112 76,92 90,82 C 78,66 86,42 104,36 C 108,22 132,22 136,36 C 154,42 162,66 150,82 C 164,92 166,112 152,122" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="120" y1="22" x2="120" y2="164" stroke="url(#auroraStroke)" stroke-width="2" stroke-linecap="round" />
      <line x1="94" y1="48" x2="146" y2="48" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" />
      <path d="M 116,116 C 98,110 98,96 118,90 C 138,84 142,70 120,64 C 98,58 98,42 120,38 C 130,36 138,30 144,34" fill="none" stroke="#E8FFFF" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 118,114 C 108,110 106,102 122,96 C 148,86 148,66 126,58 C 110,52 114,42 132,42 C 140,44 146,38 144,34" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 34,164 L 56,136 L 78,164 M 56,136 L 56,164 M 28,164 L 34,164" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 62,166 L 80,144 L 98,166 M 80,144 L 80,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 142,166 L 160,144 L 178,166 M 160,144 L 160,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 162,164 L 184,136 L 206,164 M 184,136 L 184,164 M 206,164 L 212,164" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 28,168 Q 74,158 120,164 T 212,168" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <circle cx="141" cy="34" r="1.4" fill="#E8FFFF" />
      <circle cx="120" cy="22" r="1.8" fill="#E8FFFF" />
      <circle cx="94" cy="48" r="1.4" fill="#E8FFFF" />
      <circle cx="146" cy="48" r="1.4" fill="#E8FFFF" />
      <circle cx="52" cy="44" r="1.3" fill="#E8FFFF" />
      <circle cx="188" cy="44" r="1.3" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'deuteronomy',
    title: 'Twin Stone Tablets',
    motif:
      'Two arched Covenant tablets inscribed with faint paleo-script lines resting atop Mount Nebo overlooking a valley',
    palette: ['#5ED8FF', '#AE7BFF', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 36,154 C 42,84 68,20 120,16 C 172,20 198,84 204,154 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <path d="M 24,158 Q 120,140 216,158 L 216,176 L 24,176 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="86" ry="9" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes & interior structure -->
      <path d="M 62,128 L 62,56 A 27,26 0 0 1 116,56 L 116,128 Z" fill="url(#auroraFill)" opacity="0.68" />
      <path d="M 124,128 L 124,56 A 27,26 0 0 1 178,56 L 178,128 Z" fill="url(#auroraFill)" opacity="0.68" />
      <path d="M 26,166 L 56,138 L 88,124 L 120,130 L 154,124 L 186,138 L 214,166 Z" fill="url(#auroraFill)" opacity="0.6" />

      <!-- Layer 3: Crisp luminous contours, paleo-script lines & highlights -->
      <path d="M 62,128 L 62,56 A 27,26 0 0 1 116,56 L 116,128 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" filter="url(#auroraGlow)" />
      <path d="M 68,122 L 68,58 A 21,20 0 0 1 110,58 L 110,122 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 124,128 L 124,56 A 27,26 0 0 1 178,56 L 178,128 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" filter="url(#auroraGlow)" />
      <path d="M 130,122 L 130,58 A 21,20 0 0 1 172,58 L 172,122 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 74,58 L 86,56 L 94,59 L 104,57" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 74,71 L 88,71 L 96,69 L 104,72" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 74,84 L 84,83 L 92,85 L 104,84" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 74,97 L 89,96 L 98,98 L 104,97" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 74,110 L 86,110 L 95,109 L 104,111" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 136,58 L 146,57 L 154,59 L 166,57" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 136,71 L 148,72 L 158,69 L 166,71" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 136,84 L 144,83 L 156,85 L 166,84" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 136,97 L 149,98 L 158,96 L 166,97" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 136,110 L 148,109 L 158,111 L 166,110" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 26,166 L 56,138 L 88,124 L 120,130 L 154,124 L 186,138 L 214,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 48,168 C 78,156 106,158 122,150 C 138,142 164,158 192,168" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <path d="M 70,42 A 24,23 0 0 1 108,42" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <path d="M 132,42 A 24,23 0 0 1 170,42" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <line x1="120" y1="14" x2="120" y2="24" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="120" cy="24" r="1.8" fill="#E8FFFF" />
      <circle cx="52" cy="34" r="1.3" fill="#E8FFFF" />
      <circle cx="188" cy="34" r="1.3" fill="#E8FFFF" />
      <circle cx="38" cy="96" r="1.2" fill="#E8FFFF" />
      <circle cx="202" cy="96" r="1.2" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'joshua',
    title: 'The Walls of Jericho',
    motif:
      "Ancient fortified crenellated city walls cracking and tumbling dramatically downward while curved ram's-horn shofars sound before them",
    palette: ['#AE7BFF', '#FF8FB1', '#FFD87A'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 28,166 C 34,94 64,26 120,20 C 176,26 206,94 212,166 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="94" rx="48" ry="38" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="88" ry="10" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes, fracturing towers & falling masonry -->
      <polygon points="34,158 38,54 46,54 46,62 56,62 56,52 66,52 66,62 76,62 76,54 88,58 96,104 86,158" fill="url(#auroraFill)" opacity="0.7" />
      <polygon points="154,158 144,106 154,58 164,54 164,62 174,62 174,52 184,52 184,62 194,62 194,54 202,54 206,158" fill="url(#auroraFill)" opacity="0.7" />
      <polygon points="104,74 120,70 122,84 106,88" fill="url(#auroraFill)" opacity="0.72" />
      <polygon points="124,86 140,80 142,94 126,98" fill="url(#auroraFill)" opacity="0.68" />
      <polygon points="98,104 114,98 118,114 100,118" fill="url(#auroraFill)" opacity="0.72" />
      <polygon points="120,112 138,108 136,124 118,126" fill="url(#auroraFill)" opacity="0.68" />
      <polygon points="102,134 124,128 128,144 104,148" fill="url(#auroraFill)" opacity="0.64" />
      <polygon points="128,140 148,134 150,152 126,156" fill="url(#auroraFill)" opacity="0.64" />
      <path d="M 32,148 C 46,144 58,134 68,118 L 76,126 C 64,146 48,156 32,154 Z" fill="url(#auroraFill)" opacity="0.75" filter="url(#auroraGlow)" />
      <path d="M 208,148 C 194,144 182,134 172,118 L 164,126 C 176,146 192,156 208,154 Z" fill="url(#auroraFill)" opacity="0.75" filter="url(#auroraGlow)" />

      <!-- Layer 3: Crisp luminous contours, brick cracks, sonic arcs & highlights -->
      <path d="M 34,158 L 38,54 L 46,54 L 46,62 L 56,62 L 56,52 L 66,52 L 66,62 L 76,62 L 76,54 L 88,58 L 96,104 L 86,158" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 154,158 L 144,106 L 154,58 L 164,54 L 164,62 L 174,62 L 174,52 L 184,52 L 184,62 L 194,62 L 194,54 L 202,54 L 206,158" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 68,62 L 62,82 L 72,96 L 60,118 L 70,138" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 172,62 L 178,84 L 168,100 L 180,120 L 170,140" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 40,84 L 62,84 M 39,104 L 66,104 M 38,124 L 62,124" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <path d="M 178,84 L 200,84 M 174,104 L 201,104 M 178,124 L 202,124" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <polygon points="104,74 120,70 122,84 106,88" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linejoin="round" />
      <polygon points="124,86 140,80 142,94 126,98" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linejoin="round" />
      <polygon points="98,104 114,98 118,114 100,118" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linejoin="round" />
      <polygon points="120,112 138,108 136,124 118,126" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linejoin="round" />
      <path d="M 32,148 C 46,144 58,134 68,118 L 76,126 C 64,146 48,156 32,154 Z" fill="none" stroke="#E8FFFF" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M 208,148 C 194,144 182,134 172,118 L 164,126 C 176,146 192,156 208,154 Z" fill="none" stroke="#E8FFFF" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M 78,114 C 86,104 94,98 102,94 M 84,120 C 92,112 100,106 108,102" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 162,114 C 154,104 146,98 138,94 M 156,120 C 148,112 140,106 132,102" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="114" cy="48" r="1.6" fill="#E8FFFF" />
      <circle cx="128" cy="58" r="1.4" fill="#E8FFFF" />
      <circle cx="100" cy="64" r="1.2" fill="#E8FFFF" />
      <circle cx="142" cy="68" r="1.2" fill="#E8FFFF" />
      <circle cx="120" cy="28" r="1.5" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'judges',
    title: "Gideon's Torches",
    motif:
      "Cracked clay pitchers bursting with blazing torches alongside a lifted curved ram's horn",
    palette: ['#FFD87A', '#FF8FB1', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 38,166 C 42,92 70,22 120,16 C 170,22 198,92 202,166 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <circle cx="120" cy="66" r="46" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="84" ry="9" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes, blazing torch & shattered pitcher -->
      <path d="M 120,16 C 138,38 144,62 134,82 C 128,92 112,92 106,82 C 96,62 102,38 120,16 Z" fill="url(#auroraFill)" opacity="0.74" filter="url(#auroraGlow)" />
      <polygon points="116,86 124,86 126,138 114,138" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 88,104 L 96,94 L 106,118 L 118,142 L 108,166 L 86,160 C 78,142 80,120 88,104 Z" fill="url(#auroraFill)" opacity="0.68" />
      <path d="M 152,104 L 144,94 L 134,118 L 122,142 L 132,166 L 154,160 C 162,142 160,120 152,104 Z" fill="url(#auroraFill)" opacity="0.68" />
      <polygon points="62,126 76,120 72,134" fill="url(#auroraFill)" opacity="0.65" />
      <polygon points="158,142 172,134 168,150" fill="url(#auroraFill)" opacity="0.65" />
      <path d="M 38,156 C 46,128 56,114 68,106 L 76,114 C 66,124 58,140 54,160 Z" fill="url(#auroraFill)" opacity="0.58" />
      <path d="M 160,118 C 176,104 188,82 194,58 L 208,66 C 198,94 184,114 166,126 Z" fill="url(#auroraFill)" opacity="0.72" />

      <!-- Layer 3: Crisp luminous contours, flames, cracks & highlights -->
      <path d="M 120,18 C 134,38 138,60 130,78 C 125,86 115,86 110,78 C 102,60 106,38 120,18 Z" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 120,34 C 126,48 127,64 120,76 C 113,64 114,48 120,34 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" />
      <path d="M 88,104 L 96,94 L 106,118 L 118,142 L 108,166 L 86,160 C 78,142 80,120 88,104 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 152,104 L 144,94 L 134,118 L 122,142 L 132,166 L 154,160 C 162,142 160,120 152,104 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 86,122 C 74,122 72,138 82,142" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" />
      <path d="M 154,122 C 166,122 168,138 158,142" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" />
      <path d="M 160,118 C 176,104 188,82 194,58 L 208,66 C 198,94 184,114 166,126 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.7" stroke-linejoin="round" />
      <path d="M 176,104 L 184,110 M 184,90 L 194,96 M 190,74 L 201,80" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 204,50 C 212,56 214,66 212,74" fill="none" stroke="#E8FFFF" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 52,104 C 46,92 52,80 56,70 C 60,80 66,92 60,104 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linejoin="round" />
      <circle cx="120" cy="54" r="2.2" fill="#E8FFFF" />
      <circle cx="96" cy="40" r="1.5" fill="#E8FFFF" />
      <circle cx="144" cy="40" r="1.5" fill="#E8FFFF" />
      <circle cx="104" cy="24" r="1.3" fill="#E8FFFF" />
      <circle cx="136" cy="24" r="1.3" fill="#E8FFFF" />
      <circle cx="56" cy="88" r="1.4" fill="#E8FFFF" />
      <circle cx="194" cy="42" r="1.3" fill="#E8FFFF" />
    `,
  },
  {
    bookId: 'ruth',
    title: 'Harvest Sheaf',
    motif:
      'Bound sheaf of golden grain with drooping wheat heads, a curved harvest sickle, and a crescent moon',
    palette: ['#FFD87A', '#42F5C5', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 32,164 C 36,92 66,24 120,18 C 174,24 204,92 208,164 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="104" rx="52" ry="56" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="84" ry="9" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes, crescent moon, wheat sheaf & sickle -->
      <path d="M 54,28 A 20,20 0 1 0 72,62 A 16,16 0 1 1 54,28 Z" fill="url(#auroraFill)" opacity="0.75" filter="url(#auroraGlow)" />
      <path d="M 96,86 C 102,102 108,116 108,124 L 90,166 L 150,166 L 132,124 C 132,116 138,102 144,86 Z" fill="url(#auroraFill)" opacity="0.68" />
      <ellipse cx="92" cy="64" rx="6" ry="16" transform="rotate(-28 92 64)" fill="url(#auroraFill)" opacity="0.72" />
      <ellipse cx="108" cy="54" rx="6" ry="17" transform="rotate(-10 108 54)" fill="url(#auroraFill)" opacity="0.72" />
      <ellipse cx="122" cy="50" rx="6" ry="18" fill="url(#auroraFill)" opacity="0.75" />
      <ellipse cx="136" cy="54" rx="6" ry="17" transform="rotate(10 136 54)" fill="url(#auroraFill)" opacity="0.72" />
      <ellipse cx="152" cy="64" rx="6" ry="16" transform="rotate(28 152 64)" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 142,154 C 176,144 196,120 192,90 C 204,116 190,148 148,162 Z" fill="url(#auroraFill)" opacity="0.74" />
      <polygon points="134,158 148,152 152,160 138,166" fill="url(#auroraFill)" opacity="0.72" />

      <!-- Layer 3: Crisp luminous contours, wheat kernels, awns & highlights -->
      <path d="M 54,28 A 20,20 0 1 0 72,62" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" />
      <path d="M 96,84 C 102,102 108,116 108,124 L 90,166 M 144,84 C 138,102 132,116 132,124 L 150,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M 106,120 L 134,120 M 106,125 L 134,125 M 106,130 L 134,130" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" />
      <path d="M 120,68 L 120,166 M 108,72 L 114,122 L 104,166 M 132,72 L 126,122 L 136,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 86,52 L 78,40 M 104,40 L 100,26 M 122,34 L 122,18 M 140,40 L 144,26 M 158,52 L 166,40" fill="none" stroke="#E8FFFF" stroke-width="1.2" stroke-linecap="round" />
      <path d="M 88,60 L 96,64 M 90,68 L 98,72 M 118,44 L 126,48 M 118,54 L 126,58 M 148,60 L 156,64" fill="none" stroke="#E8FFFF" stroke-width="1.2" stroke-linecap="round" />
      <path d="M 142,154 C 176,144 196,120 192,90 C 204,116 190,148 148,162 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linejoin="round" />
      <path d="M 192,90 C 202,114 190,144 152,158" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <line x1="76" y1="166" x2="164" y2="166" stroke="url(#auroraStroke)" stroke-width="1.4" stroke-linecap="round" />
      <circle cx="42" cy="24" r="1.4" fill="#E8FFFF" />
      <circle cx="84" cy="26" r="1.3" fill="#E8FFFF" />
      <circle cx="174" cy="34" r="1.6" fill="#E8FFFF" />
      <circle cx="196" cy="64" r="1.3" fill="#E8FFFF" />
      <circle cx="46" cy="98" r="1.2" fill="#E8FFFF" />
      <circle cx="64" cy="144" r="1.2" fill="#E8FFFF" />
    `,
  },
  {
    bookId: '1-samuel',
    title: 'Anointing Horn & Harp',
    motif:
      "Curved horn pouring a luminous stream of oil over a shepherd's sling and a crowned harp",
    palette: ['#5ED8FF', '#FFD87A', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 30,166 C 32,96 58,24 120,18 C 182,24 208,96 210,166 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="144" cy="118" rx="50" ry="48" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="84" ry="9" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes, pouring horn, crowned harp & sling -->
      <path d="M 36,34 C 52,22 80,28 100,48 L 88,62 C 70,46 50,38 36,34 Z" fill="url(#auroraFill)" opacity="0.74" />
      <path d="M 94,56 C 110,64 124,78 134,104 C 122,88 108,74 90,64 Z" fill="url(#auroraFill)" opacity="0.75" filter="url(#auroraGlow)" />
      <polygon points="124,76 130,64 138,72 146,60 154,72 162,64 168,76" fill="url(#auroraFill)" opacity="0.72" />
      <path d="M 118,162 L 118,104 C 118,86 134,82 148,92 C 162,102 174,88 180,84 L 180,152 C 168,164 136,166 118,162 Z" fill="url(#auroraFill)" opacity="0.62" />
      <path d="M 42,126 C 46,144 58,154 68,154 C 78,154 90,144 94,126" fill="none" stroke="url(#auroraFill)" stroke-width="3" stroke-linecap="round" />
      <ellipse cx="68" cy="154" rx="12" ry="6" fill="url(#auroraFill)" opacity="0.72" />
      <circle cx="48" cy="164" r="3.5" fill="url(#auroraFill)" opacity="0.7" />
      <circle cx="58" cy="165" r="3.5" fill="url(#auroraFill)" opacity="0.7" />
      <circle cx="68" cy="166" r="3.5" fill="url(#auroraFill)" opacity="0.7" />
      <circle cx="78" cy="165" r="3.5" fill="url(#auroraFill)" opacity="0.7" />
      <circle cx="88" cy="164" r="3.5" fill="url(#auroraFill)" opacity="0.7" />

      <!-- Layer 3: Crisp luminous contours, harp strings, oil droplets & highlights -->
      <path d="M 36,34 C 52,22 80,28 100,48 L 88,62 C 70,46 50,38 36,34 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M 60,34 L 56,42 M 72,38 L 66,48 M 84,44 L 76,54" fill="none" stroke="#E8FFFF" stroke-width="1.2" stroke-linecap="round" />
      <path d="M 94,56 C 112,66 126,82 134,104" fill="none" stroke="#E8FFFF" stroke-width="1.7" stroke-linecap="round" />
      <polygon points="124,76 130,64 138,72 146,60 154,72 162,64 168,76" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M 118,162 L 118,104 C 118,86 134,82 148,92 C 162,102 174,88 180,84 L 180,152 C 168,164 136,166 118,162 Z" fill="none" stroke="url(#auroraStroke)" stroke-width="1.9" stroke-linejoin="round" />
      <line x1="128" y1="90" x2="128" y2="160" stroke="#E8FFFF" stroke-width="1.1" />
      <line x1="138" y1="90" x2="138" y2="161" stroke="url(#auroraStroke)" stroke-width="1.1" />
      <line x1="148" y1="93" x2="148" y2="161" stroke="#E8FFFF" stroke-width="1.1" />
      <line x1="158" y1="96" x2="158" y2="159" stroke="url(#auroraStroke)" stroke-width="1.1" />
      <line x1="168" y1="93" x2="168" y2="156" stroke="#E8FFFF" stroke-width="1.1" />
      <path d="M 42,126 C 46,144 58,154 68,154 C 78,154 90,144 94,126" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linecap="round" />
      <ellipse cx="68" cy="154" rx="12" ry="6" fill="none" stroke="#E8FFFF" stroke-width="1.3" />
      <circle cx="108" cy="84" r="1.8" fill="#E8FFFF" />
      <circle cx="116" cy="96" r="1.5" fill="#E8FFFF" />
      <circle cx="146" cy="60" r="1.6" fill="#E8FFFF" />
      <circle cx="188" cy="52" r="1.3" fill="#E8FFFF" />
      <circle cx="44" cy="88" r="1.2" fill="#E8FFFF" />
    `,
  },
  {
    bookId: '2-samuel',
    title: 'Crown of Mount Zion',
    motif:
      'Ornate royal diadem crown and stringed harp resting over the terraced hills and citadel of Jerusalem',
    palette: ['#AE7BFF', '#FFD87A', '#5ED8FF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 32,164 C 36,90 68,20 120,16 C 172,20 204,90 208,164 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="76" rx="58" ry="38" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="86" ry="9" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes, harp, royal diadem & Zion citadel -->
      <path d="M 94,92 L 94,40 C 94,24 110,20 122,30 C 134,40 144,28 148,24 L 148,84 C 138,94 110,96 94,92 Z" fill="url(#auroraFill)" opacity="0.56" />
      <polygon points="72,104 66,64 88,82 102,54 120,80 138,54 152,82 174,64 168,104" fill="url(#auroraFill)" opacity="0.74" filter="url(#auroraGlow)" />
      <polygon points="36,166 44,132 58,132 58,124 74,124 74,114 96,114 96,122 144,122 144,114 166,114 166,124 182,124 182,132 196,132 204,166" fill="url(#auroraFill)" opacity="0.65" />

      <!-- Layer 3: Crisp luminous contours, crown jewels, strings & Zion terraces -->
      <path d="M 94,92 L 94,40 C 94,24 110,20 122,30 C 134,40 144,28 148,24 L 148,84" fill="none" stroke="url(#auroraStroke)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <line x1="104" y1="30" x2="104" y2="78" stroke="url(#auroraStroke)" stroke-width="1.1" />
      <line x1="114" y1="30" x2="114" y2="76" stroke="#E8FFFF" stroke-width="1.1" />
      <line x1="126" y1="34" x2="126" y2="76" stroke="url(#auroraStroke)" stroke-width="1.1" />
      <line x1="138" y1="32" x2="138" y2="78" stroke="#E8FFFF" stroke-width="1.1" />
      <polygon points="72,104 66,64 88,82 102,54 120,80 138,54 152,82 174,64 168,104" fill="none" stroke="url(#auroraStroke)" stroke-width="2" stroke-linejoin="round" />
      <line x1="72" y1="96" x2="168" y2="96" stroke="#E8FFFF" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="86" cy="100" r="2.2" fill="#E8FFFF" />
      <circle cx="103" cy="100" r="2.2" fill="#E8FFFF" />
      <circle cx="120" cy="100" r="2.6" fill="#E8FFFF" />
      <circle cx="137" cy="100" r="2.2" fill="#E8FFFF" />
      <circle cx="154" cy="100" r="2.2" fill="#E8FFFF" />
      <circle cx="66" cy="62" r="2" fill="#E8FFFF" />
      <circle cx="102" cy="52" r="2.2" fill="#E8FFFF" />
      <circle cx="138" cy="52" r="2.2" fill="#E8FFFF" />
      <circle cx="174" cy="62" r="2" fill="#E8FFFF" />
      <path d="M 36,166 L 44,132 L 58,132 L 58,124 L 74,124 L 74,114 L 96,114 L 96,122 L 144,122 L 144,114 L 166,114 L 166,124 L 182,124 L 182,132 L 196,132 L 204,166" fill="none" stroke="url(#auroraStroke)" stroke-width="1.7" stroke-linejoin="round" />
      <path d="M 110,158 L 110,138 A 10,10 0 0 1 130,138 L 130,158" fill="none" stroke="#E8FFFF" stroke-width="1.4" stroke-linecap="round" />
      <path d="M 28,168 Q 74,154 120,162 T 212,168" fill="none" stroke="url(#auroraStroke)" stroke-width="1.3" stroke-linecap="round" />
      <path d="M 46,148 Q 84,142 104,148 M 136,148 Q 156,142 194,148" fill="none" stroke="url(#auroraStroke)" stroke-width="1.2" stroke-linecap="round" />
      <circle cx="48" cy="40" r="1.3" fill="#E8FFFF" />
      <circle cx="192" cy="40" r="1.3" fill="#E8FFFF" />
    `,
  },
  {
    bookId: '1-kings',
    title: "Solomon's Temple",
    motif:
      'Grand facade with twin fluted bronze pillars (Jachin and Boaz) topped by pomegranates, temple steps, and descending cloud of glory',
    palette: ['#FFD87A', '#5ED8FF', '#E8FFFF'],
    svgInner: `
      <!-- Layer 1: Atmospheric aurora veil -->
      <path d="M 38,168 L 44,44 Q 120,16 196,44 L 202,168 Z" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="34" rx="56" ry="20" fill="url(#auroraSoft)" opacity="0.35" />
      <ellipse cx="120" cy="178" rx="88" ry="10" fill="url(#auroraSoft)" opacity="0.35" />

      <!-- Layer 2: Mid-tone silhouettes, Glory cloud, Jachin & Boaz, temple facade -->
      <path d="M 74,40 C 66,28 80,16 98,20 C 106,12 134,12 142,20 C 160,16 174,28 166,40 C 154,50 138,56 120,56 C 102,56 86,50 74,40 Z" fill="url(#auroraFill)" opacity="0.72" filter="url(#auroraGlow)" />
      <polygon points="48,54 192,54 186,66 54,66" fill="url(#auroraFill)" opacity="0.68" />
      <polygon points="54,66 186,66 186,146 54,146" fill="url(#auroraFill)" opacity="0.55" />
      <polygon points="62,74 78,74 78,146 62,146" fill="url(#auroraFill)" opacity="0.75" />
      <polygon points="162,74 178,74 178,146 162,146" fill="url(#auroraFill)" opacity="0.75" />
      <polygon points="46,146 194,146 206,172 34,172" fill="url(#auroraFill)" opacity="0.6" />

      <!-- Layer 3: Crisp luminous contours, pillar fluting, pomegranates & glory beams -->
      <path d="M 74,40 C 66,28 80,16 98,20 C 106,12 134,12 142,20 C 160,16 174,28 166,40" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linecap="round" />
      <polygon points="48,54 192,54 186,66 54,66" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linejoin="round" />
      <polygon points="54,66 186,66 186,146 54,146" fill="none" stroke="url(#auroraStroke)" stroke-width="1.7" stroke-linejoin="round" />
      <polygon points="62,74 78,74 78,146 62,146" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linejoin="round" />
      <polygon points="162,74 178,74 178,146 162,146" fill="none" stroke="url(#auroraStroke)" stroke-width="1.8" stroke-linejoin="round" />
      <line x1="67" y1="78" x2="67" y2="142" stroke="#E8FFFF" stroke-width="1.1" />
      <line x1="73" y1="78" x2="73" y2="142" stroke="#E8FFFF" stroke-width="1.1" />
      <line x1="167" y1="78" x2="167" y2="142" stroke="#E8FFFF" stroke-width="1.1" />
      <line x1="173" y1="78" x2="173" y2="142" stroke="#E8FFFF" stroke-width="1.1" />
      <path d="M 58,66 C 60,74 80,74 82,66 Z" fill="url(#auroraFill)" stroke="#E8FFFF" stroke-width="1.4" stroke-linejoin="round" />
      <path d="M 158,66 C 160,74 180,74 182,66 Z" fill="url(#auroraFill)" stroke="#E8FFFF" stroke-width="1.4" stroke-linejoin="round" />
      <circle cx="62" cy="70" r="1.8" fill="#E8FFFF" />
      <circle cx="70" cy="71" r="1.8" fill="#E8FFFF" />
      <circle cx="78" cy="70" r="1.8" fill="#E8FFFF" />
      <circle cx="162" cy="70" r="1.8" fill="#E8FFFF" />
      <circle cx="170" cy="71" r="1.8" fill="#E8FFFF" />
      <circle cx="178" cy="70" r="1.8" fill="#E8FFFF" />
      <polygon points="104,146 104,90 136,90 136,146" fill="none" stroke="#E8FFFF" stroke-width="1.6" stroke-linejoin="round" />
      <line x1="120" y1="42" x2="120" y2="136" stroke="#E8FFFF" stroke-width="1.3" stroke-dasharray="5 4" stroke-linecap="round" />
      <line x1="112" y1="44" x2="108" y2="128" stroke="url(#auroraStroke)" stroke-width="1.1" stroke-linecap="round" />
      <line x1="128" y1="44" x2="132" y2="128" stroke="url(#auroraStroke)" stroke-width="1.1" stroke-linecap="round" />
      <path d="M 46,146 L 194,146 M 42,154 L 198,154 M 38,162 L 202,162 M 34,170 L 206,170" fill="none" stroke="url(#auroraStroke)" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="44" cy="36" r="1.3" fill="#E8FFFF" />
      <circle cx="196" cy="36" r="1.3" fill="#E8FFFF" />
    `,
  },
];

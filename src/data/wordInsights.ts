export interface RelatedWordRef {
  strongs: string;
  lemma: string;
  translit: string;
  englishLabel: string;
  nuance: string;
  language: 'Hebrew' | 'Greek';
  searchTerm: string;
}

export interface WordInsightNote {
  id: string;
  category: 'tetragrammaton' | 'nomina-sacra' | 'manuscript-script' | 'lexical';
  badge: string;
  title: string;
  body: string;
  highlightForms?: string[];
}

export interface WordFamilyInsight {
  id: string;
  title: string;
  badge: string;
  summary: string;
  relatedWords: RelatedWordRef[];
}

export interface WordInsightBundle {
  matchedStrongs: string | null;
  scribalNotes: WordInsightNote[];
  wordFamily: WordFamilyInsight | null;
}

export interface WordInsightQueryInput {
  strongs?: string | null;
  originalWord?: string | null;
  ancientWord?: string | null;
  gloss?: string | null;
  manuscriptId?: string | null;
  language?: string | null;
}

export interface InsightTopicHighlight {
  id: string;
  title: string;
  badge: string;
  summary: string;
  sampleStrongs: string;
  sampleWord: string;
  scribalNoteId?: string;
  wordFamilyId?: string;
}

// ============================================================================
// SCRIBAL & PALEOGRAPHY NOTES (<= 48 words each, 100% consensus scholarship)
// ============================================================================

const TETRAGRAMMATON_NOTE: WordInsightNote = {
  id: 'tetragrammaton-yhwh',
  category: 'tetragrammaton',
  badge: 'SCRIBAL NOTE · TETRAGRAMMATON',
  title: 'Why YHWH Appears as LORD, Yahweh, or Jehovah',
  body: 'Ancient Hebrew wrote four consonants: יהוה (YHWH). Out of reverence, Jewish readers said Adonai (“Lord”) aloud, so later Masoretic scribes placed Adonai’s vowel dots beneath YHWH as a reminder. Combining both produced “Jehovah” in early Bibles, scholars reconstruct “Yahweh,” and most translations print small-caps LORD.',
  highlightForms: ['יהוה', 'YHWH', 'Adonai', 'LORD'],
};

const NOMINA_SACRA_NOTES: Record<string, WordInsightNote> = {
  G2424: {
    id: 'nomina-sacra-g2424',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why Jesus Is Written as ΙΣ / ΙΝ (Nomina Sacra)',
    body: 'Early Christian scribes abbreviated Ἰησοῦς to two letters with a horizontal overline—Ι̅Σ̅ (subject) or Ι̅Ν̅ (object)—a reverential practice called nomina sacra (“sacred names”). Rather than merely saving parchment, this visible mark set holy names apart across the page, echoing Jewish reverence for God’s name.',
    highlightForms: ['Ι̅Σ̅', 'Ι̅Ν̅', 'Ι̅Η̅', 'Ι̅Υ̅'],
  },
  G5547: {
    id: 'nomina-sacra-g5547',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why Christ Appears as ΧΣ / ΧΝ (Nomina Sacra)',
    body: 'Greek manuscripts routinely contract Χριστός (“Anointed One”) to Χ̅Σ̅, Χ̅Ν̅, or Χ̅Υ̅ topped by a sacred overline. Alongside Ι̅Σ̅ (Jesus), this standardized shorthand appears in our earliest surviving papyri and great fourth-century codices, visibly flagging messianic titles for public readers.',
    highlightForms: ['Χ̅Σ̅', 'Χ̅Ν̅', 'Χ̅Υ̅'],
  },
  G2316: {
    id: 'nomina-sacra-g2316',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why God Appears as ΘΣ / ΘΝ (Nomina Sacra)',
    body: 'Christian scribes compressed Θεός (“God”) into Θ̅Σ̅, Θ̅Ν̅, or Θ̅Υ̅ with a horizontal line above the letters. First- and second-century scribes adapted this habit when copying both the Greek Old Testament and New Testament, honoring God’s name visually without altering how it was pronounced.',
    highlightForms: ['Θ̅Σ̅', 'Θ̅Ν̅', 'Θ̅Υ̅'],
  },
  G2962: {
    id: 'nomina-sacra-g2962',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why Lord Appears as ΚΣ / ΚΝ (Nomina Sacra)',
    body: 'In Greek Bibles, Κύριος (“Lord”)—used for both the Hebrew Tetragrammaton in the Septuagint and Jesus in the New Testament—was contracted to Κ̅Σ̅, Κ̅Ν̅, or Κ̅Υ̅ with an overline. The visual cue helped readers immediately recognize sacred divine titles across unspaced lines.',
    highlightForms: ['Κ̅Σ̅', 'Κ̅Ν̅', 'Κ̅Υ̅'],
  },
  G4151: {
    id: 'nomina-sacra-g4151',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why Spirit Appears as ΠΝΑ (Nomina Sacra)',
    body: 'When πνεῦμα (“Spirit”) refers to God’s Spirit, early Greek scribes often abbreviated it to three letters with an overline—Π̅Ν̅Α̅ or Π̅Ν̅Σ̅. Noticeably, when the same Greek word meant ordinary wind or human breath, scribes frequently wrote out the full word instead.',
    highlightForms: ['Π̅Ν̅Α̅', 'Π̅Ν̅Σ̅'],
  },
  G5207: {
    id: 'nomina-sacra-g5207',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why Son Appears as ΥΣ / ΥΝ (Nomina Sacra)',
    body: 'Early Christian manuscripts frequently contract υἱός (“Son”) to Υ̅Σ̅, Υ̅Ν̅, or Υ̅Υ̅ beneath a sacred overline when referring to the Son of God. Alongside Father, Lord, and Spirit, this scribal convention belongs to the core group of nomina sacra shared across early Greek churches.',
    highlightForms: ['Υ̅Σ̅', 'Υ̅Ν̅', 'Υ̅Υ̅'],
  },
  G3962: {
    id: 'nomina-sacra-g3962',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'Why Father Appears as ΠΗΡ (Nomina Sacra)',
    body: 'Greek New Testament scribes commonly shortened πατήρ (“Father”) to Π̅Η̅Ρ̅ or Π̅Ρ̅Σ̅ with a horizontal overline when addressing God as Father. This quiet graphic mark signaled reverence at a glance while guiding community readers through continuous lines of unspaced capital letters.',
    highlightForms: ['Π̅Η̅Ρ̅', 'Π̅Ρ̅Σ̅'],
  },
  G4716: {
    id: 'nomina-sacra-g4716',
    category: 'nomina-sacra',
    badge: 'SCRIBAL NOTE · NOMINA SACRA',
    title: 'How Cross (Σταυρός) Was Contracted in Early Papyri',
    body: 'Even in second- and third-century papyri like P66 and P75, scribes treated σταυρός (“cross”) as a sacred term, writing Σ̅Τ̅Σ̅ or blending tau and rho into a tiny cross-shaped ligature (the staurogram). It is among the earliest surviving visual symbols in Christian manuscripts.',
    highlightForms: ['Σ̅Τ̅Σ̅', '⳨'],
  },
};

const MANUSCRIPT_HABIT_DSS: WordInsightNote = {
  id: 'habit-dead-sea-scrolls',
  category: 'manuscript-script',
  badge: 'MANUSCRIPT HABIT · DEAD SEA SCROLLS',
  title: 'Unpointed Hebrew & Paleo-Hebrew Script',
  body: 'Qumran scribes copied pure consonants with no vowel dots—Masoretic vowel points were added 700 to 1,000 years later. Some scrolls also switch to archaic Paleo-Hebrew letters exclusively when writing God’s four-letter name (יהוה), setting it visually apart on the leather.',
  highlightForms: ['Unpointed Consonants', 'Paleo-Hebrew'],
};

const MANUSCRIPT_HABIT_UNCIAL: WordInsightNote = {
  id: 'habit-uncial-scriptio-continua',
  category: 'manuscript-script',
  badge: 'MANUSCRIPT HABIT · SCRIPTIO CONTINUA',
  title: 'All-Caps Greek With No Word Spaces',
  body: 'Fourth-century uncial codices use scriptio continua: continuous ALL-CAPITAL Greek letters with almost no spaces or punctuation. Because ancient readers read scripture aloud rather than silently, trained lectors voiced the syllables to hear natural phrasing—turning parchment columns into living spoken performance.',
  highlightForms: ['Scriptio Continua', 'Uncial Majuscule'],
};

const MANUSCRIPT_HABIT_PAPYRI: WordInsightNote = {
  id: 'habit-early-papyri',
  category: 'manuscript-script',
  badge: 'MANUSCRIPT HABIT · EARLY PAPYRI',
  title: 'Continuous Hand on Reed Papyrus',
  body: 'Early papyrus scribes wrote in unbroken lines across woven Nile reed sheets, without spaces between words or modern verse numbers. Occasional breathing marks, mid-line dots, or short horizontal dashes helped community readers pause clearly while reading letters and Gospels aloud.',
  highlightForms: ['Reed Papyrus', 'Unspaced Hand'],
};

const MANUSCRIPT_HABIT_MASORETIC: WordInsightNote = {
  id: 'habit-masoretic-codex',
  category: 'manuscript-script',
  badge: 'MANUSCRIPT HABIT · MASORETIC CODEX',
  title: 'Tiberian Vowel Points & Cantillation Marks',
  body: 'While preserving ancient consonants untouched, medieval Masoretic scribes added microscopic Tiberian vowel dots (niqqud) and musical chanting accents (te’amim) above and below the letters. Tiny marginal notes even tallied rare spellings so every generation could pronounce and copy the text faithfully.',
  highlightForms: ['Niqqud', 'Te’amim'],
};

// ============================================================================
// 10 RICH RELATED WORD FAMILIES (Clickable Concordance Chips)
// ============================================================================

export const WORD_INSIGHT_FAMILIES: WordFamilyInsight[] = [
  {
    id: 'names-of-god',
    title: 'Names & Titles of God',
    badge: 'RELATED WORDS · DIVINE NAMES',
    summary:
      'Across Hebrew and Greek Scripture, each divine title highlights a distinct facet of God’s character—from covenant presence (YHWH) and majesty (Elohim) to sovereign authority (Adonai, Kyrios).',
    relatedWords: [
      {
        strongs: 'H3068',
        lemma: 'יהוה',
        translit: 'YHWH',
        englishLabel: 'LORD (YHWH)',
        nuance: 'Personal covenant name of Israel’s God, rendered small-caps LORD in English Bibles.',
        language: 'Hebrew',
        searchTerm: 'H3068',
      },
      {
        strongs: 'H0430',
        lemma: 'אֱלֹהִים',
        translit: 'Elohim',
        englishLabel: 'God',
        nuance: 'Majestic plural-form noun highlighting supreme creative power and authority.',
        language: 'Hebrew',
        searchTerm: 'H0430',
      },
      {
        strongs: 'H0136',
        lemma: 'אֲדֹנָי',
        translit: 'Adonai',
        englishLabel: 'Lord / Master',
        nuance: 'Title of sovereign lordship, also spoken aloud out of reverence for YHWH.',
        language: 'Hebrew',
        searchTerm: 'H0136',
      },
      {
        strongs: 'H0410',
        lemma: 'אֵל',
        translit: 'El',
        englishLabel: 'God (Mighty One)',
        nuance: 'Ancient Semitic word for God, emphasizing strength, might, and faithfulness.',
        language: 'Hebrew',
        searchTerm: 'H0410',
      },
      {
        strongs: 'H7706',
        lemma: 'שַׁדַּי',
        translit: 'Shaddai',
        englishLabel: 'Almighty',
        nuance: 'Patriarchal title (El Shaddai), traditionally rendered “God Almighty.”',
        language: 'Hebrew',
        searchTerm: 'H7706',
      },
      {
        strongs: 'H5945',
        lemma: 'עֶלְיוֹן',
        translit: 'Elyon',
        englishLabel: 'Most High',
        nuance: 'Poetic and liturgical title (El Elyon) celebrating God’s supreme exaltation.',
        language: 'Hebrew',
        searchTerm: 'H5945',
      },
      {
        strongs: 'G2316',
        lemma: 'Θεός',
        translit: 'Theos',
        englishLabel: 'God',
        nuance: 'Standard Greek word for God across both the Septuagint and New Testament.',
        language: 'Greek',
        searchTerm: 'G2316',
      },
      {
        strongs: 'G2962',
        lemma: 'Κύριος',
        translit: 'Kyrios',
        englishLabel: 'Lord',
        nuance: 'Greek title of authority; translates both Adonai and YHWH in the Septuagint.',
        language: 'Greek',
        searchTerm: 'G2962',
      },
    ],
  },
  {
    id: 'love-and-compassion',
    title: 'Words for Love & Compassion',
    badge: 'RELATED WORDS · LOVE & COMPASSION',
    summary:
      'Greek distinguishes agapē (covenantal, self-giving love) from phileō (warm personal affection), while Hebrew pairs ahab (heartfelt devotion) with chesed (steadfast covenant loyalty) and rachamim (tender mercy).',
    relatedWords: [
      {
        strongs: 'G0026',
        lemma: 'ἀγάπη',
        translit: 'Agape',
        englishLabel: 'Love (Self-Giving)',
        nuance: 'Covenantal, steadfast love choosing another’s good, central in New Testament ethics.',
        language: 'Greek',
        searchTerm: 'G0026',
      },
      {
        strongs: 'G0025',
        lemma: 'ἀγαπάω',
        translit: 'Agapao',
        englishLabel: 'To Love (Covenant)',
        nuance: 'Verb form of agapē: active, devoted, covenantal care and loyalty.',
        language: 'Greek',
        searchTerm: 'G0025',
      },
      {
        strongs: 'G5368',
        lemma: 'φιλέω',
        translit: 'Phileo',
        englishLabel: 'Warm Love / Affection',
        nuance: 'Warm personal affection, friendship, and tender closeness between family or friends.',
        language: 'Greek',
        searchTerm: 'G5368',
      },
      {
        strongs: 'H2617',
        lemma: 'חֶסֶד',
        translit: 'Chesed',
        englishLabel: 'Steadfast Love',
        nuance: 'Unfailing covenant faithfulness, loyal kindness, and devoted mercy.',
        language: 'Hebrew',
        searchTerm: 'H2617',
      },
      {
        strongs: 'H0157',
        lemma: 'אָהַב',
        translit: 'Ahab',
        englishLabel: 'To Love',
        nuance: 'Broad Hebrew verb for deep personal affection, delight, and covenant devotion.',
        language: 'Hebrew',
        searchTerm: 'H0157',
      },
      {
        strongs: 'H7356',
        lemma: 'רַחֲמִים',
        translit: 'Rachamim',
        englishLabel: 'Compassion',
        nuance: 'From the root for “womb”—deep, visceral tenderness and parental mercy.',
        language: 'Hebrew',
        searchTerm: 'H7356',
      },
    ],
  },
  {
    id: 'spirit-breath-soul',
    title: 'Spirit, Breath & Soul',
    badge: 'RELATED WORDS · SPIRIT & BREATH',
    summary:
      'Both Hebrew ruach and Greek pneuma unite three ideas English separates—wind, living breath, and Spirit—while nephesh and psychē describe the whole living person.',
    relatedWords: [
      {
        strongs: 'H7307',
        lemma: 'רוּחַ',
        translit: 'Ruach',
        englishLabel: 'Spirit / Wind / Breath',
        nuance: 'Moving air, life-giving breath, or God’s active Spirit in creation and prophecy.',
        language: 'Hebrew',
        searchTerm: 'H7307',
      },
      {
        strongs: 'H5315',
        lemma: 'נֶפֶשׁ',
        translit: 'Nephesh',
        englishLabel: 'Soul / Living Being',
        nuance: 'Throat, breath, appetite, and the whole animated life of a person.',
        language: 'Hebrew',
        searchTerm: 'H5315',
      },
      {
        strongs: 'H5397',
        lemma: 'נְשָׁמָה',
        translit: 'Neshamah',
        englishLabel: 'Breath of Life',
        nuance: 'Quiet breathing of life imparted by God (Genesis 2:7).',
        language: 'Hebrew',
        searchTerm: 'H5397',
      },
      {
        strongs: 'G4151',
        lemma: 'πνεῦμα',
        translit: 'Pneuma',
        englishLabel: 'Spirit / Wind / Breath',
        nuance: 'Greek counterpart to ruach: wind, breath, human spirit, or the Holy Spirit.',
        language: 'Greek',
        searchTerm: 'G4151',
      },
      {
        strongs: 'G5590',
        lemma: 'ψυχή',
        translit: 'Psyche',
        englishLabel: 'Soul / Life',
        nuance: 'Often translates nephesh in the Septuagint—one’s life, inner self, or soul.',
        language: 'Greek',
        searchTerm: 'G5590',
      },
    ],
  },
  {
    id: 'word-and-speech',
    title: 'Word, Speech & Message',
    badge: 'RELATED WORDS · WORD & SPEECH',
    summary:
      'Hebrew dabar means both a spoken word and a concrete deed, echoed in Greek by logos (reasoned message or creative Word) and rhēma (a specific spoken utterance).',
    relatedWords: [
      {
        strongs: 'H1697',
        lemma: 'דָּבָר',
        translit: 'Dabar',
        englishLabel: 'Word / Matter / Deed',
        nuance: 'Spoken word, divine message, or an event—speech viewed as active reality.',
        language: 'Hebrew',
        searchTerm: 'H1697',
      },
      {
        strongs: 'G3056',
        lemma: 'λόγος',
        translit: 'Logos',
        englishLabel: 'Word / Message',
        nuance: 'Ordered message, teaching, or the divine Word announced in John 1:1.',
        language: 'Greek',
        searchTerm: 'G3056',
      },
      {
        strongs: 'G4487',
        lemma: 'ῥῆμα',
        translit: 'Rhema',
        englishLabel: 'Spoken Word / Saying',
        nuance: 'A specific spoken statement, command, or promise uttered in the moment.',
        language: 'Greek',
        searchTerm: 'G4487',
      },
    ],
  },
  {
    id: 'faith-and-truth',
    title: 'Faith, Trust & Truth',
    badge: 'RELATED WORDS · FAITH & TRUTH',
    summary:
      'Hebrew emunah and emet share a root meaning “firm, reliable, steady”—linking truth and faithfulness—while Greek pistis spans active trust, loyalty, and confident belief.',
    relatedWords: [
      {
        strongs: 'H0530',
        lemma: 'אֱמוּנָה',
        translit: 'Emunah',
        englishLabel: 'Faithfulness / Trust',
        nuance: 'Steadfastness, reliability, and loyal trust—related to the familiar word “Amen.”',
        language: 'Hebrew',
        searchTerm: 'H0530',
      },
      {
        strongs: 'H0571',
        lemma: 'אֱמֶת',
        translit: 'Emet',
        englishLabel: 'Truth / Reliability',
        nuance: 'What is firm, trustworthy, and enduring—truthfulness proved in action.',
        language: 'Hebrew',
        searchTerm: 'H0571',
      },
      {
        strongs: 'G4102',
        lemma: 'πίστις',
        translit: 'Pistis',
        englishLabel: 'Faith / Trustworthiness',
        nuance: 'Confident trust, allegiance, and faithfulness toward God or another person.',
        language: 'Greek',
        searchTerm: 'G4102',
      },
      {
        strongs: 'G0225',
        lemma: 'ἀλήθεια',
        translit: 'Aletheia',
        englishLabel: 'Truth / Reality',
        nuance: 'Literally “unconcealed”—open, genuine truth and fidelity to reality.',
        language: 'Greek',
        searchTerm: 'G0225',
      },
    ],
  },
  {
    id: 'grace-mercy-peace',
    title: 'Grace, Mercy & Peace',
    badge: 'RELATED WORDS · GRACE & PEACE',
    summary:
      'Across the Testaments, chen and charis express unearned favor and beauty, eleos highlights compassionate rescue, and shalom and eirēnē picture wholeness and well-being.',
    relatedWords: [
      {
        strongs: 'H2580',
        lemma: 'חֵן',
        translit: 'Chen',
        englishLabel: 'Grace / Favor',
        nuance: 'Gracious acceptance, kindness, or welcoming favor shown to another.',
        language: 'Hebrew',
        searchTerm: 'H2580',
      },
      {
        strongs: 'H7965',
        lemma: 'שָׁלוֹם',
        translit: 'Shalom',
        englishLabel: 'Peace / Wholeness',
        nuance: 'Far more than absence of war—flourishing, completeness, harmony, and well-being.',
        language: 'Hebrew',
        searchTerm: 'H7965',
      },
      {
        strongs: 'G5485',
        lemma: 'χάρις',
        translit: 'Charis',
        englishLabel: 'Grace / Gift',
        nuance: 'Freely given favor, kindness, generosity, and gratitude.',
        language: 'Greek',
        searchTerm: 'G5485',
      },
      {
        strongs: 'G1656',
        lemma: 'ἔλεος',
        translit: 'Eleos',
        englishLabel: 'Mercy / Compassion',
        nuance: 'Active compassion reaching out to relieve someone in need or distress.',
        language: 'Greek',
        searchTerm: 'G1656',
      },
      {
        strongs: 'G1515',
        lemma: 'εἰρήνη',
        translit: 'Eirene',
        englishLabel: 'Peace / Harmony',
        nuance: 'Greek translation of shalom: peace, reconciliation, and tranquil wholeness.',
        language: 'Greek',
        searchTerm: 'G1515',
      },
    ],
  },
  {
    id: 'heart-and-mind',
    title: 'Heart, Mind & Inner Being',
    badge: 'RELATED WORDS · HEART & MIND',
    summary:
      'In biblical Hebrew, lev (heart) is the center of thinking, memory, and choice—not only emotion—whereas Greek pairs kardia (heart) with nous (reflective mind).',
    relatedWords: [
      {
        strongs: 'H3820',
        lemma: 'לֵב',
        translit: 'Lev',
        englishLabel: 'Heart / Mind',
        nuance: 'The inner person: seat of wisdom, moral will, thought, and emotion.',
        language: 'Hebrew',
        searchTerm: 'H3820',
      },
      {
        strongs: 'G2588',
        lemma: 'καρδία',
        translit: 'Kardia',
        englishLabel: 'Heart / Inner Self',
        nuance: 'Core of inner life—thoughts, desires, conscience, and devotion.',
        language: 'Greek',
        searchTerm: 'G2588',
      },
      {
        strongs: 'G3563',
        lemma: 'νοῦς',
        translit: 'Nous',
        englishLabel: 'Mind / Understanding',
        nuance: 'Faculty of perception, discernment, and thoughtful moral judgment.',
        language: 'Greek',
        searchTerm: 'G3563',
      },
    ],
  },
  {
    id: 'light-glory-holiness',
    title: 'Light, Glory & Holiness',
    badge: 'RELATED WORDS · LIGHT & GLORY',
    summary:
      'Hebrew kavod literally evokes “weight” or radiant majesty, reflected in Greek doxa (splendor), while qadosh and hagios describe what is set apart for sacred purpose.',
    relatedWords: [
      {
        strongs: 'H0216',
        lemma: 'אוֹר',
        translit: 'Or',
        englishLabel: 'Light',
        nuance: 'Physical daylight, dawn, and poetic symbol of life, clarity, and guidance.',
        language: 'Hebrew',
        searchTerm: 'H0216',
      },
      {
        strongs: 'G5457',
        lemma: 'φῶς',
        translit: 'Phos',
        englishLabel: 'Light',
        nuance: 'Radiance, illumination, and moral or spiritual clarity.',
        language: 'Greek',
        searchTerm: 'G5457',
      },
      {
        strongs: 'H3519',
        lemma: 'כָּבוֹד',
        translit: 'Kavod',
        englishLabel: 'Glory / Weight',
        nuance: 'From “heavy”—honor, majesty, and the radiant presence of God.',
        language: 'Hebrew',
        searchTerm: 'H3519',
      },
      {
        strongs: 'G1391',
        lemma: 'δόξα',
        translit: 'Doxa',
        englishLabel: 'Glory / Splendor',
        nuance: 'Used in the Septuagint for kavod: visible brilliance, honor, and majesty.',
        language: 'Greek',
        searchTerm: 'G1391',
      },
      {
        strongs: 'H6918',
        lemma: 'קָדוֹשׁ',
        translit: 'Qadosh',
        englishLabel: 'Holy / Set Apart',
        nuance: 'Dedicated, distinct, and consecrated to God’s sacred purity.',
        language: 'Hebrew',
        searchTerm: 'H6918',
      },
      {
        strongs: 'G0040',
        lemma: 'ἅγιος',
        translit: 'Hagios',
        englishLabel: 'Holy / Consecrated',
        nuance: 'Set apart for God; echoes qadosh across Greek Scripture.',
        language: 'Greek',
        searchTerm: 'G0040',
      },
    ],
  },
  {
    id: 'wisdom-and-knowledge',
    title: 'Wisdom & Knowledge',
    badge: 'RELATED WORDS · WISDOM',
    summary:
      'Hebrew chokmah starts with practical, skillful craftsmanship before rising to moral insight, while da‘at and gnōsis emphasize relational, lived knowledge rather than abstract theory.',
    relatedWords: [
      {
        strongs: 'H2451',
        lemma: 'חָכְמָה',
        translit: 'Chokmah',
        englishLabel: 'Wisdom / Skill',
        nuance: 'Practical skill in living, artistry, and discerning reverence.',
        language: 'Hebrew',
        searchTerm: 'H2451',
      },
      {
        strongs: 'H1847',
        lemma: 'דַּעַת',
        translit: "Da'at",
        englishLabel: 'Knowledge / Discernment',
        nuance: 'Personal, experiential knowing rooted in attentive relationship.',
        language: 'Hebrew',
        searchTerm: 'H1847',
      },
      {
        strongs: 'G4678',
        lemma: 'σοφία',
        translit: 'Sophia',
        englishLabel: 'Wisdom',
        nuance: 'Broad insight, moral prudence, and understanding of how life holds together.',
        language: 'Greek',
        searchTerm: 'G4678',
      },
      {
        strongs: 'G1108',
        lemma: 'γνῶσις',
        translit: 'Gnosis',
        englishLabel: 'Knowledge',
        nuance: 'Direct recognition, learning, and lived acquaintance with truth.',
        language: 'Greek',
        searchTerm: 'G1108',
      },
    ],
  },
  {
    id: 'salvation-and-redemption',
    title: 'Salvation, Healing & Redemption',
    badge: 'RELATED WORDS · SALVATION & HEALING',
    summary:
      'Biblical words for salvation weave together rescue into spacious freedom (yeshuah), restoring wholeness (rapha, sōzō), and family-style ransom or deliverance (ga’al).',
    relatedWords: [
      {
        strongs: 'H3444',
        lemma: 'יְשׁוּעָה',
        translit: 'Yeshuah',
        englishLabel: 'Salvation / Deliverance',
        nuance: 'Rescue, victory, and spacious relief—shares the root behind the name Joshua/Jesus.',
        language: 'Hebrew',
        searchTerm: 'H3444',
      },
      {
        strongs: 'H7495',
        lemma: 'רָפָא',
        translit: 'Rapha',
        englishLabel: 'To Heal / Restore',
        nuance: 'Mending physical wounds, restoring land, and renewing broken lives.',
        language: 'Hebrew',
        searchTerm: 'H7495',
      },
      {
        strongs: 'H1350',
        lemma: 'גָּאַל',
        translit: "Ga'al",
        englishLabel: 'To Redeem',
        nuance: 'Acting as a kinsman-redeemer to buy back, protect, and restore family.',
        language: 'Hebrew',
        searchTerm: 'H1350',
      },
      {
        strongs: 'G4991',
        lemma: 'σωτηρία',
        translit: 'Soteria',
        englishLabel: 'Salvation / Rescue',
        nuance: 'Deliverance from danger, preservation, and enduring spiritual wholeness.',
        language: 'Greek',
        searchTerm: 'G4991',
      },
      {
        strongs: 'G4982',
        lemma: 'σῴζω',
        translit: 'Sozo',
        englishLabel: 'To Save / Heal',
        nuance: 'Used in the Gospels both for healing bodies and rescuing lives.',
        language: 'Greek',
        searchTerm: 'G4982',
      },
    ],
  },
];

// ============================================================================
// LOOKUP TABLES & ZERO-FRICTION NORMALIZERS
// ============================================================================

const FAMILY_BY_ID = new Map<string, WordFamilyInsight>(
  WORD_INSIGHT_FAMILIES.map((family) => [family.id, family]),
);

const FAMILY_BY_STRONGS = new Map<string, WordFamilyInsight>();
for (const family of WORD_INSIGHT_FAMILIES) {
  for (const ref of family.relatedWords) {
    FAMILY_BY_STRONGS.set(ref.strongs, family);
  }
}
// Alternate Tetragrammaton Strong's (יְהֹוִה pointed with Elohim vowels)
FAMILY_BY_STRONGS.set('H3069', FAMILY_BY_ID.get('names-of-god')!);

const HEBREW_CHAR_RE = /[\u0590-\u05FF]/;
const GREEK_CHAR_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const STRONGS_RAW_RE = /^(?:STRONGS?\s*:?\s*)?([HG])?\s*0*(\d{1,5})[A-Z]*$/i;

/**
 * Strip Hebrew niqqud / cantillation marks (U+0591..U+05C7) and keep consonantal letters.
 */
export function stripHebrewConsonants(raw?: string | null): string {
  if (!raw) return '';
  let out = '';
  for (const ch of raw.replace(/[\u0591-\u05C7]/g, '')) {
    if (ch >= '\u05D0' && ch <= '\u05EA') {
      out += ch;
    }
  }
  return out;
}

/**
 * Normalize Greek text to uppercase base letters without accents, breathings, or nomina-sacra overlines.
 */
export function normalizeGreekLemmaKey(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ςϲ]/gi, 'σ')
    .toUpperCase()
    .replace(/Ϲ/g, 'Σ')
    .replace(/[^Α-Ω]/g, '');
}

const HEBREW_TO_STRONGS: Record<string, string> = {
  יהוה: 'H3068',
  אלהים: 'H0430',
  אלהי: 'H0430',
  אדני: 'H0136',
  אל: 'H0410',
  שדי: 'H7706',
  עליון: 'H5945',
  חסד: 'H2617',
  אהב: 'H0157',
  אהבה: 'H0157',
  רחמים: 'H7356',
  רחם: 'H7356',
  רוח: 'H7307',
  נפש: 'H5315',
  נשמה: 'H5397',
  דבר: 'H1697',
  דברים: 'H1697',
  אמונה: 'H0530',
  אמת: 'H0571',
  חן: 'H2580',
  שלום: 'H7965',
  לב: 'H3820',
  לבב: 'H3820',
  אור: 'H0216',
  כבוד: 'H3519',
  קדוש: 'H6918',
  קדש: 'H6918',
  חכמה: 'H2451',
  דעת: 'H1847',
  ישועה: 'H3444',
  ישע: 'H3444',
  רפא: 'H7495',
  גאל: 'H1350',
};

const HEBREW_INSEPARABLE_PREFIXES = new Set(['ו', 'ה', 'ב', 'ל', 'כ', 'מ', 'ש']);

const NOMINA_SACRA_CONTRACTIONS: Record<string, string> = {
  // Jesus (G2424)
  ΙΣ: 'G2424',
  ΙΝ: 'G2424',
  ΙΗ: 'G2424',
  ΙΥ: 'G2424',
  ΙΗΣ: 'G2424',
  ΙΗΝ: 'G2424',
  ΙΗΥ: 'G2424',
  ΙΟΥ: 'G2424',
  // Christ (G5547)
  ΧΣ: 'G5547',
  ΧΝ: 'G5547',
  ΧΥ: 'G5547',
  ΧΩ: 'G5547',
  ΧΡΣ: 'G5547',
  ΧΡΝ: 'G5547',
  // God (G2316)
  ΘΣ: 'G2316',
  ΘΝ: 'G2316',
  ΘΥ: 'G2316',
  ΘΩ: 'G2316',
  // Lord (G2962)
  ΚΣ: 'G2962',
  ΚΝ: 'G2962',
  ΚΥ: 'G2962',
  ΚΩ: 'G2962',
  ΚΕ: 'G2962',
  // Spirit (G4151)
  ΠΝΑ: 'G4151',
  ΠΝΣ: 'G4151',
  ΠΝΙ: 'G4151',
  ΠΝΤΣ: 'G4151',
  // Son (G5207)
  ΥΣ: 'G5207',
  ΥΝ: 'G5207',
  ΥΥ: 'G5207',
  ΥΩ: 'G5207',
  // Father (G3962)
  ΠΗΡ: 'G3962',
  ΠΡΣ: 'G3962',
  ΠΡΙ: 'G3962',
  ΠΡΑ: 'G3962',
  // Cross (G4716)
  ΣΤΣ: 'G4716',
  ΣΤΡΣ: 'G4716',
  ΣΤΝ: 'G4716',
};

const GREEK_TO_STRONGS: Record<string, string> = {
  ...NOMINA_SACRA_CONTRACTIONS,
  // Jesus
  ΙΗΣΟΥΣ: 'G2424',
  ΙΗΣΟΥΝ: 'G2424',
  ΙΗΣΟΥ: 'G2424',
  // Christ
  ΧΡΙΣΤΟΣ: 'G5547',
  ΧΡΙΣΤΟΝ: 'G5547',
  ΧΡΙΣΤΟΥ: 'G5547',
  ΧΡΙΣΤΩ: 'G5547',
  // God
  ΘΕΟΣ: 'G2316',
  ΘΕΟΝ: 'G2316',
  ΘΕΟΥ: 'G2316',
  ΘΕΩ: 'G2316',
  ΘΕΕ: 'G2316',
  // Lord
  ΚΥΡΙΟΣ: 'G2962',
  ΚΥΡΙΟΝ: 'G2962',
  ΚΥΡΙΟΥ: 'G2962',
  ΚΥΡΙΩ: 'G2962',
  ΚΥΡΙΕ: 'G2962',
  // Spirit
  ΠΝΕΥΜΑ: 'G4151',
  ΠΝΕΥΜΑΤΟΣ: 'G4151',
  ΠΝΕΥΜΑΤΙ: 'G4151',
  // Son
  ΥΙΟΣ: 'G5207',
  ΥΙΟΝ: 'G5207',
  ΥΙΟΥ: 'G5207',
  ΥΙΩ: 'G5207',
  ΥΙΕ: 'G5207',
  // Father
  ΠΑΤΗΡ: 'G3962',
  ΠΑΤΡΟΣ: 'G3962',
  ΠΑΤΡΙ: 'G3962',
  ΠΑΤΕΡΑ: 'G3962',
  ΠΑΤΕΡ: 'G3962',
  // Cross
  ΣΤΑΥΡΟΣ: 'G4716',
  ΣΤΑΥΡΟΝ: 'G4716',
  ΣΤΑΥΡΟΥ: 'G4716',
  ΣΤΑΥΡΩ: 'G4716',
  // Love
  ΑΓΑΠΗ: 'G0026',
  ΑΓΑΠΗΣ: 'G0026',
  ΑΓΑΠΗΝ: 'G0026',
  ΑΓΑΠΑΩ: 'G0025',
  ΑΓΑΠΩ: 'G0025',
  ΑΓΑΠΑΣ: 'G0025',
  ΑΓΑΠΑ: 'G0025',
  ΗΓΑΠΗΣΕΝ: 'G0025',
  ΦΙΛΕΩ: 'G5368',
  ΦΙΛΩ: 'G5368',
  ΦΙΛΕΙ: 'G5368',
  // Soul
  ΨΥΧΗ: 'G5590',
  ΨΥΧΗΣ: 'G5590',
  ΨΥΧΗΝ: 'G5590',
  // Word
  ΛΟΓΟΣ: 'G3056',
  ΛΟΓΟΝ: 'G3056',
  ΛΟΓΟΥ: 'G3056',
  ΛΟΓΩ: 'G3056',
  ΡΗΜΑ: 'G4487',
  ΡΗΜΑΤΟΣ: 'G4487',
  ΡΗΜΑΤΑ: 'G4487',
  // Faith & Truth
  ΠΙΣΤΙΣ: 'G4102',
  ΠΙΣΤΕΩΣ: 'G4102',
  ΠΙΣΤΙΝ: 'G4102',
  ΠΙΣΤΕΙ: 'G4102',
  ΑΛΗΘΕΙΑ: 'G0225',
  ΑΛΗΘΕΙΑΣ: 'G0225',
  ΑΛΗΘΕΙΑΝ: 'G0225',
  // Grace, Mercy, Peace
  ΧΑΡΙΣ: 'G5485',
  ΧΑΡΙΤΟΣ: 'G5485',
  ΧΑΡΙΝ: 'G5485',
  ΧΑΡΙΤΙ: 'G5485',
  ΕΛΕΟΣ: 'G1656',
  ΕΛΕΟΥΣ: 'G1656',
  ΕΛΕΕΙ: 'G1656',
  ΕΙΡΗΝΗ: 'G1515',
  ΕΙΡΗΝΗΣ: 'G1515',
  ΕΙΡΗΝΗΝ: 'G1515',
  // Heart & Mind
  ΚΑΡΔΙΑ: 'G2588',
  ΚΑΡΔΙΑΣ: 'G2588',
  ΚΑΡΔΙΑΝ: 'G2588',
  ΝΟΥΣ: 'G3563',
  ΝΟΟΣ: 'G3563',
  ΝΟΙ: 'G3563',
  ΝΟΥΝ: 'G3563',
  // Light, Glory, Holiness
  ΦΩΣ: 'G5457',
  ΦΩΤΟΣ: 'G5457',
  ΦΩΤΙ: 'G5457',
  ΔΟΞΑ: 'G1391',
  ΔΟΞΗΣ: 'G1391',
  ΔΟΞΑΝ: 'G1391',
  ΑΓΙΟΣ: 'G0040',
  ΑΓΙΑ: 'G0040',
  ΑΓΙΟΝ: 'G0040',
  ΑΓΙΟΥ: 'G0040',
  ΑΓΙΩ: 'G0040',
  // Wisdom & Knowledge
  ΣΟΦΙΑ: 'G4678',
  ΣΟΦΙΑΣ: 'G4678',
  ΣΟΦΙΑΝ: 'G4678',
  ΓΝΩΣΙΣ: 'G1108',
  ΓΝΩΣΕΩΣ: 'G1108',
  ΓΝΩΣΙΝ: 'G1108',
  // Salvation
  ΣΩΤΗΡΙΑ: 'G4991',
  ΣΩΤΗΡΙΑΣ: 'G4991',
  ΣΩΤΗΡΙΑΝ: 'G4991',
  ΣΩΖΩ: 'G4982',
  ΣΩΣΕΙ: 'G4982',
  ΕΣΩΣΕΝ: 'G4982',
};

const DEAD_SEA_SCROLL_IDS = new Set([
  '1qisa-a',
  '1qisa-b',
  '1qphab',
  '4qgen-g',
  '4qgen-b',
  '4qgen-exod-a',
  '4qexod-lev-f',
  '11qpaleolev',
  '4qpaleoexod-m',
  '4qnum-b',
  '4qdeut-q',
  '4qdeut-j',
  '4qjosh-a',
  '4qjudg-a',
  '4qruth-a',
  '4qsam-a',
  '4qsam-b',
  '6qpapkgs',
  '4qkgs',
  '4qchr',
  '4qezra',
  '4qps-a',
  '11qps-a',
  '4qjob-a',
  '11qtgjob',
  '4qprov-a',
  '4qqoh-a',
  '4qcant-b',
  '4qjer-b',
  '4qjer-d',
  '4qlam',
  '4qezek-a',
  '4qdan-a',
  '4qdan-c',
  '4qxii-a',
  '4qxii-b',
  '4qxii-c',
  '4qxii-g',
  'mur-xii',
]);

const UNCIAL_CODEX_IDS = new Set([
  'codex-sinaiticus',
  'codex-vaticanus',
  'codex-alexandrinus',
  'codex-ephraemi',
  'codex-bezae',
  'codex-washingtonianus',
  'codex-claromontanus',
]);

const GREEK_PAPYRUS_IDS = new Set([
  'p52',
  'p98',
  'p137',
  'p46',
  'p66',
  'p75',
  'p64-p67',
  'p32',
  'p23',
  'p87',
  'p45',
  'p1',
  'p13',
  'p30',
  'p133',
  'p9',
  'p47',
  'p115',
  'p72',
  'p-rylands-458',
  'p-fouad-266',
  '4qlxxlev-b',
  'chester-beatty-4-5',
  'chester-beatty-6',
  'chester-beatty-7',
  'chester-beatty-9-10',
]);

const MASORETIC_CODEX_IDS = new Set([
  'leningrad-codex',
  'aleppo-codex',
  'cairo-codex-prophets',
  'damascus-pentateuch',
]);

function inferDefaultPrefix(input: WordInsightQueryInput): 'H' | 'G' | null {
  const lang = input.language?.trim().toLowerCase() ?? '';
  if (lang.includes('hebrew') || lang.includes('aramaic')) return 'H';
  if (lang.includes('greek') || lang.includes('koine')) return 'G';

  const sample = `${input.originalWord ?? ''} ${input.ancientWord ?? ''}`;
  if (HEBREW_CHAR_RE.test(sample)) return 'H';
  if (GREEK_CHAR_RE.test(sample)) return 'G';

  const ms = input.manuscriptId?.trim().toLowerCase() ?? '';
  if (ms && (DEAD_SEA_SCROLL_IDS.has(ms) || MASORETIC_CODEX_IDS.has(ms))) return 'H';
  if (ms && (UNCIAL_CODEX_IDS.has(ms) || GREEK_PAPYRUS_IDS.has(ms))) return 'G';

  return null;
}

/**
 * Normalize Strong's inputs such as "H3068", "H03068", "G26", or "3068" (with language context)
 * into canonical 4-digit padded keys ("H3068", "G0026").
 */
export function normalizeInsightStrongs(
  raw?: string | null,
  defaultPrefix?: 'H' | 'G' | null,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = STRONGS_RAW_RE.exec(trimmed);
  if (!match) return null;

  const prefix = (match[1]?.toUpperCase() as 'H' | 'G' | undefined) ?? defaultPrefix ?? null;
  if (!prefix) return null;

  const num = Number.parseInt(match[2], 10);
  if (!Number.isFinite(num) || num <= 0) return null;

  return `${prefix}${String(num).padStart(4, '0')}`;
}

function resolveHebrewStrongs(word?: string | null): string | null {
  const consonants = stripHebrewConsonants(word);
  if (!consonants) return null;
  if (HEBREW_TO_STRONGS[consonants]) return HEBREW_TO_STRONGS[consonants];

  if (consonants.length >= 3 && HEBREW_INSEPARABLE_PREFIXES.has(consonants[0])) {
    const stem = consonants.slice(1);
    if (HEBREW_TO_STRONGS[stem]) return HEBREW_TO_STRONGS[stem];
  }
  return null;
}

function resolveGreekMatch(word?: string | null): {
  strongs: string | null;
  isUncialNominaSacra: boolean;
} {
  const key = normalizeGreekLemmaKey(word);
  if (!key) return { strongs: null, isUncialNominaSacra: false };
  const isUncialNominaSacra = Boolean(NOMINA_SACRA_CONTRACTIONS[key]);
  const strongs = GREEK_TO_STRONGS[key] ?? null;
  return { strongs, isUncialNominaSacra };
}

function getManuscriptHabitNote(manuscriptId?: string | null): WordInsightNote | null {
  if (!manuscriptId) return null;
  const id = manuscriptId.trim().toLowerCase();
  if (!id) return null;

  if (DEAD_SEA_SCROLL_IDS.has(id) || /^[146]q|^11q/.test(id)) {
    return MANUSCRIPT_HABIT_DSS;
  }
  if (UNCIAL_CODEX_IDS.has(id)) {
    return MANUSCRIPT_HABIT_UNCIAL;
  }
  if (GREEK_PAPYRUS_IDS.has(id) || /^p\d+/.test(id)) {
    return MANUSCRIPT_HABIT_PAPYRI;
  }
  if (MASORETIC_CODEX_IDS.has(id)) {
    return MANUSCRIPT_HABIT_MASORETIC;
  }
  return null;
}

function isGreekManuscript(manuscriptId?: string | null): boolean {
  if (!manuscriptId) return false;
  const id = manuscriptId.trim().toLowerCase();
  return UNCIAL_CODEX_IDS.has(id) || GREEK_PAPYRUS_IDS.has(id) || /^p\d+/.test(id);
}

/**
 * Curated highlights for quick-browse shelves or overview panels.
 */
export const ALL_INSIGHT_TOPICS: InsightTopicHighlight[] = [
  {
    id: TETRAGRAMMATON_NOTE.id,
    title: TETRAGRAMMATON_NOTE.title,
    badge: TETRAGRAMMATON_NOTE.badge,
    summary: TETRAGRAMMATON_NOTE.body,
    sampleStrongs: 'H3068',
    sampleWord: 'יהוה',
    scribalNoteId: TETRAGRAMMATON_NOTE.id,
    wordFamilyId: 'names-of-god',
  },
  {
    id: NOMINA_SACRA_NOTES.G2424.id,
    title: NOMINA_SACRA_NOTES.G2424.title,
    badge: NOMINA_SACRA_NOTES.G2424.badge,
    summary: NOMINA_SACRA_NOTES.G2424.body,
    sampleStrongs: 'G2424',
    sampleWord: 'Ι̅Σ̅',
    scribalNoteId: NOMINA_SACRA_NOTES.G2424.id,
  },
  {
    id: MANUSCRIPT_HABIT_DSS.id,
    title: MANUSCRIPT_HABIT_DSS.title,
    badge: MANUSCRIPT_HABIT_DSS.badge,
    summary: MANUSCRIPT_HABIT_DSS.body,
    sampleStrongs: 'H3068',
    sampleWord: 'יהוה',
    scribalNoteId: MANUSCRIPT_HABIT_DSS.id,
  },
  {
    id: MANUSCRIPT_HABIT_UNCIAL.id,
    title: MANUSCRIPT_HABIT_UNCIAL.title,
    badge: MANUSCRIPT_HABIT_UNCIAL.badge,
    summary: MANUSCRIPT_HABIT_UNCIAL.body,
    sampleStrongs: 'G3056',
    sampleWord: 'ΛΟΓΟΣ',
    scribalNoteId: MANUSCRIPT_HABIT_UNCIAL.id,
  },
  {
    id: MANUSCRIPT_HABIT_MASORETIC.id,
    title: MANUSCRIPT_HABIT_MASORETIC.title,
    badge: MANUSCRIPT_HABIT_MASORETIC.badge,
    summary: MANUSCRIPT_HABIT_MASORETIC.body,
    sampleStrongs: 'H0430',
    sampleWord: 'אֱלֹהִים',
    scribalNoteId: MANUSCRIPT_HABIT_MASORETIC.id,
  },
  ...WORD_INSIGHT_FAMILIES.map((family) => ({
    id: `topic-${family.id}`,
    title: family.title,
    badge: family.badge,
    summary: family.summary,
    sampleStrongs: family.relatedWords[0].strongs,
    sampleWord: family.relatedWords[0].lemma,
    wordFamilyId: family.id,
  })),
];

/**
 * Look up non-controversial scribal/paleography notes and related word families
 * for an active Bible word and manuscript witness.
 */
export function getWordInsights(input: WordInsightQueryInput): WordInsightBundle | null {
  const defaultPrefix = inferDefaultPrefix(input);
  let matchedStrongs = normalizeInsightStrongs(input.strongs, defaultPrefix);

  const originalGreek = resolveGreekMatch(input.originalWord);
  const ancientGreek = resolveGreekMatch(input.ancientWord);
  const detectedUncialNominaSacra =
    originalGreek.isUncialNominaSacra || ancientGreek.isUncialNominaSacra;

  if (!matchedStrongs) {
    matchedStrongs =
      resolveHebrewStrongs(input.originalWord) ??
      resolveHebrewStrongs(input.ancientWord) ??
      originalGreek.strongs ??
      ancientGreek.strongs ??
      null;
  }

  if (!matchedStrongs && input.gloss) {
    const cleanGloss = input.gloss.trim().toLowerCase();
    if (
      (cleanGloss.includes('yahweh') || cleanGloss.includes('yhwh')) &&
      defaultPrefix !== 'G'
    ) {
      matchedStrongs = 'H3068';
    }
  }

  const scribalNotes: WordInsightNote[] = [];
  const seenNoteIds = new Set<string>();
  const pushNote = (note: WordInsightNote | null | undefined) => {
    if (!note || seenNoteIds.has(note.id)) return;
    seenNoteIds.add(note.id);
    scribalNotes.push(note);
  };

  // 1. Primary word-level scribal & paleographic insights
  if (matchedStrongs === 'H3068' || matchedStrongs === 'H3069') {
    pushNote(TETRAGRAMMATON_NOTE);
  }

  if (matchedStrongs && NOMINA_SACRA_NOTES[matchedStrongs]) {
    const nonGreekMs =
      Boolean(input.manuscriptId) &&
      !isGreekManuscript(input.manuscriptId) &&
      defaultPrefix === 'H';
    if (!nonGreekMs || detectedUncialNominaSacra) {
      pushNote(NOMINA_SACRA_NOTES[matchedStrongs]);
    }
  } else if (detectedUncialNominaSacra && isGreekManuscript(input.manuscriptId)) {
    const fallbackCode = originalGreek.strongs ?? ancientGreek.strongs;
    if (fallbackCode && NOMINA_SACRA_NOTES[fallbackCode]) {
      pushNote(NOMINA_SACRA_NOTES[fallbackCode]);
    }
  }

  // 2. Contextual manuscript writing habit (secondary concise note)
  pushNote(getManuscriptHabitNote(input.manuscriptId));

  // 3. Matching Related Word Family
  const wordFamily = matchedStrongs ? FAMILY_BY_STRONGS.get(matchedStrongs) ?? null : null;

  if (scribalNotes.length === 0 && !wordFamily) {
    return null;
  }

  return {
    matchedStrongs,
    scribalNotes,
    wordFamily,
  };
}

export type JourneyArc = 'origins' | 'codices' | 'today';

export type JourneyGlossaryKey =
  | 'scroll'
  | 'codex'
  | 'papyrus'
  | 'parchment'
  | 'dead-sea-scrolls'
  | 'septuagint'
  | 'masoretic-text'
  | 'critical-edition'
  | 'lexicon'
  | 'textual-variant';

export interface JourneyArcMeta {
  id: JourneyArc;
  number: number;
  label: string;
  shortLabel: string;
  stepRange: [number, number];
}

export interface JourneyManuscriptCard {
  manuscriptId: string;
  title: string;
  dateDisplay: string;
  imagePath: string;
  caption: string;
}

export interface JourneyCanonSnapshot {
  label: string;
  boundCount: number;
  separateCount: number;
  unwrittenCount: number;
  note: string;
}

export interface JourneyTranslationStop {
  year: string;
  name: string;
  note: string;
}

export interface JourneyCodexJump {
  sourceId: string;
  label: string;
  dateDisplay: string;
}

export interface JourneyVerseJump {
  bookId: string;
  chapter: number;
  verse: number;
  label: string;
  sublabel: string;
}

export interface IntroJourneyStep {
  id: string;
  stepNumber: number;
  arc: JourneyArc;
  arcLabel: string;
  eraBadge: string;
  title: string;
  subtitle: string;
  biteSizedPoints: string[];
  takeaway: string;
  manuscriptCards?: JourneyManuscriptCard[];
  canonSnapshot?: JourneyCanonSnapshot;
  glossaryTerms?: JourneyGlossaryKey[];
  survivalFactors?: boolean;
  translationChain?: JourneyTranslationStop[];
  codexJumps?: JourneyCodexJump[];
  verseJumps?: JourneyVerseJump[];
  showExploreAllCta?: boolean;
}

export interface JourneyGlossaryEntry {
  key: JourneyGlossaryKey;
  term: string;
  shortLabel: string;
  plainDefinition: string;
  whyItMatters: string;
}

export interface JourneySurvivalFactor {
  id: string;
  title: string;
  regionExample: string;
  explanation: string;
}

export const JOURNEY_ARCS: JourneyArcMeta[] = [
  {
    id: 'origins',
    number: 1,
    label: '1. Origins',
    shortLabel: 'Origins',
    stepRange: [1, 4],
  },
  {
    id: 'codices',
    number: 2,
    label: '2. The Great Codices',
    shortLabel: 'Great Codices',
    stepRange: [5, 7],
  },
  {
    id: 'today',
    number: 3,
    label: '3. From Ink to Today',
    shortLabel: 'Ink to Today',
    stepRange: [8, 10],
  },
];

export const JOURNEY_GLOSSARY: Record<JourneyGlossaryKey, JourneyGlossaryEntry> = {
  scroll: {
    key: 'scroll',
    term: 'Scroll',
    shortLabel: 'Scroll',
    plainDefinition:
      'A long continuous sheet of leather or papyrus rolled around wooden handles, usually holding a single biblical book like Isaiah or Psalms.',
    whyItMatters:
      'For over a thousand years, Scripture circulated as separate scrolls—not one bound volume.',
  },
  codex: {
    key: 'codex',
    term: 'Codex',
    shortLabel: 'Codex',
    plainDefinition:
      'Folded sheets of papyrus or parchment stitched along a spine—the ancient ancestor of the modern leafed book.',
    whyItMatters:
      'Early Christians pioneered the codex so they could bind four Gospels, Paul’s letters, and eventually all 66 books inside one cover.',
  },
  papyrus: {
    key: 'papyrus',
    term: 'Papyrus',
    shortLabel: 'Papyrus',
    plainDefinition:
      'An ancient writing sheet woven from pressed Nile river reeds—light, affordable, and widely used across the Roman Empire.',
    whyItMatters:
      'Most of the earliest New Testament copies (like 𝔓52 and 𝔓66) were written on papyrus and survived in dry Egyptian sands.',
  },
  parchment: {
    key: 'parchment',
    term: 'Parchment',
    shortLabel: 'Parchment',
    plainDefinition:
      'Cleaned, stretched, and scraped animal skin (calf, sheep, or goat; fine grades are called vellum) tough enough to last over a millennium.',
    whyItMatters:
      'Durable parchment made both the Dead Sea Scrolls and giant whole-Bible codices like Sinaiticus and Leningrad possible.',
  },
  'dead-sea-scrolls': {
    key: 'dead-sea-scrolls',
    term: 'Qumran / Dead Sea Scrolls',
    shortLabel: 'Dead Sea Scrolls',
    plainDefinition:
      'Over 225 biblical scrolls among ~950 ancient Jewish manuscripts discovered in 11 desert caves near Qumran (1947–1956), dating from c. 250 BCE to 68 CE.',
    whyItMatters:
      'They pushed our oldest Hebrew Old Testament manuscripts back by roughly 1,000 years in a single generation.',
  },
  septuagint: {
    key: 'septuagint',
    term: 'Septuagint (LXX)',
    shortLabel: 'Septuagint (LXX)',
    plainDefinition:
      'The ancient Greek translation of the Hebrew Old Testament begun in Alexandria around 250 BCE (“LXX” is Roman numeral 70).',
    whyItMatters:
      'Jesus and the Apostles frequently quoted the Septuagint, and its Greek sometimes preserves Hebrew readings older than medieval copies.',
  },
  'masoretic-text': {
    key: 'masoretic-text',
    term: 'Masoretic Text',
    shortLabel: 'Masoretic Text',
    plainDefinition:
      'The authoritative Hebrew Bible carefully standardized, vowel-pointed (niqqud), and margin-checked by Jewish scholar-scribes (Masoretes) between 600 and 1000 CE.',
    whyItMatters:
      'Complete Masoretic codices like Aleppo (~930 CE) and Leningrad (1008 CE) still form the primary base of modern Old Testament translations.',
  },
  'critical-edition': {
    key: 'critical-edition',
    term: 'Critical Edition',
    shortLabel: 'Critical Edition',
    plainDefinition:
      'A scholarly Hebrew (BHS) or Greek (NA28) text compiled by comparing thousands of ancient manuscripts instead of relying on just one late copy.',
    whyItMatters:
      'Critical editions give translators the closest reconstruction of the earliest wording, with open footnotes listing manuscript differences.',
  },
  lexicon: {
    key: 'lexicon',
    term: 'Lexicon',
    shortLabel: 'Lexicon',
    plainDefinition:
      'A scholarly ancient-language dictionary (such as BDB for Hebrew and BDAG for Greek) mapping roots, grammar, and real ancient usage into English senses.',
    whyItMatters:
      'Lexicons show why a single Hebrew or Greek word can carry shades of meaning across poetry, history, and everyday 1st-century speech.',
  },
  'textual-variant': {
    key: 'textual-variant',
    term: 'Textual Variant',
    shortLabel: 'Textual Variant',
    plainDefinition:
      'Any place where two surviving ancient hand-copies differ in spelling, word order, or wording—usually tiny scribal slips, occasionally a brief phrase.',
    whyItMatters:
      'No core Christian doctrine hangs on a disputed variant, and modern Bibles openly footnote every meaningful manuscript difference.',
  },
};

export const JOURNEY_GLOSSARY_LIST: JourneyGlossaryEntry[] = Object.values(JOURNEY_GLOSSARY);

export const JOURNEY_SURVIVAL_FACTORS: JourneySurvivalFactor[] = [
  {
    id: 'desert-dryness',
    title: 'Desert Dryness',
    regionExample: 'Qumran Caves & Egyptian Sands',
    explanation:
      'Moisture normally rots papyrus and leather within decades. Bone-dry Dead Sea caves and arid Egyptian sands halted decay for 2,000 years.',
  },
  {
    id: 'monastery-vaults',
    title: 'Monastery Vaults',
    regionExample: 'St. Catherine’s (Sinai) & Vatican Library',
    explanation:
      'Remote stone libraries shielded monumental parchment Bibles—like Codex Sinaiticus and Codex Vaticanus—from wars, fires, and humid weather.',
  },
  {
    id: 'synagogue-genizot',
    title: 'Synagogue Genizot',
    regionExample: 'Cairo Ben Ezra Genizah',
    explanation:
      'Out of reverence for God’s written name, Jewish communities never threw worn scrolls away; they sealed them in storerooms (genizot), preserving medieval treasures.',
  },
  {
    id: 'continuous-recopying',
    title: 'Continuous Recopying',
    regionExample: 'Churches Across the Mediterranean',
    explanation:
      'In damp cities like Rome, Antioch, or Corinth, papyri wore out quickly—but churches made thousands of fresh copies and translations, creating an unbroken textual web.',
  },
];

export const INTRO_JOURNEY_STEPS: IntroJourneyStep[] = [
  {
    id: 'library-not-one-book',
    stepNumber: 1,
    arc: 'origins',
    arcLabel: '1. Origins',
    eraBadge: 'c. 1200 BCE–100 CE',
    title: 'A Library, Not One Book',
    subtitle: '66 books, 3 languages, and 1,500 years of hand-copied Scripture',
    biteSizedPoints: [
      'The Bible began as a 66-book library written over ~1,500 years by dozens of authors in Biblical Hebrew, Aramaic, and everyday Koine Greek.',
      'Prophets and apostles wrote on perishable papyrus and animal skin, so none of the original handwritten pages (autographs) survive today.',
      'Instead, Scripture endures through thousands of ancient hand-copies—far more than any other work from antiquity—letting scholars trace every verse back to ancient ink.',
    ],
    takeaway:
      'No original page survives—yet thousands of ancient scrolls and codices preserve the Bible better than any other book from antiquity.',
    glossaryTerms: ['scroll', 'codex', 'papyrus'],
  },
  {
    id: 'scrolls-and-silver',
    stepNumber: 2,
    arc: 'origins',
    arcLabel: '1. Origins',
    eraBadge: 'c. 1200–100 BCE',
    title: 'Scrolls & Silver in the Ancient World',
    subtitle: 'Before any bound Bible existed, each book traveled on its own scroll',
    biteSizedPoints: [
      'In ancient Jerusalem, nobody carried a single book called “the Bible.” Isaiah, Psalms, and Deuteronomy each unrolled separately as 10-to-25-foot leather or papyrus scrolls.',
      'Our oldest surviving words of Scripture aren’t on paper at all: they were scratched onto two tiny silver amulets worn around the neck around 600 BCE.',
      'Unrolled in 1979 from a tomb at Ketef Hinnom in Jerusalem, those silver strips preserve the Priestly Blessing of Numbers 6:24–26—400 years before the Dead Sea Scrolls.',
    ],
    takeaway:
      'Long before bound books existed, God’s Word lived on individual scrolls—and even tiny engraved silver amulets.',
    manuscriptCards: [
      {
        manuscriptId: 'ketef-hinnom',
        title: 'Ketef Hinnom Silver Scrolls',
        dateDisplay: 'c. 600 BCE',
        imagePath: '/images/manuscripts/ketef-hinnom.jpg',
        caption:
          'Oldest surviving words of Scripture on earth—preserving Numbers 6:24–26 inside a Jerusalem burial chamber.',
      },
    ],
    canonSnapshot: {
      label: 'Ancient Scroll Era (c. 600–250 BCE)',
      boundCount: 0,
      separateCount: 39,
      unwrittenCount: 27,
      note: 'All 39 Old Testament books circulated as separate scrolls; the 27 New Testament books lay centuries in the future.',
    },
    glossaryTerms: ['scroll', 'parchment'],
    verseJumps: [
      {
        bookId: 'numbers',
        chapter: 6,
        verse: 24,
        label: 'Trace Numbers 6:24 on Silver',
        sublabel: 'Ketef Hinnom Silver Amulets (c. 600 BCE)',
      },
    ],
  },
  {
    id: 'dead-sea-scrolls',
    stepNumber: 3,
    arc: 'origins',
    arcLabel: '1. Origins',
    eraBadge: 'c. 250 BCE–70 CE',
    title: 'The Dead Sea Scrolls Breakthrough',
    subtitle: 'Clay jars in eleven desert caves leaped our Hebrew evidence back 1,000 years',
    biteSizedPoints: [
      'In 1947, Bedouin shepherds tossed a stone into a cliffside cave near Qumran and heard pottery shatter—uncovering a 2,000-year-old Jewish library hidden before Rome’s siege.',
      'Caves 1–11 yielded over 225 biblical scrolls covering every Old Testament book except Esther (and Nehemiah), including a complete 24-foot Great Isaiah Scroll.',
      'Comparing Qumran with medieval Hebrew Bibles proved astonishing stability across a full millennium—while recovering older readings like the word “light” in Isaiah 53:11.',
    ],
    takeaway:
      'Rediscovered in 1947, the Dead Sea Scrolls pushed our oldest Hebrew Old Testament manuscripts back by a full 1,000 years.',
    manuscriptCards: [
      {
        manuscriptId: '1qisa-a',
        title: 'Great Isaiah Scroll (Col. 44)',
        dateDisplay: 'c. 125 BCE',
        imagePath: '/images/dss/1qisa-a/col_44.jpg',
        caption:
          'Column 44 preserves Isaiah 53—part of the only complete biblical book surviving from Qumran (all 66 chapters).',
      },
      {
        manuscriptId: '11qps-a',
        title: 'Great Psalms Scroll (11QPsᵃ)',
        dateDisplay: 'c. 1–50 CE',
        imagePath: '/images/manuscripts/11qps-a.jpg',
        caption:
          'Richly preserved Cave 11 leather scroll showing how Psalm collections circulated in Second Temple Judea.',
      },
    ],
    canonSnapshot: {
      label: 'When the Great Isaiah Scroll Was Copied (c. 125 BCE)',
      boundCount: 0,
      separateCount: 39,
      unwrittenCount: 27,
      note: '39 Old Testament books traveled on separate scrolls (37 recovered at Qumran; only Esther & Nehemiah absent). The 27 New Testament books were not yet written.',
    },
    glossaryTerms: ['dead-sea-scrolls', 'scroll', 'parchment'],
    codexJumps: [
      {
        sourceId: 'dead-sea-scrolls',
        label: 'Inspect Dead Sea Scrolls in 3D',
        dateDisplay: '250 BCE–68 CE',
      },
    ],
    verseJumps: [
      {
        bookId: 'isaiah',
        chapter: 53,
        verse: 11,
        label: 'Trace Isaiah 53:11 on 1QIsaᵃ',
        sublabel: 'Great Isaiah Scroll · Col. 44 (c. 125 BCE)',
      },
    ],
  },
  {
    id: 'greek-and-nt-papyri',
    stepNumber: 4,
    arc: 'origins',
    arcLabel: '1. Origins',
    eraBadge: 'c. 100–300 CE',
    title: 'Early Greek Translations & NT Papyri',
    subtitle: 'The Septuagint Old Testament and papyrus Gospels within decades of the Apostles',
    biteSizedPoints: [
      'Begun around 250 BCE in Alexandria, the Septuagint (LXX) translated the Hebrew Scriptures into everyday Koine Greek—becoming the Old Testament quoted most often by Jesus and the Apostles.',
      'Early Christians rapidly adopted folded papyrus booklets (codices) so congregations could carry multi-book clusters—like Four Gospels or Paul’s Letters—and flip straight to a passage.',
      'Dry Egyptian sands preserved over 120 early papyri, including 𝔓52 (John 18, c. 125 CE) and 𝔓66 (nearly all of John, c. 200 CE), copied within living memory of the Apostles.',
    ],
    takeaway:
      'Egyptian papyri bring us within decades of the New Testament authors—centuries closer than any other ancient biography.',
    manuscriptCards: [
      {
        manuscriptId: 'p52',
        title: 'Papyrus 52 (Rylands Fragment)',
        dateDisplay: 'c. 125 CE',
        imagePath: '/images/manuscripts/p52.jpg',
        caption:
          'Credit-card-sized scrap of John 18—our earliest surviving physical fragment of any New Testament book.',
      },
      {
        manuscriptId: 'p66',
        title: 'Papyrus 66 (Bodmer II)',
        dateDisplay: 'c. 200 CE',
        imagePath: '/images/manuscripts/p66.jpg',
        caption:
          'Nearly complete pocket codex of the Gospel of John copied around 200 CE, opening with John 1:1.',
      },
    ],
    canonSnapshot: {
      label: 'Early Church Papyrus Booklets (c. 100–300 CE)',
      boundCount: 0,
      separateCount: 66,
      unwrittenCount: 0,
      note: 'All 66 books now existed, traveling in portable multi-book papyrus clusters and Greek OT scrolls—not yet inside one cover.',
    },
    glossaryTerms: ['septuagint', 'papyrus', 'codex'],
    codexJumps: [
      {
        sourceId: 'septuagint-lxx',
        label: 'Inspect The Septuagint (LXX) in 3D',
        dateDisplay: '3rd–1st c. BCE',
      },
    ],
    verseJumps: [
      {
        bookId: 'john',
        chapter: 1,
        verse: 1,
        label: 'Trace John 1:1 on Papyrus 66',
        sublabel: 'Bodmer II Papyrus Codex (c. 200 CE)',
      },
    ],
  },
  {
    id: 'great-codices',
    stepNumber: 5,
    arc: 'codices',
    arcLabel: '2. The Great Codices',
    eraBadge: 'c. 325–450 CE',
    title: 'Why the Great Codices Changed Everything',
    subtitle: 'From separate scrolls to monumental whole-Bible parchment volumes',
    biteSizedPoints: [
      'Once Christianity became legal in the Roman Empire, wealthy scriptoria could finally bind the entire Greek Old and New Testaments inside one grand parchment codex (a “pandect”).',
      'Each massive 30-pound lectern Bible required hundreds of fine calf and sheep skins and teams of master scribes writing neat Greek capitals (uncials).',
      'Codex Sinaiticus (c. 350 CE—the oldest complete New Testament) and Codex Vaticanus (c. 325–350 CE) remain the twin 4th-century pillars anchoring modern Bibles.',
    ],
    takeaway:
      'For the first time in history, all 66 books stood together inside a single bound cover—creating the direct ancestor of your Bible.',
    manuscriptCards: [
      {
        manuscriptId: 'codex-sinaiticus',
        title: 'Codex Sinaiticus (א)',
        dateDisplay: 'c. 350 CE',
        imagePath: '/images/manuscripts/codex-sinaiticus.jpg',
        caption:
          'Oldest complete New Testament in the world, guarded for 1,500 years at St. Catherine’s Monastery at Mount Sinai.',
      },
      {
        manuscriptId: 'codex-vaticanus',
        title: 'Codex Vaticanus (B)',
        dateDisplay: 'c. 325–350 CE',
        imagePath: '/images/manuscripts/codex-vaticanus.jpg',
        caption:
          'Stately three-column Alexandrian codex prized by scholars for its disciplined, unembellished early text.',
      },
    ],
    canonSnapshot: {
      label: 'First Whole-Bible Pandects (c. 325–450 CE)',
      boundCount: 66,
      separateCount: 0,
      unwrittenCount: 0,
      note: 'All 66 books appear together inside a single monumental parchment cover for the very first time.',
    },
    glossaryTerms: ['codex', 'parchment'],
    codexJumps: [
      {
        sourceId: 'codex-sinaiticus',
        label: 'Inspect Codex Sinaiticus in 3D',
        dateDisplay: 'c. 350 CE',
      },
      {
        sourceId: 'codex-vaticanus',
        label: 'Inspect Codex Vaticanus in 3D',
        dateDisplay: 'c. 325–350 CE',
      },
    ],
  },
  {
    id: 'masoretes-hebrew-bibles',
    stepNumber: 6,
    arc: 'codices',
    arcLabel: '2. The Great Codices',
    eraBadge: 'c. 600–1008 CE',
    title: 'The Masoretes & Complete Hebrew Bibles',
    subtitle: 'Vowel points (niqqud) and margin checksums safeguard every Hebrew consonant',
    biteSizedPoints: [
      'Ancient Hebrew was written with consonants alone. Between 600 and 1000 CE, Jewish scholar-scribes called Masoretes perfected tiny vowel dots (niqqud) and musical cantillation marks to preserve exact reading.',
      'Their side and bottom margins worked like ancient checksums—counting rare spellings, middle verses, and word frequencies on every page to block scribal drift.',
      'Their pinnacle works—the Aleppo Codex (~930 CE, “The Crown”) and the Leningrad Codex (1008 CE)—still serve as the oldest complete Hebrew Bible foundation behind modern Old Testaments.',
    ],
    takeaway:
      'Masoretic vowel points and margin checksums preserved the Hebrew Bible with near-mathematical fidelity.',
    manuscriptCards: [
      {
        manuscriptId: 'aleppo-codex',
        title: 'Aleppo Codex (“The Crown”)',
        dateDisplay: 'c. 930 CE',
        imagePath: '/images/manuscripts/aleppo-codex.jpg',
        caption:
          'Proofread and vocalized by master Masorete Aaron ben Asher; praised by Maimonides as the supreme standard.',
      },
      {
        manuscriptId: 'leningrad-codex',
        title: 'Leningrad Codex (B19A)',
        dateDisplay: '1008 CE',
        imagePath: '/images/manuscripts/leningrad-codex.jpg',
        caption:
          'Copied in Cairo in 1008 CE—the oldest complete surviving Hebrew Bible and direct base text of BHS.',
      },
    ],
    canonSnapshot: {
      label: 'Complete Hebrew & Global Codices (c. 600–1008 CE)',
      boundCount: 66,
      separateCount: 0,
      unwrittenCount: 0,
      note: 'Complete 39-book Masoretic Hebrew codices anchor synagogues while 66-book Syriac, Latin, and Greek Bibles flourish across empires.',
    },
    glossaryTerms: ['masoretic-text', 'parchment'],
    codexJumps: [
      {
        sourceId: 'aleppo-codex',
        label: 'Inspect Aleppo Codex in 3D',
        dateDisplay: 'c. 930 CE',
      },
      {
        sourceId: 'leningrad-codex',
        label: 'Inspect Leningrad Codex in 3D',
        dateDisplay: '1008 CE',
      },
    ],
  },
  {
    id: 'survival-and-variants',
    stepNumber: 7,
    arc: 'codices',
    arcLabel: '2. The Great Codices',
    eraBadge: '2,000+ Years of Copying',
    title: 'Why Ancient Copies Survive — and Why They Differ',
    subtitle: 'Four forces protected ancient ink, while cross-checking resolves scribal variants',
    biteSizedPoints: [
      'Hand-copying across centuries naturally created small textual variants—overwhelmingly minor spelling differences, word-order swaps, or an occasional margin note copied into the text.',
      'Because copies multiplied independently across Egypt, Judea, Syria, and Europe, a slip in one city could never erase the original wording preserved elsewhere.',
      'No core Christian teaching depends on a disputed variant, and modern Bibles openly place transparent footnotes at every meaningful difference.',
    ],
    takeaway:
      'Having thousands of independent copies creates variants to compare—and gives scholars the exact evidence needed to resolve them.',
    survivalFactors: true,
    glossaryTerms: ['textual-variant', 'papyrus', 'parchment'],
  },
  {
    id: 'scholars-workbench',
    stepNumber: 8,
    arc: 'today',
    arcLabel: '3. From Ink to Today',
    eraBadge: '19th Century–Today',
    title: 'The Scholar’s Workbench: Critical Editions & Lexicons',
    subtitle: 'How scholars weigh thousands of manuscripts using BHS, NA28, BDB, and BDAG',
    biteSizedPoints: [
      'Instead of translating from one late medieval manuscript, scholars assemble Critical Editions: BHS for the Hebrew Old Testament (Leningrad + Dead Sea Scrolls + LXX) and NA28 for the Greek New Testament (5,800+ Greek witnesses).',
      'Standard lexicons—BDB for Biblical Hebrew & Aramaic and BDAG for Koine Greek—map every three-letter root, verb stem, and 1st-century papyrus usage into clear English senses.',
      'In this app, every verse links straight into these scholarly engines so you can inspect the exact ancient words behind the English translation.',
    ],
    takeaway:
      'Critical editions (BHS & NA28) and lexicons (BDB & BDAG) form the open, verifiable bridge between ancient ink and modern Bibles.',
    glossaryTerms: ['critical-edition', 'lexicon', 'textual-variant'],
    codexJumps: [
      {
        sourceId: 'bhs',
        label: 'BHS Critical OT',
        dateDisplay: 'Hebrew & Aramaic',
      },
      {
        sourceId: 'na28',
        label: 'NA28 Critical NT',
        dateDisplay: '5,800+ Greek MSS',
      },
      {
        sourceId: 'hebrew-lexicon',
        label: 'Hebrew Lexicon (BDB)',
        dateDisplay: 'H1–H8674',
      },
      {
        sourceId: 'greek-lexicon',
        label: 'Greek Lexicon (BDAG)',
        dateDisplay: 'G1–G5624',
      },
    ],
  },
  {
    id: 'ink-to-english',
    stepNumber: 9,
    arc: 'today',
    arcLabel: '3. From Ink to Today',
    eraBadge: '1526–Today',
    title: 'From Ancient Ink to Your English Bible',
    subtitle: 'Why ESV & BSB sometimes differ from the 1611 King James Bible',
    biteSizedPoints: [
      'When William Tyndale (1526) and the King James committee (1611) forged English Scripture, they worked from a handful of late medieval Byzantine manuscripts available in Renaissance Europe.',
      'Centuries later, archaeology unearthed Codex Sinaiticus (1859), Vaticanus facsimiles (1889), Egyptian papyri like 𝔓52 & 𝔓66 (1930s–50s), and the Dead Sea Scrolls (1947).',
      'Modern translations like ESV and BSB preserve Tyndale’s clarity while drawing on manuscripts up to 1,000 years older—and footnoting verses added by later scribes.',
    ],
    takeaway:
      'ESV and BSB differ from the 1611 KJV in a few footnotes not because the Bible changed—but because we discovered manuscripts 1,000 years older.',
    translationChain: [
      {
        year: '1526',
        name: 'Tyndale NT',
        note: 'First English New Testament translated directly from Greek; ~80% of its cadence lives on in the KJV.',
      },
      {
        year: '1599',
        name: 'Geneva Bible',
        note: 'First English Bible with numbered verses—the study Bible of Shakespeare and the Pilgrims.',
      },
      {
        year: '1611',
        name: 'King James (KJV)',
        note: 'Landmark royal revision built on late medieval Byzantine Greek and Masoretic Hebrew texts.',
      },
      {
        year: '1901',
        name: 'American Standard (ASV)',
        note: 'Early modern revision incorporating 4th-century uncials Sinaiticus (א) and Vaticanus (B).',
      },
      {
        year: 'Today',
        name: 'ESV / BSB',
        note: 'Translated from BHS & NA28 using Dead Sea Scrolls, early papyri (𝔓52, 𝔓66), and great uncials.',
      },
    ],
    glossaryTerms: ['critical-edition', 'dead-sea-scrolls'],
    codexJumps: [
      {
        sourceId: 'english-lineage',
        label: 'Inspect English Translation Lineage in 3D',
        dateDisplay: '1526–Present',
      },
    ],
  },
  {
    id: 'trace-any-verse',
    stepNumber: 10,
    arc: 'today',
    arcLabel: '3. From Ink to Today',
    eraBadge: 'Interactive Launchpad',
    title: 'Trace Any Verse Yourself',
    subtitle: 'Three quick moves to inspect real 2,000-year-old ink right now',
    biteSizedPoints: [
      '1. Zoom & Unroll — Pinch into the 3D Bible to fan out all 66 sculpted scrolls, swipe across the canon, and tap any book to unroll it.',
      '2. Tap Any Word — Tap an English word in any verse to inspect its original Hebrew or Greek lemma, root, and lexicon entry.',
      '3. Trace to the Manuscript — Open “Trace Sources” on any verse to see the exact ancient scroll or codex photo behind that line—highlighted word for word.',
    ],
    takeaway:
      'Every verse carries a verifiable 2,000-year trail. Launch a live manuscript match below—or explode the 3D Bible to explore all 66 books.',
    verseJumps: [
      {
        bookId: 'isaiah',
        chapter: 53,
        verse: 11,
        label: 'Trace Isaiah 53:11 on the Dead Sea Scrolls →',
        sublabel: 'Great Isaiah Scroll (1QIsaᵃ · Col. 44 · c. 125 BCE)',
      },
      {
        bookId: 'john',
        chapter: 1,
        verse: 1,
        label: 'Trace John 1:1 on Papyrus 66 →',
        sublabel: 'Bodmer II Gospel Codex (𝔓66 · c. 200 CE)',
      },
    ],
    showExploreAllCta: true,
  },
];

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
  essayParagraphs: string[];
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
    subtitle: 'Sixty-six books, three ancient tongues, and fifteen centuries of ink',
    essayParagraphs: [
      'Before it was ever bound inside a single leather cover, the Bible was a small library—sixty-six distinct works composed across fifteen hundred years by prophets, poets, chroniclers, and apostles writing in Hebrew, Aramaic, and everyday Koine Greek.',
      'None of their original manuscripts survive. Written on brittle Nile papyrus and cured animal skin, those first pages passed from hand to hand until the ink faded and the fibers wore thin.',
      'Yet no work from the ancient Mediterranean endures in anything like its abundance. Across desert caves, monastery vaults, and Egyptian sands, thousands of early hand-copies allow us to trace the text back toward its earliest ink.',
    ],
    takeaway:
      'Every original page has turned to dust—yet thousands of ancient scrolls and codices preserve Scripture better than any other book from antiquity.',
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
    essayParagraphs: [
      'In ancient Jerusalem, no one carried a single volume called “the Bible.” Isaiah, Psalms, and Deuteronomy each lived apart—stitched sheets of leather or papyrus wound around wooden rods, unrolled ten to twenty-five feet across a reader’s knees.',
      'Stranger still, our oldest surviving words of Scripture are not written on parchment at all. Around 600 BCE, a Jerusalem craftsman scratched them with a fine stylus onto two tiny strips of pure silver, rolled narrow enough to be worn around the neck as amulets.',
      'Carefully unrolled in 1979 from a limestone tomb at Ketef Hinnom, those silver strips preserve the Priestly Blessing of Numbers 6:24–26—four hundred years older than the Dead Sea Scrolls.',
    ],
    takeaway:
      'Long before bound pages existed, the words of Scripture lived on separate scrolls—and on two whisper-thin strips of engraved silver.',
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
    subtitle: 'Clay jars in eleven limestone caves carried our Hebrew text a thousand years backward',
    essayParagraphs: [
      'In 1947, a Bedouin shepherd tossed a stone into a cliffside cave overlooking the Dead Sea and heard pottery shatter in the dark. Inside tall linen-sealed jars lay a two-thousand-year-old Jewish library, hidden before Roman legions laid siege to Jerusalem.',
      'Over the next decade, eleven caves near Qumran yielded more than two hundred and twenty-five biblical scrolls—every Old Testament book except Esther and Nehemiah, led by the complete twenty-four-foot Great Isaiah Scroll.',
      'When scholars placed those scrolls beside medieval Hebrew Bibles, the stability across a full millennium was unmistakable—while quiet older readings, such as the word “light” in Isaiah 53:11, stepped back into view.',
    ],
    takeaway:
      'Rediscovered in 1947, the Qumran caves pushed our oldest Hebrew Old Testament manuscripts back by a full thousand years.',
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
    essayParagraphs: [
      'As Jewish communities settled across the Greek-speaking Mediterranean, scholars in Alexandria began translating the Hebrew Scriptures into Koine Greek around 250 BCE. Known as the Septuagint, this Greek Old Testament became the Scripture quoted most often by Jesus and the Apostles.',
      'Early Christians soon embraced a quiet revolution in bookmaking: the codex. Folding sheets of papyrus down the center and stitching the spine allowed congregations to carry four Gospels or Paul’s letters together and turn directly to any passage.',
      'Dry Egyptian sands preserved more than a hundred and twenty of these fragile papyri—including 𝔓52, a palm-sized scrap of John 18 copied around 125 CE, and 𝔓66, an almost complete Gospel of John from roughly 200 CE, scarcely a lifetime after the Apostles.',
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
    essayParagraphs: [
      'Once Christianity became legal in the Roman Empire, wealthy scriptoria could finally attempt something never seen before: binding the entire Greek Old and New Testaments inside one grand parchment pandect.',
      'Each massive thirty-pound lectern Bible demanded hundreds of fine calf and sheep skins, scraped luminous and ruled by hand before teams of master scribes inked disciplined columns of Greek capitals.',
      'Two survivors from that fourth-century dawn—Codex Sinaiticus, the oldest complete New Testament in existence, and Codex Vaticanus, its twin preserved in Rome—still anchor modern Bibles today.',
    ],
    takeaway:
      'For the first time in history, all sixty-six books stood together inside a single bound cover—creating the direct ancestor of your Bible.',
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
    subtitle: 'Vowel points and margin checksums guarding every Hebrew consonant',
    essayParagraphs: [
      'For over a millennium, Biblical Hebrew was written with consonants alone, its vowels carried by living recitation. Between 600 and 1000 CE, families of Jewish scholar-scribes called Masoretes perfected delicate vowel dots (niqqud) and musical cantillation marks to lock in every syllable.',
      'Along the side and bottom margins of each parchment leaf, they added microscopic statistical safeguards—counting rare spellings, tracking word frequencies, and marking the middle verse of a book so scribal drift could never go unnoticed.',
      'Their pinnacle works—the Aleppo Codex of c. 930 CE and the Leningrad Codex copied in Cairo in 1008 CE—remain the oldest complete Hebrew Bibles we hold, forming the direct base of modern Old Testament translations.',
    ],
    takeaway:
      'Masoretic vowel points and margin checksums safeguarded the Hebrew Bible with near-mathematical fidelity.',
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
    essayParagraphs: [
      'Before printing, every copy of Scripture was penned letter by letter by hand. Across centuries, copyists naturally left small footprints—minor spelling variations, swapped word order, or an occasional margin note folded into the line by a later scribe.',
      'Yet because manuscripts multiplied independently across Egypt, Judea, Syria, and Europe, a slip in one city could never erase the earlier wording preserved elsewhere. Comparing thousands of witnesses lets scholars isolate later additions with remarkable precision.',
      'No core Christian teaching depends on a disputed variant, and modern Bibles openly mark every meaningful difference in their footnotes.',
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
    subtitle: 'Weighing thousands of manuscripts through BHS, NA28, BDB, and BDAG',
    essayParagraphs: [
      'Rather than translating from one late medieval copy, modern scholars assemble critical editions—BHS for the Hebrew Old Testament (weighing Leningrad alongside the Dead Sea Scrolls and Septuagint) and NA28 for the Greek New Testament (comparing over 5,800 Greek witnesses).',
      'Standard historical lexicons—BDB for Biblical Hebrew and Aramaic, BDAG for Koine Greek—map every root, verb stem, and first-century papyrus usage into clear English senses.',
      'In this explorer, every verse links straight into those scholarly editions and lexicons so you can inspect the ancient words beneath the English page.',
    ],
    takeaway:
      'Critical editions and lexicons form an open, verifiable bridge between ancient ink and modern Bibles.',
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
    subtitle: 'Why ESV and BSB sometimes read differently from the 1611 King James',
    essayParagraphs: [
      'When William Tyndale translated the New Testament in 1526 and King James’s committee forged their landmark Bible in 1611, they worked faithfully from the handful of late medieval Byzantine manuscripts available in Renaissance Europe.',
      'Centuries later, archaeology transformed the library: Codex Sinaiticus emerged from Mount Sinai in 1859, Vaticanus facsimiles followed in 1889, Egyptian papyri like 𝔓52 and 𝔓66 surfaced in the 1930s, and the Dead Sea Scrolls opened in 1947.',
      'Modern translations like the ESV and BSB carry Tyndale’s clarity forward while drawing on manuscripts up to a thousand years older—and footnoting verses added by later scribes.',
    ],
    takeaway:
      'ESV and BSB differ from the 1611 King James in a few footnotes not because the Bible changed—but because we uncovered manuscripts a thousand years older.',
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
    subtitle: 'Three quiet moves to inspect real two-thousand-year-old ink',
    essayParagraphs: [
      'You now hold the full map—from silver amulets in Iron Age Jerusalem and clay jars above the Dead Sea to monumental fourth-century codices and modern critical editions.',
      'Pinch into the 3D Bible to fan out all sixty-six sculpted scrolls, swipe across the canon, and tap any book to unroll it. On any verse, open “View Sources” to examine its ancient scroll or codex plate—or begin right here with two living witnesses below.',
    ],
    takeaway:
      'Every verse carries a verifiable two-thousand-year trail—ready to be traced word by word.',
    verseJumps: [
      {
        bookId: 'isaiah',
        chapter: 53,
        verse: 11,
        label: 'Trace Isaiah 53:11 on the Dead Sea Scrolls',
        sublabel: 'Great Isaiah Scroll (1QIsaᵃ · Col. 44 · c. 125 BCE)',
      },
      {
        bookId: 'john',
        chapter: 1,
        verse: 1,
        label: 'Trace John 1:1 on Papyrus 66',
        sublabel: 'Bodmer II Gospel Codex (𝔓66 · c. 200 CE)',
      },
    ],
    showExploreAllCta: true,
  },
];

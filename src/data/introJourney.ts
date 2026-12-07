export type JourneyArc = 'origins' | 'codices' | 'today';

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

export interface IntroJourneyStep {
  id: string;
  stepNumber: number;
  romanNumeral: string;
  arc: JourneyArc;
  arcLabel: string;
  eraBadge: string;
  title: string;
  subtitle: string;
  essayParagraphs: string[];
  takeaway: string;
  manuscriptCards?: JourneyManuscriptCard[];
  feedbackNote?: string;
}

export const JOURNEY_ARCS: JourneyArcMeta[] = [
  {
    id: 'origins',
    number: 1,
    label: 'Part I · Origins',
    shortLabel: 'Origins',
    stepRange: [1, 4],
  },
  {
    id: 'codices',
    number: 2,
    label: 'Part II · The Great Codices',
    shortLabel: 'Great Codices',
    stepRange: [5, 7],
  },
  {
    id: 'today',
    number: 3,
    label: 'Part III · From Ink to Today',
    shortLabel: 'Ink to Today',
    stepRange: [8, 9],
  },
];

export const INTRO_JOURNEY_STEPS: IntroJourneyStep[] = [
  {
    id: 'library-not-one-book',
    stepNumber: 1,
    romanNumeral: 'I',
    arc: 'origins',
    arcLabel: 'Part I · Origins',
    eraBadge: 'c. 1200 BCE–100 CE',
    title: 'A Library, Not One Book',
    subtitle: 'Sixty-six books, three ancient tongues, and fifteen centuries of ink',
    essayParagraphs: [
      'Before it was ever bound inside a single leather cover, the Bible was a small library—sixty-six distinct works composed across fifteen hundred years by prophets, poets, chroniclers, and apostles writing in Hebrew, Aramaic, and everyday Koine Greek.',
      'None of their original manuscripts survive. Written on brittle papyrus reeds from the Nile and cured animal skin, those first pages passed from hand to hand in synagogues and house churches until the ink faded and the fibers wore thin.',
      'Yet no work from the ancient Mediterranean endures in anything like its abundance. Across desert caves, monastery vaults, and Egyptian sands, thousands of early hand-copies allow us to trace those sixty-six books back toward their earliest ink—starting with what a reader actually held in ancient Jerusalem.',
    ],
    takeaway:
      'Every original page has turned to dust—yet thousands of ancient scrolls and codices preserve Scripture better than any other book from antiquity.',
  },
  {
    id: 'scrolls-and-silver',
    stepNumber: 2,
    romanNumeral: 'II',
    arc: 'origins',
    arcLabel: 'Part I · Origins',
    eraBadge: 'c. 1200–100 BCE',
    title: 'Scrolls & Silver in the Ancient World',
    subtitle: 'Long before bound pages existed, each book traveled on its own scroll',
    essayParagraphs: [
      'In that ancient world, no one carried a single volume called “the Bible.” All thirty-nine books of the Hebrew Scriptures lived apart as separate scrolls—stitched sheets of leather or papyrus wound around wooden rods, unrolled ten to twenty-five feet across a reader’s knees, while the twenty-seven books of the New Testament still lay centuries in the future.',
      'Stranger still, our oldest surviving words of Scripture are not written on parchment or papyrus at all. Around 600 BCE, a Jerusalem craftsman scratched them with a fine stylus onto two tiny strips of pure silver, rolled narrow enough to be worn around the neck as amulets.',
      'Carefully unrolled in 1979 from a limestone tomb at Ketef Hinnom, those whisper-thin silver strips preserve the Priestly Blessing of Numbers 6:24–26—four hundred years older than the Judean library waiting in the cliffs beside the Dead Sea.',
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
  },
  {
    id: 'dead-sea-scrolls',
    stepNumber: 3,
    romanNumeral: 'III',
    arc: 'origins',
    arcLabel: 'Part I · Origins',
    eraBadge: 'c. 250 BCE–70 CE',
    title: 'The Dead Sea Scrolls Breakthrough',
    subtitle: 'Clay jars in eleven limestone caves carried our Hebrew text a thousand years backward',
    essayParagraphs: [
      'In 1947, a Bedouin shepherd tossed a stone into a cliffside cave overlooking the Dead Sea and heard pottery shatter in the dark. Inside tall linen-sealed jars lay a two-thousand-year-old Jewish library, hidden before Roman legions laid siege to Jerusalem.',
      'Over the next decade, eleven caves near Qumran yielded more than two hundred and twenty-five biblical scrolls—representing every Old Testament book except Esther and Nehemiah, led by the complete twenty-four-foot Great Isaiah Scroll copied around 125 BCE.',
      'When scholars placed those ancient leather sheets beside medieval Hebrew Bibles written a full millennium later, the continuity was unmistakable—while quiet older readings, such as the word “light” in Isaiah 53:11, stepped back into view just as Hebrew Scripture was also finding voice in Greek.',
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
  },
  {
    id: 'greek-and-nt-papyri',
    stepNumber: 4,
    romanNumeral: 'IV',
    arc: 'origins',
    arcLabel: 'Part I · Origins',
    eraBadge: 'c. 250 BCE–300 CE',
    title: 'Early Greek Translations & New Testament Papyri',
    subtitle: 'The Septuagint Old Testament and stitched papyrus booklets within decades of the Apostles',
    essayParagraphs: [
      'As Jewish communities settled across the Greek-speaking Mediterranean, scholars in Alexandria began translating the Hebrew Scriptures into Koine Greek around 250 BCE. Known as the Septuagint—or LXX, after the seventy elders of tradition—this Greek Old Testament became the Scripture quoted most often by Jesus and the Apostles.',
      'Soon after, early Christians embraced a quiet revolution in bookmaking: the codex. Instead of keeping thirty-nine scrolls and twenty-seven letters rolled separately, congregations folded sheets of woven Nile papyrus down the center and stitched the spine—making it possible to carry four Gospels or Paul’s letters together and turn straight to any passage.',
      'Dry Egyptian sands preserved more than a hundred and twenty of these fragile papyrus booklets, including 𝔓52—a palm-sized scrap of John 18 copied around 125 CE—and 𝔓66, an almost complete Gospel of John from roughly 200 CE, pointing forward to the moment the entire Bible could finally be bound inside one cover.',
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
  },
  {
    id: 'great-codices',
    stepNumber: 5,
    romanNumeral: 'V',
    arc: 'codices',
    arcLabel: 'Part II · The Great Codices',
    eraBadge: 'c. 325–450 CE',
    title: 'Why the Great Codices Changed Everything',
    subtitle: 'From separate scrolls to monumental whole-Bible parchment volumes',
    essayParagraphs: [
      'Once Christianity became legal in the Roman Empire, wealthy scriptoria could finally attempt something never seen before: binding the entire Greek Old and New Testaments inside one grand parchment volume.',
      'Unlike brittle papyrus, parchment—cleaned, stretched, and scraped calf or sheep skin—could endure for more than a millennium. Each massive thirty-pound lectern Bible demanded hundreds of fine skins, ruled by hand before teams of master scribes inked disciplined columns of Greek capitals.',
      'Two survivors from that fourth-century dawn—Codex Sinaiticus, guarded at Mount Sinai as the oldest complete New Testament in existence, and Codex Vaticanus in Rome—gathered all sixty-six books within one binding for the first time, even as Hebrew scribes continued perfecting their own sacred tradition.',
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
  },
  {
    id: 'masoretes-hebrew-bibles',
    stepNumber: 6,
    romanNumeral: 'VI',
    arc: 'codices',
    arcLabel: 'Part II · The Great Codices',
    eraBadge: 'c. 600–1008 CE',
    title: 'The Masoretes & Complete Hebrew Bibles',
    subtitle: 'Vowel points and margin checksums guarding every Hebrew consonant',
    essayParagraphs: [
      'For over a millennium, Biblical Hebrew was written with consonants alone, its vowels carried by living recitation. Between 600 and 1000 CE, families of Jewish scholar-scribes called Masoretes perfected delicate vowel dots (niqqud) and musical cantillation marks to lock in every syllable.',
      'Along the side and bottom margins of each parchment leaf, they added microscopic statistical safeguards—counting rare spellings, tracking word frequencies, and marking the middle verse of a book so scribal drift could never slip past unnoticed.',
      'Their pinnacle works—the Aleppo Codex of c. 930 CE and the Leningrad Codex copied in Cairo in 1008 CE—remain the oldest complete Hebrew Bibles we hold, raising an inevitable question: how did delicate ink endure across two thousand years of history, and why do copies sometimes differ?',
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
  },
  {
    id: 'survival-and-variants',
    stepNumber: 7,
    romanNumeral: 'VII',
    arc: 'codices',
    arcLabel: 'Part II · The Great Codices',
    eraBadge: '2,000+ Years of Copying',
    title: 'Why Ancient Copies Survive — and Why They Differ',
    subtitle: 'Desert sands, stone libraries, and continuous copying built an unbroken textual web',
    essayParagraphs: [
      'Ancient ink survived against steep odds through four quiet allies. Bone-dry Dead Sea caves and Egyptian sands halted decay for two millennia; remote monastery vaults at Sinai and Rome shielded parchment Bibles from fire and dampness; Jewish communities sealed worn scrolls inside sacred synagogue storerooms (genizot) rather than discarding God’s name; and in humid cities across the Mediterranean, churches continually recopied worn pages into an overlapping web of witnesses.',
      'Because every copy before printing was penned letter by letter by hand, scribes naturally left small footprints—minor spelling shifts, swapped word order, or an occasional margin note folded into the text by a later hand.',
      'Yet because manuscripts multiplied independently across Egypt, Judea, Syria, and Europe, no slip in one city could erase an earlier reading preserved elsewhere. Comparing thousands of witnesses lets scholars spot later additions clearly—leaving no core Christian teaching in doubt, and giving modern scholars the raw material on their workbench.',
    ],
    takeaway:
      'Having thousands of independent copies creates small variants to compare—and gives scholars the exact evidence needed to resolve them.',
  },
  {
    id: 'scholars-workbench',
    stepNumber: 8,
    romanNumeral: 'VIII',
    arc: 'today',
    arcLabel: 'Part III · From Ink to Today',
    eraBadge: '19th Century–Today',
    title: 'The Scholar’s Workbench: Critical Editions & Lexicons',
    subtitle: 'Weighing thousands of manuscripts through critical texts and historical dictionaries',
    essayParagraphs: [
      'Rather than translating from one late medieval copy, modern scholars assemble critical editions—Biblia Hebraica Stuttgartensia (BHS) for the Hebrew Old Testament, weighing the Leningrad Codex alongside the Dead Sea Scrolls and Septuagint, and the Nestle-Aland 28th edition (NA28) for the Greek New Testament, comparing more than 5,800 Greek manuscripts.',
      'Alongside those editions sit standard historical lexicons—Brown-Driver-Briggs (BDB) for Biblical Hebrew and Aramaic, and Bauer-Danker-Arndt-Gingrich (BDAG) for Koine Greek—mapping each root, verb stem, and first-century usage into its full range of English senses.',
      'Together, these critical texts and dictionaries form an open, verifiable bridge from the ancient manuscripts directly to the English Bible on your table.',
    ],
    takeaway:
      'Critical editions and lexicons form an open, verifiable bridge between ancient ink and modern Bibles.',
  },
  {
    id: 'ink-to-english',
    stepNumber: 9,
    romanNumeral: 'IX',
    arc: 'today',
    arcLabel: 'Part III · From Ink to Today',
    eraBadge: '1526–Today',
    title: 'From Ancient Ink to Your English Bible',
    subtitle: 'Five centuries of English translation, grounded in manuscripts a thousand years older',
    essayParagraphs: [
      'In 1526, William Tyndale translated the first English New Testament directly from Greek—and roughly four-fifths of his cadence echoed through the 1599 Geneva Bible (the first English Bible with numbered verses) into the landmark 1611 King James Version, all built faithfully from the handful of late medieval manuscripts known in Renaissance Europe.',
      'Centuries later, archaeology transformed the library: Codex Sinaiticus emerged from Mount Sinai in 1859, Vaticanus facsimiles followed in 1889, guiding the 1901 American Standard Version, before Egyptian papyri like 𝔓52 and 𝔓66 surfaced in the 1930s and the Dead Sea Scrolls opened in 1947.',
      'Modern translations like the ESV and BSB carry Tyndale’s clarity forward while drawing on manuscripts up to a thousand years older—and openly footnoting lines added by later scribes. Every page you explore here lets you trace an English verse back through that living stream of manuscripts.',
    ],
    takeaway:
      'Modern translations differ from 1611 in a few footnotes not because the Bible changed—but because we uncovered manuscripts a thousand years older.',
    feedbackNote:
      'As you explore, tap the Feedback button in the corner on any screen to circle anything on the page and send a voice or text note straight to the maker.',
  },
];

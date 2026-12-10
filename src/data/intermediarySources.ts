export type IntermediarySourceCategory =
  | 'codex'
  | 'corpus'
  | 'critical_edition'
  | 'lexicon'
  | 'translation';

export interface IntermediarySourceBook {
  id: string;
  shortTitle: string;
  spineLabel: string;
  title: string;
  subtitle: string;
  category: IntermediarySourceCategory;
  dateDisplay: string;
  language: string;
  location: string;
  spineColor: string;
  coverColor: string;
  accentColor: string;
  bookWidth: number;
  bookHeight: number;
  bookDepth: number;
  summary: string;
  history: string;
  uniqueInsights: string[];
  roleInTranslation: string;
  archiveUrl?: string;
  sampleImagePath?: string | null;
}

export const INTERMEDIARY_SOURCE_CATEGORY_LABELS: Record<IntermediarySourceCategory, string> = {
  codex: 'Ancient Codex',
  corpus: 'Scroll Corpus',
  critical_edition: 'Critical Edition',
  lexicon: 'Lexicon & Grammar',
  translation: 'Translation Lineage',
};

export const INTERMEDIARY_SOURCES: IntermediarySourceBook[] = [
  {
    id: 'codex-sinaiticus',
    shortTitle: 'Codex Sinaiticus',
    spineLabel: 'א · SINAITICUS',
    title: 'Codex Sinaiticus (א / 01)',
    subtitle: '4th-Century Complete Greek Bible Pandect',
    category: 'codex',
    dateDisplay: 'c. 350 CE',
    language: 'Koine Greek (Uncial)',
    location: 'London · Leipzig · St. Petersburg · Sinai',
    spineColor: '#243b5e',
    coverColor: '#192a45',
    accentColor: '#5ec2e6',
    bookWidth: 0.58,
    bookHeight: 0.84,
    bookDepth: 0.26,
    summary:
      'One of the two oldest great parchment codices of the Christian Bible and the only surviving 4th-century manuscript to preserve the entire New Testament intact, alongside large portions of the Greek Old Testament (Septuagint).',
    history:
      'Copied around 350 CE by three or four skilled scribes onto fine calf and sheepskin vellum, Sinaiticus rested for over a millennium in the dry mountain air of St. Catherine’s Monastery at the foot of Mount Sinai. In 1844 and 1859, German scholar Constantin von Tischendorf rescued and acquired leaves across three journeys, splitting the codex between Leipzig, St. Petersburg (later sold to the British Library in 1933 for £100,000), and Sinai—where 12 additional folios were rediscovered behind a walled-up room in 1975.',
    uniqueInsights: [
      'Preserves the oldest complete New Testament in a single bound book, including the end of Hebrews, the Pastoral Epistles, and Revelation.',
      'Contains thousands of visible marginal corrections made by later scribes (א¹ and א²), letting us watch ancient copyists compare manuscripts in real time.',
      'Omits later scribal additions such as Mark 16:9–20 and John 7:53–8:11, showing how early 4th-century Bibles actually ended.',
      'Includes the Epistle of Barnabas and the Shepherd of Hermas at the back, illuminating which writings early Christians read alongside Scripture.',
    ],
    roleInTranslation:
      'Alongside Codex Vaticanus, Sinaiticus anchors modern critical editions (NA28/UBS5) whenever older papyri have perished—helping translators distinguish 4th-century apostolic text from medieval Byzantine expansions.',
    archiveUrl: 'https://codexsinaiticus.org/',
    sampleImagePath: '/images/manuscripts/codex-sinaiticus.jpg',
  },
  {
    id: 'codex-vaticanus',
    shortTitle: 'Codex Vaticanus',
    spineLabel: 'B · VATICANUS',
    title: 'Codex Vaticanus (B / 03)',
    subtitle: 'Premier 4th-Century Alexandrian Bible Codex',
    category: 'codex',
    dateDisplay: 'c. 325–350 CE',
    language: 'Koine Greek (Uncial)',
    location: 'Vatican Apostolic Library (Vat.gr.1209)',
    spineColor: '#4b2c5e',
    coverColor: '#361d46',
    accentColor: '#d4af63',
    bookWidth: 0.56,
    bookHeight: 0.82,
    bookDepth: 0.24,
    summary:
      'Widely regarded by textual scholars as the single cleanest and most disciplined early Greek manuscript of both the Septuagint Old Testament and the New Testament through Hebrews 9:14.',
    history:
      'Catalogued in the Vatican Library’s very first inventory in 1475—and likely brought from Constantinople or southern Italy—Vaticanus was written on ultra-thin antelope or calfskin vellum in crisp three-column pages resembling open scrolls. Guarded tightly for centuries (Napoleon briefly carried it to Paris in 1809), its text was only published in reliable photographic facsimile in 1889–1890, transforming modern New Testament scholarship.',
    uniqueInsights: [
      'Uses tiny double-dot “umlauts” (distigmai) in the margins—some dating back to the 4th century—marking places where scribes knew of alternate readings in other copies.',
      'Preserves a remarkably tight, unembellished Alexandrian text that independently agrees with 2nd–3rd century papyri like 𝔓75 (Bodmer XIV–XV) over 90% of the time.',
      'Leaves a deliberate blank column after Mark 16:8—the only blank column in the New Testament—suggesting the scribe knew of longer endings but chose not to copy them.',
      'Breaks off mid-sentence at Hebrews 9:14 (“how much more will the blood of Christ…”); the final pages (Heb 9:14–13, 1–2 Tim, Titus, Philemon, Revelation) were lost in antiquity and replaced in the 15th century.',
    ],
    roleInTranslation:
      'Translators treat Vaticanus (B) as the gold-standard 4th-century touchstone from Matthew through Hebrews 9:14, checking every word choice and verse boundary against its disciplined uncial text.',
    archiveUrl: 'https://digi.vatlib.it/view/MSS_Vat.gr.1209',
    sampleImagePath: '/images/manuscripts/codex-vaticanus.jpg',
  },
  {
    id: 'codex-alexandrinus',
    shortTitle: 'Codex Alexandrinus',
    spineLabel: 'A · ALEXANDRINUS',
    title: 'Codex Alexandrinus (A / 02)',
    subtitle: '5th-Century Greek Pandect & Top Witness to Revelation',
    category: 'codex',
    dateDisplay: 'c. 425 CE',
    language: 'Koine Greek (Uncial)',
    location: 'British Library, London (Royal MS 1 D. VIII)',
    spineColor: '#6b2733',
    coverColor: '#4e1b24',
    accentColor: '#e4b862',
    bookWidth: 0.56,
    bookHeight: 0.81,
    bookDepth: 0.24,
    summary:
      'A monumental 5th-century Greek Bible codex written in two stately columns, bridging Alexandrian and Byzantine traditions while serving as the single most reliable ancient uncial witness to the Book of Revelation.',
    history:
      'Long treasured by the Patriarchate of Alexandria in Egypt, Codex Alexandrinus was gifted in 1627 by Patriarch Cyril Lucar to King Charles I of England—arriving just 16 years too late to be used by the 1611 King James translators! Upon entering the British Museum in 1757, it became the first of the great early uncials freely accessible to Western scholars.',
    uniqueInsights: [
      'Preserves the finest, most consistent uncial text of Revelation, Acts, and the Epistles—even outranking Sinaiticus in Revelation.',
      'Demonstrates that different sections of a single codex can reflect different manuscript streams: Byzantine-leaning in the Gospels, yet high-grade Alexandrian elsewhere.',
      'Early pioneer of large painted drop-cap initials extending into the left margin to mark new reading paragraphs.',
      'Contains the earliest surviving text of 1 Clement and 2 Clement alongside the biblical books, plus Psalm 151 and the Odes.',
    ],
    roleInTranslation:
      'Whenever Vaticanus is missing (from Hebrews 9:14 through Revelation) or diverges from Sinaiticus, translators rely heavily on Alexandrinus (A) to triangulate the earliest Greek wording.',
    archiveUrl: 'https://www.bl.uk/collection-items/codex-alexandrinus',
    sampleImagePath: '/images/manuscripts/codex-alexandrinus.jpg',
  },
  {
    id: 'leningrad-codex',
    shortTitle: 'Leningrad Codex',
    spineLabel: 'L · LENINGRAD B19A',
    title: 'Leningrad Codex (B19A)',
    subtitle: 'Oldest Complete Surviving Hebrew Bible',
    category: 'codex',
    dateDisplay: '1008 CE',
    language: 'Biblical Hebrew & Aramaic (Tiberian Masoretic)',
    location: 'National Library of Russia, St. Petersburg',
    spineColor: '#6d4425',
    coverColor: '#4f3018',
    accentColor: '#f6c85f',
    bookWidth: 0.55,
    bookHeight: 0.79,
    bookDepth: 0.25,
    summary:
      'Dated to 1008 CE, Codex Leningradensis (B19A) is the oldest complete manuscript of the Hebrew Bible in existence—and the direct base text printed in modern scholarly Hebrew Bibles.',
    history:
      'Written in Old Cairo by master scribe Samuel ben Jacob, who explicitly stated in his colophon that he vocalized and annotated the text from the celebrated manuscripts of Aaron ben Asher of Tiberias. It passed through Karaite communities in Cairo and Crimea before collector Abraham Firkovich brought it to St. Petersburg in the mid-19th century, where it survived wars and sieges completely intact.',
    uniqueInsights: [
      'Every page includes Masoretic margin notes (Masorah Parva and Magna) counting exact word frequencies and rare spellings to stop scribal drift.',
      'Features 16 stunning geometric “carpet pages” of gilded micrography—intricate patterns drawn entirely out of miniature Hebrew Scripture verses.',
      'Orders the Writings differently than English Bibles, ending the entire Hebrew Bible with 2 Chronicles rather than Malachi.',
      'Preserves full Tiberian vowel points (niqqud) and cantillation marks (te‘amim), capturing how Jewish scholars heard and chanted the text a millennium ago.',
    ],
    roleInTranslation:
      'Nearly every modern English Old Testament (ESV, BSB, NIV, NRSV, NASB) uses the Leningrad Codex via Biblia Hebraica Stuttgartensia as its primary base text, departing only when older Dead Sea Scrolls or the Septuagint prove a scribal slip.',
    archiveUrl: 'https://archive.org/details/Leningrad_Codex',
    sampleImagePath: '/images/manuscripts/leningrad-codex.jpg',
  },
  {
    id: 'aleppo-codex',
    shortTitle: 'Aleppo Codex',
    spineLabel: 'A · ALEPPO CROWN',
    title: 'Aleppo Codex (Keter Aram Tzova)',
    subtitle: 'Tiberian Masoretic Crown Vocalized by Ben Asher',
    category: 'codex',
    dateDisplay: 'c. 930 CE',
    language: 'Biblical Hebrew & Aramaic (Tiberian Masoretic)',
    location: 'Shrine of the Book, Israel Museum, Jerusalem',
    spineColor: '#7b5424',
    coverColor: '#5a3c17',
    accentColor: '#f6c85f',
    bookWidth: 0.54,
    bookHeight: 0.78,
    bookDepth: 0.22,
    summary:
      'Known in Hebrew as Ha-Keter (“The Crown”), this c. 930 CE manuscript was personally proofread and vocalized by Aaron ben Asher—the towering master of the Tiberian Masoretes—and hailed by Maimonides as the supreme standard of Hebrew Scripture.',
    history:
      'Copied in Tiberias by Shlomo ben Buya‘a and meticulously pointed by Aaron ben Asher, the codex was ransomed from Crusaders in Jerusalem in 1099, studied by Maimonides in Cairo, and guarded for nearly 600 years inside a locked iron chest in the Central Synagogue of Aleppo, Syria. During riots in December 1947, the synagogue was burned and roughly a third of the manuscript—mostly the Torah (up to Deut 28:17) and the end of the Writings—was lost or hidden before 294 surviving leaves were smuggled to Jerusalem in 1958.',
    uniqueInsights: [
      'Represents the purest surviving exemplar of Aaron ben Asher’s Tiberian vowel and accent system, against which even the Leningrad Codex is checked.',
      'Its surviving section (Deuteronomy 28:17 through Song of Songs 3:11) settles subtle debates over open/closed paragraph breaks and poetic line layouts in Psalms and Job.',
      'Maimonides relied directly on this codex in his Mishneh Torah to standardize the exact layout of Moses’s Song (Deut 32) and Torah scroll spacing.',
      'Even after 1947, scholars reconstructed many lost readings from 19th-century rabbinic notes written in the margins of printed Bibles checked against the Crown.',
    ],
    roleInTranslation:
      'Wherever Aleppo is extant (Deut 28:17–Song 3:11, minus scattered lost leaves), critical editions like the Hebrew University Bible and BHQ weigh its vowel pointing, paragraphing, and consonants alongside Leningrad.',
    archiveUrl: 'https://www.aleppocodex.org/',
    sampleImagePath: '/images/manuscripts/aleppo-codex.jpg',
  },
  {
    id: 'dead-sea-scrolls',
    shortTitle: 'Dead Sea Scrolls',
    spineLabel: 'DSS · QUMRAN',
    title: 'Dead Sea Scrolls (Qumran Corpus)',
    subtitle: 'Second Temple Hebrew, Aramaic & Greek Scrolls',
    category: 'corpus',
    dateDisplay: '250 BCE – 68 CE',
    language: 'Hebrew · Aramaic · Early Greek',
    location: 'Shrine of the Book & Rockefeller Museum, Jerusalem',
    spineColor: '#8b5a2b',
    coverColor: '#653f1c',
    accentColor: '#ec944a',
    bookWidth: 0.52,
    bookHeight: 0.74,
    bookDepth: 0.20,
    summary:
      'Over 225 biblical manuscripts among some 950 scrolls hidden in 11 Judean desert caves near Qumran, pushing our surviving Hebrew Scripture witnesses back more than 1,000 years earlier than the medieval Masoretic codices.',
    history:
      'In late 1946 or early 1947, Bedouin shepherds searching for a stray goat in the limestone cliffs above the Dead Sea tossed a stone into Cave 1 and heard clay jars shatter—uncovering the Great Isaiah Scroll (1QIsaᵃ) and six other leather scrolls. Over the next decade, excavations across Caves 1–11 yielded tens of thousands of fragments preserving portions of every Old Testament book except Esther (and Nehemiah).',
    uniqueInsights: [
      'The Great Isaiah Scroll (1QIsaᵃ, c. 125 BCE) preserves all 66 chapters of Isaiah on 17 sewn leather sheets—demonstrating astonishing textual stability across a millennium.',
      'Reveals that 1st-century Judaism still had multiple living Hebrew text-types side by side: proto-Masoretic, proto-Samaritan, and Hebrew ancestors of the Septuagint.',
      '4QSamᵃ and 11QPsᵃ preserve longer passages and lost lines (such as Nahash’s threat in 1 Samuel 11 and the missing nun-verse in Psalm 145:13) that were later dropped by medieval copyists.',
      'Written before Masoretic vowel points existed, showing how ancient scribes used extra vowel letters (matres lectionis) and Paleo-Hebrew script for God’s name (יהוה).',
    ],
    roleInTranslation:
      'Translators consult Qumran readings whenever the Masoretic text is obscure or missing a line—yielding major modern footnotes and restorations in 1 Samuel, Psalms, Isaiah, and Deuteronomy 32:8.',
    archiveUrl: 'https://www.deadseascrolls.org.il/',
    sampleImagePath: '/images/manuscripts/1qisa-a.jpg',
  },
  {
    id: 'septuagint-lxx',
    shortTitle: 'The Septuagint',
    spineLabel: 'LXX · SEPTUAGINT',
    title: 'The Septuagint (LXX)',
    subtitle: 'Pre-Christian Greek Translation of the Hebrew Bible',
    category: 'corpus',
    dateDisplay: '3rd–1st c. BCE',
    language: 'Koine Greek',
    location: 'Alexandria (Egypt) · Surviving Papyri & Uncials',
    spineColor: '#1e565c',
    coverColor: '#143d42',
    accentColor: '#7ee8fa',
    bookWidth: 0.52,
    bookHeight: 0.75,
    bookDepth: 0.21,
    summary:
      'The landmark Greek translation of the Hebrew Scriptures begun in Alexandria in the 3rd century BCE—the Old Testament Bible read by Greek-speaking Jews, Philo, Josephus, and the New Testament apostles.',
    history:
      'According to the ancient Letter of Aristeas, Ptolemy II Philadelphus commissioned seventy-two Jewish scholars in Alexandria around 280 BCE to translate the Torah into Greek for the Great Library. Over the next two centuries, the Prophets and Writings followed—giving the world both the vocabulary of Greek theology (logos, christos, ekklesia) and a priceless window into Hebrew manuscripts older than the Masoretic standardization.',
    uniqueInsights: [
      'Often translated from Hebrew scrolls that differed from the later Masoretic Text—most famously in Jeremiah (about 1/8 shorter in LXX), Proverbs, and 1–2 Samuel.',
      'Accounts for the majority of Old Testament quotations in the New Testament, explaining why Jesus and Paul’s citations sometimes read slightly differently from our Hebrew-based OT.',
      'Earliest fragments like P.Fouad 266 (1st c. BCE) preserve the Hebrew tetragrammaton (יהוה) written in square Aramaic letters right inside Greek sentences.',
      'Gives English Bibles familiar book titles and divisions like Genesis (“Origins”), Exodus (“Departure”), Deuteronomy (“Second Law”), and Psalms.',
    ],
    roleInTranslation:
      'When the Hebrew of the Leningrad Codex is corrupt or ambiguous, translators retrovert the Septuagint back into Hebrew to recover older readings—especially when corroborated by the Dead Sea Scrolls.',
    archiveUrl: 'https://www.academic-bible.com/en/online-bibles/septuagint-lxx/',
    sampleImagePath: '/images/manuscripts/p-fouad-266.jpg',
  },
  {
    id: 'syriac-peshitta',
    shortTitle: 'Syriac Peshitta',
    spineLabel: 'SYR · PESHITTA',
    title: 'The Syriac Peshitta (MS 5b1 & Ambrosianus)',
    subtitle: 'Eastern Christian Aramaic Bible & Oldest Dated Biblical Codex',
    category: 'codex',
    dateDisplay: '464 CE – 7th c. CE',
    language: 'Classical Syriac (Estrangelo Script)',
    location: 'London (BL Add. 14,425) · Milan (Ambrosiana)',
    spineColor: '#6f3b56',
    coverColor: '#4e273c',
    accentColor: '#9A5A7B',
    bookWidth: 0.54,
    bookHeight: 0.78,
    bookDepth: 0.22,
    summary:
      'Known as the Peshitta (“Simple” or “Clear” version), this authoritative Syriac Bible of Eastern Christianity includes MS 5b1 (464 CE)—the oldest explicitly dated biblical manuscript in any language—and the complete Codex Ambrosianus.',
    history:
      'Translated directly from early Hebrew scrolls in the 2nd–3rd centuries CE (and later aligned in the NT across a 22-book Syriac canon), sturdy parchment Peshitta codices survived in desert monasteries such as Dayr al-Suryan in Egypt. British Library Add MS 14,425 (MS 5b1) bears a scribe’s dated colophon from 463/464 CE in Amid, while the 6th–7th century Codex Ambrosianus preserves the entire Old Testament.',
    uniqueInsights: [
      'MS 5b1 (BL Add. 14,425) ends with an explicit Seleucid-era colophon pinpointing its completion to 463/464 CE.',
      'Because Classical Syriac is a sister Semitic language to Biblical Hebrew, Peshitta translators often preserved authentic early Semitic idioms lost in Greek.',
      'Codex Ambrosianus (7a1) serves as the diplomatic base for the modern Leiden critical edition of the Syriac Old Testament.',
      'Regularly corroborates Dead Sea Scroll and Septuagint readings in Samuel, Kings, Chronicles, and the Prophets.',
    ],
    roleInTranslation:
      'Translators and critical editions (BHS/BHQ) consult the Peshitta whenever the Masoretic Hebrew is obscure or damaged—providing independent 2nd–5th century Semitic attestation.',
    archiveUrl: 'https://www.bl.uk/manuscripts/FullDisplay.aspx?ref=Add_MS_14425',
    sampleImagePath: '/images/manuscripts/peshitta-5b1.jpg',
  },
  {
    id: 'latin-vulgate',
    shortTitle: 'Latin Vulgate',
    spineLabel: 'VG · VULGATE',
    title: 'The Latin Vulgate (Codex Amiatinus)',
    subtitle: 'Jerome’s Bethlehem Translation from Hebrew & Greek',
    category: 'codex',
    dateDisplay: 'c. 382 – 716 CE',
    language: 'Late Classical / Ecclesiastical Latin',
    location: 'Bethlehem · Wearmouth–Jarrow · Florence (Laurentian)',
    spineColor: '#3f4970',
    coverColor: '#2b3350',
    accentColor: '#5A6594',
    bookWidth: 0.58,
    bookHeight: 0.84,
    bookDepth: 0.27,
    summary:
      'Commissioned by Pope Damasus I in 382 CE, Jerome’s Latin Vulgate broke convention by translating the Old Testament straight from Hebrew manuscripts (Hebraica veritas)—anchored by the monumental 75-pound Codex Amiatinus (c. 700–716 CE).',
    history:
      'After revising the Old Latin Gospels against early Greek codices, Jerome moved to Bethlehem and studied Hebrew with local Jewish teachers so he could translate the Old Testament directly from 4th-century Hebrew scrolls. Copied in Northumbria, England around 700–716 CE as a gift for Rome, Codex Amiatinus spans 1,030 vellum leaves and stands as the oldest complete Latin Vulgate Bible.',
    uniqueInsights: [
      'Preserves a direct 4th-century witness to pre-Masoretic Hebrew texts, famously corroborating 1 Samuel 14:41 alongside the Septuagint.',
      'Early Vulgate manuscripts like Codex Amiatinus and Codex Fuldensis lack later medieval glosses such as the Comma Johanneum (1 John 5:7–8).',
      'Shaped Western theology, liturgy, and biblical vocabulary (grace, justification, sacrament, testament) for over a thousand years.',
      'Provides critical Old Testament and New Testament apparatus cross-checks in both BHS and Nestle-Aland NA28.',
    ],
    roleInTranslation:
      'Scholars weigh the Vulgate as a primary early witness to 4th-century Hebrew and Greek exemplars—especially where Jerome independently confirms Qumran or Septuagint readings.',
    archiveUrl: 'https://en.wikipedia.org/wiki/Codex_Amiatinus',
    sampleImagePath: '/images/manuscripts/codex-amiatinus.jpg',
  },
  {
    id: 'bhs',
    shortTitle: 'BHS Critical OT',
    spineLabel: 'BHS · HEBREW OT',
    title: 'Biblia Hebraica Stuttgartensia (BHS)',
    subtitle: 'Standard Scholarly Critical Edition of the Hebrew Bible',
    category: 'critical_edition',
    dateDisplay: '1967 / 1977 (5th corr. 1997)',
    language: 'Biblical Hebrew · Aramaic · Latin Apparatus',
    location: 'German Bible Society (Stuttgart)',
    spineColor: '#2d4a3e',
    coverColor: '#1e342b',
    accentColor: '#d8c593',
    bookWidth: 0.50,
    bookHeight: 0.72,
    bookDepth: 0.20,
    summary:
      'The standard scholarly edition of the Hebrew and Aramaic Old Testament used worldwide by Bible translators, combining a faithful diplomatic printing of the 1008 CE Leningrad Codex with a bottom-of-page critical apparatus.',
    history:
      'Successor to Rudolf Kittel’s Biblia Hebraica (which switched from printed rabbinic Bibles to the Leningrad Codex in its 3rd edition, 1937), BHS was newly edited under Karl Elliger and Wilhelm Rudolph between 1967 and 1977. It was the first complete critical edition to integrate early findings from the Dead Sea Scrolls alongside the Samaritan Pentateuch, Septuagint, Syriac Peshitta, Targums, and Latin Vulgate.',
    uniqueInsights: [
      'Prints the Leningrad Codex faithfully without silently altering its consonants—even keeping ancient scribal anomalies—and places variant evidence strictly in the footnotes.',
      'Includes the condensed Masorah Parva in the side margin, alerting readers to every hapax legomenon (word occurring only once in the Bible) and unusual spelling.',
      'Cross-references Dead Sea Scrolls, Septuagint, Vulgate, and Peshitta variants in compact Latin shorthand at the bottom of every page.',
      'Now being succeeded book-by-book by Biblia Hebraica Quinta (BHQ), which incorporates the full cave 4 Qumran library published in the 1990s–2000s.',
    ],
    roleInTranslation:
      'Every Old Testament translation committee starts with BHS open on the table: the main Hebrew column provides the base text, while the critical apparatus drives every “Some Hebrew manuscripts / Dead Sea Scrolls / Septuagint” footnote.',
    archiveUrl: 'https://www.academic-bible.com/en/online-bibles/biblia-hebraica-stuttgartensia-bhs/',
    sampleImagePath: null,
  },
  {
    id: 'na28',
    shortTitle: 'Nestle-Aland 28',
    spineLabel: 'NA28 · GREEK NT',
    title: 'Nestle-Aland 28th Ed. (NA28 / UBS5)',
    subtitle: 'Eclectic Critical Edition of the Greek New Testament',
    category: 'critical_edition',
    dateDisplay: '2012 (Lineage from 1898)',
    language: 'Koine Greek · Critical Apparatus',
    location: 'INTF Münster · German Bible Society',
    spineColor: '#1d3866',
    coverColor: '#142749',
    accentColor: '#e7c678',
    bookWidth: 0.48,
    bookHeight: 0.70,
    bookDepth: 0.18,
    summary:
      'The universally recognized scholarly standard for the Greek New Testament, synthesizing over 5,800 Greek manuscripts—from 2nd-century Egyptian papyri to great 4th-century uncials—into a single critically evaluated text.',
    history:
      'Begun in 1898 by Eberhard Nestle comparing three 19th-century editions and expanded by Kurt and Barbara Aland at the Institute for New Testament Textual Research (INTF) in Münster, the Nestle-Aland edition shares its exact Greek wording with the United Bible Societies’ UBS5 edition. In 2012, the 28th edition introduced the Coherence-Based Genealogical Method (CBGM) in the Catholic Epistles, mapping manuscript ancestry with computer-assisted precision.',
    uniqueInsights: [
      'Unlike BHS (which prints one manuscript), NA28 is “eclectic”: every single word is weighed across papyri (𝔓), uncials (א, B, A, C, D), minuscules, and early versions.',
      'Tracks over 120+ Egyptian papyri (such as 𝔓45, 𝔓46, 𝔓52, 𝔓66, 𝔓75), many discovered more than a century after the King James Version was translated.',
      'Marks disputed passages like Mark 16:9–20 and John 7:53–8:11 in [[double brackets]] to show they are absent from the earliest and best Greek witnesses.',
      'Margin cross-references trace thousands of Old Testament echoes, helping translators spot when an apostle quotes the Septuagint or adapts a Hebrew idiom.',
    ],
    roleInTranslation:
      'Modern translations (ESV, BSB, NIV, CSB, NASB, NLT) translate directly from NA28/UBS5 rather than the late medieval Textus Receptus—explaining why modern Bibles include bracketed footnotes on verses added by later scribes.',
    archiveUrl: 'https://www.academic-bible.com/en/online-bibles/novum-testamentum-graece-na-28/',
    sampleImagePath: null,
  },
  {
    id: 'hebrew-lexicon',
    shortTitle: 'Hebrew Lexicon',
    spineLabel: 'BDB · HEBREW LEXICON',
    title: 'Hebrew & Aramaic Lexicon',
    subtitle: 'BDB · HALOT · Strong’s · STEPBible TBESH',
    category: 'lexicon',
    dateDisplay: '1906 – Present',
    language: 'Biblical Hebrew · Biblical Aramaic → English',
    location: 'Oxford · Leiden · Cambridge (Tyndale House)',
    spineColor: '#5c3329',
    coverColor: '#42231c',
    accentColor: '#ec944a',
    bookWidth: 0.52,
    bookHeight: 0.74,
    bookDepth: 0.23,
    summary:
      'The lexical bridge mapping every Biblical Hebrew and Aramaic three-letter root, verb stem (binyan), and poetic nuance into precise English senses—combining classical Brown-Driver-Briggs (BDB) scholarship with modern STEPBible TBESH data.',
    history:
      'Built on Wilhelm Gesenius’s 19th-century Semitic philology, Francis Brown, S. R. Driver, and Charles Briggs published the landmark BDB lexicon in 1906, while James Strong’s 1890 Exhaustive Concordance assigned numbered IDs (H1–H8674) that still power digital Bible study today. Modern projects like HALOT and Tyndale House’s open-licensed STEPBible TBESH refine these entries using Ugaritic, Akkadian, and Dead Sea Scrolls inscriptions unknown a century ago.',
    uniqueInsights: [
      'Hebrew builds families of related nouns and verbs around three-consonant roots (e.g., ק-ד-ש q-d-sh for holy/sanctuary/consecrate, or ח-ס-ד chesed for covenant faithfulness).',
      'Verb stems (Qal, Niphal, Piel, Hiphil) completely change meaning—turning “remember” into “make known,” or “walk” into “cause to walk / lead.”',
      'Cognate Semitic inscriptions from Ugarit and Assyria decoded dozens of rare Job and Psalms words whose meanings had been guessed for centuries.',
      'Aramaic chapters in Daniel (2:4b–7:28) and Ezra (4:8–6:18; 7:12–26) use distinct imperial Persian-era legal vocabulary tracked separately in the lexicon.',
    ],
    roleInTranslation:
      'Whenever you tap an English Old Testament word in this app, the Hebrew/Aramaic Lexicon supplies the Strong’s lemma, root derivation, grammatical parsing, and contextual semantic range behind the English rendering.',
    archiveUrl: 'https://www.stepbible.org/',
    sampleImagePath: null,
  },
  {
    id: 'greek-lexicon',
    shortTitle: 'Greek Lexicon',
    spineLabel: 'BDAG · GREEK LEXICON',
    title: 'Koine Greek Lexicon',
    subtitle: 'BDAG · Abbott-Smith · STEPBible TBESG',
    category: 'lexicon',
    dateDisplay: '1921 – Present',
    language: 'Koine Greek → English',
    location: 'Chicago · Edinburgh · Cambridge (Tyndale House)',
    spineColor: '#2e3561',
    coverColor: '#202647',
    accentColor: '#93a8d6',
    bookWidth: 0.52,
    bookHeight: 0.74,
    bookDepth: 0.23,
    summary:
      'The standard dictionary of New Testament and early Christian Koine Greek—synthesizing BDAG, Abbott-Smith, Thayer, and STEPBible TBESG—showing how everyday 1st-century Mediterranean Greek shaped apostolic vocabulary.',
    history:
      'Until around 1900, scholars wondered why New Testament Greek looked simpler than Plato’s classical Attic prose—some even called it a special “Holy Ghost language.” Then archaeologists unearthed thousands of everyday Greek papyrus letters, receipts, marriage contracts, and imperial decrees from Egypt’s sands (Oxyrhynchus), proving the New Testament was written in vibrant street-level Koine (“common”) Greek—revolutionizing lexicons from Walter Bauer’s Wörterbuch (BDAG) and G. Abbott-Smith (1921) to STEPBible TBESG.',
    uniqueInsights: [
      'Everyday Egyptian papyri revealed that words like ἀπέχω (“paid in full,” Matt 6:2) and ἀρραβών (“down payment / engagement deposit,” Eph 1:14) were real commercial terms.',
      'Distinguishes classical meanings from Septuagint-shaped Jewish Greek—for instance, how δόξα shifted from “opinion” to “radiant divine glory” (Hebrew kavod).',
      'Captures Greek verb aspect (aorist snapshot vs. continuous present vs. abiding perfect, like Jesus’s τετέλεσται “It stands finished” in John 19:30).',
      'Maps 5,600+ Greek lemmas (Strong’s G1–G5624) with cross-references to Septuagint usage and early Church Fathers.',
    ],
    roleInTranslation:
      'Powers word-by-word provenance in the New Testament, clarifying why one Greek word like λόγος (logos) or χάρις (charis) carries a rich cluster of meanings across Gospels and Epistles.',
    archiveUrl: 'https://www.stepbible.org/',
    sampleImagePath: null,
  },
  {
    id: 'english-lineage',
    shortTitle: 'English Lineage',
    spineLabel: '1526 → TODAY · ENGLISH',
    title: 'English Translation Lineage',
    subtitle: 'Tyndale 1526 · Geneva 1599 · KJV 1611 · ASV 1901 · ESV / BSB',
    category: 'translation',
    dateDisplay: '1526 CE – Present',
    language: 'Early Modern → Contemporary English',
    location: 'Worms · Geneva · London · Cambridge · Wheaton',
    spineColor: '#592e3a',
    coverColor: '#3f1f28',
    accentColor: '#f6c85f',
    bookWidth: 0.50,
    bookHeight: 0.73,
    bookDepth: 0.19,
    summary:
      'The five-century chain of English Bible translation—from William Tyndale’s smuggled 1526 New Testament through Geneva (1599), King James (1611), the American Standard Version (1901), and modern editions like ESV and BSB.',
    history:
      'Before 1526, English Bibles could only be hand-copied from the Latin Vulgate. Working from Erasmus’s newly printed Greek New Testament and Hebrew texts, William Tyndale coined foundational English phrases (“let there be light,” “my brother’s keeper,” “scapegoat,” “the powers that be”) before being martyred in 1536. Over 80% of his phrasing passed straight into the 1611 King James Version—which later committees revised in 1881–1901 (RV/ASV) and 1952–2020 (RSV/ESV/BSB) as older manuscripts like Sinaiticus, Vaticanus, and the Dead Sea Scrolls came to light.',
    uniqueInsights: [
      'Roughly 76–83% of the 1611 King James New Testament preserves William Tyndale’s exact cadence and vocabulary.',
      'The 1560/1599 Geneva Bible was the first English Bible with numbered verses and became the pocket Bible of Shakespeare and the Pilgrims.',
      'Comparing KJV (1611) against ASV (1901) and BSB/ESV exposes the exact impact of discovering 4th-century uncials (א, B) and the Dead Sea Scrolls.',
      'Modern translations balance “formal equivalence” (word-for-word structure, as in ASV/ESV) with readable contemporary English idioms (BSB/NIV).',
    ],
    roleInTranslation:
      'Lets readers trace how a single Hebrew or Greek phrase traveled through 500 years of English Bibles—showing what stayed timeless from Tyndale’s pen and what changed as ancient scrolls were rediscovered.',
    archiveUrl: 'https://www.bl.uk/collection-items/william-tyndales-new-testament',
    sampleImagePath: null,
  },
];

export const INTERMEDIARY_SOURCES_BY_ID: Record<string, IntermediarySourceBook> =
  Object.fromEntries(INTERMEDIARY_SOURCES.map((book) => [book.id, book]));

export function getIntermediarySourceById(
  id: string | null | undefined
): IntermediarySourceBook | null {
  if (!id) return null;
  return INTERMEDIARY_SOURCES_BY_ID[id] ?? null;
}

const NT_BOOK_IDS = new Set([
  'matthew',
  'mark',
  'luke',
  'john',
  'acts',
  'romans',
  '1-corinthians',
  '2-corinthians',
  'galatians',
  'ephesians',
  'philippians',
  'colossians',
  '1-thessalonians',
  '2-thessalonians',
  '1-timothy',
  '2-timothy',
  'titus',
  'philemon',
  'hebrews',
  'james',
  '1-peter',
  '2-peter',
  '1-john',
  '2-john',
  '3-john',
  'jude',
  'revelation',
]);

const ALEPPO_LOST_WHOLE_BOOKS = new Set([
  'genesis',
  'exodus',
  'leviticus',
  'numbers',
  'obadiah',
  'jonah',
  'ecclesiastes',
  'lamentations',
  'esther',
  'daniel',
  'ezra',
  'nehemiah',
]);

function isAleppoExtantForVerse(bookId: string, chapter: number, verse: number): boolean {
  if (ALEPPO_LOST_WHOLE_BOOKS.has(bookId)) return false;
  if (bookId === 'deuteronomy') {
    return chapter > 28 || (chapter === 28 && verse >= 17);
  }
  if (bookId === 'song-of-solomon') {
    return chapter < 3 || (chapter === 3 && verse <= 11);
  }
  if (bookId === '2-kings') {
    // Missing leaves: 2 Kings 14:21–18:13
    const afterStart = chapter > 14 || (chapter === 14 && verse >= 21);
    const beforeEnd = chapter < 18 || (chapter === 18 && verse <= 13);
    if (afterStart && beforeEnd) return false;
  }
  if (bookId === 'jeremiah') {
    // Missing leaves: Jer 29:9–31:33 and 32:2–32:12
    const inGap1 =
      (chapter > 29 || (chapter === 29 && verse >= 9)) &&
      (chapter < 31 || (chapter === 31 && verse <= 33));
    const inGap2 = chapter === 32 && verse >= 2 && verse <= 12;
    if (inGap1 || inGap2) return false;
  }
  if (bookId === 'amos') {
    if (chapter > 8 || (chapter === 8 && verse >= 13)) return false;
  }
  if (bookId === 'micah') {
    if (chapter < 5 || (chapter === 5 && verse === 1)) return false;
  }
  if (bookId === 'zephaniah') {
    if (chapter === 3 && verse >= 20) return false;
  }
  if (bookId === 'zechariah') {
    if (chapter < 9 || (chapter === 9 && verse <= 16)) return false;
  }
  if (bookId === 'psalms') {
    // Missing leaves: Ps 15:1–25:1
    if (chapter >= 15 && (chapter < 25 || (chapter === 25 && verse <= 1))) return false;
  }
  return true;
}

const VATICANUS_MISSING_NT_BOOKS = new Set([
  '1-timothy',
  '2-timothy',
  'titus',
  'philemon',
  'revelation',
]);

function isVaticanusExtantForVerse(bookId: string, chapter: number, verse: number): boolean {
  if (VATICANUS_MISSING_NT_BOOKS.has(bookId)) return false;
  if (bookId === 'hebrews') {
    return chapter < 9 || (chapter === 9 && verse <= 14);
  }
  if (bookId === 'mark' && chapter === 16 && verse >= 9) return false;
  if (bookId === 'john') {
    if ((chapter === 7 && verse >= 53) || (chapter === 8 && verse <= 11)) return false;
  }
  return true;
}

function isSinaiticusExtantForVerse(bookId: string, chapter: number, verse: number): boolean {
  if (bookId === 'mark' && chapter === 16 && verse >= 9) return false;
  if (bookId === 'john') {
    if ((chapter === 7 && verse >= 53) || (chapter === 8 && verse <= 11)) return false;
  }
  return true;
}

function isAlexandrinusExtantForVerse(bookId: string, chapter: number, verse: number): boolean {
  if (bookId === 'matthew') {
    return chapter > 25 || (chapter === 25 && verse >= 6);
  }
  if (bookId === 'john') {
    const inLacuna =
      (chapter === 6 && verse >= 51) ||
      chapter === 7 ||
      (chapter === 8 && verse <= 51);
    if (inLacuna) return false;
  }
  if (bookId === '2-corinthians') {
    const inLacuna =
      (chapter === 4 && verse >= 14) ||
      (chapter >= 5 && chapter <= 11) ||
      (chapter === 12 && verse <= 5);
    if (inLacuna) return false;
  }
  return true;
}

function mapExactWitnessToIntermediaryId(witnessId: string): string | null {
  const id = witnessId.toLowerCase();
  if (id === 'codex-vaticanus' || id === 'codex-sinaiticus' || id === 'codex-alexandrinus') {
    return id;
  }
  if (id === 'leningrad-codex' || id === 'aleppo-codex') {
    return id;
  }
  if (
    id.startsWith('1q') ||
    id.startsWith('4q') && !id.startsWith('4qlxx') ||
    id.startsWith('6q') ||
    id.startsWith('11q') ||
    id.startsWith('mur-')
  ) {
    return 'dead-sea-scrolls';
  }
  if (
    id === '4qlxxlev-b' ||
    id === 'p-rylands-458' ||
    id === 'p-fouad-266' ||
    id.startsWith('chester-beatty-')
  ) {
    return 'septuagint-lxx';
  }
  if (id === 'peshitta-5b1' || id === 'codex-ambrosianus-syriac' || id === 'syriac-peshitta') {
    return 'syriac-peshitta';
  }
  if (id === 'codex-amiatinus' || id === 'latin-vulgate') {
    return 'latin-vulgate';
  }
  return null;
}

export function getContributingBookshelfForVerse(
  book: string | { id: string; testament?: 'OT' | 'NT' },
  chapter = 1,
  verse = 1,
  exactWitnessIds?: readonly string[] | ReadonlySet<string>
): IntermediarySourceBook[] {
  const bookId = (typeof book === 'string' ? book : book.id).toLowerCase();
  const isNT =
    typeof book === 'object' && book.testament
      ? book.testament === 'NT'
      : NT_BOOK_IDS.has(bookId);

  const exactIntermediaryIds = new Set<string>();
  if (exactWitnessIds) {
    for (const rawId of exactWitnessIds) {
      const mapped = mapExactWitnessToIntermediaryId(rawId);
      if (mapped) exactIntermediaryIds.add(mapped);
    }
  }

  const orderedIds: string[] = [];
  const push = (id: string) => {
    if (!orderedIds.includes(id) && INTERMEDIARY_SOURCES_BY_ID[id]) {
      orderedIds.push(id);
    }
  };

  if (!isNT) {
    // Old Testament contributing shelf
    push('leningrad-codex');
    if (isAleppoExtantForVerse(bookId, chapter, verse) || exactIntermediaryIds.has('aleppo-codex')) {
      push('aleppo-codex');
    }
    if (
      (bookId !== 'esther' && bookId !== 'nehemiah') ||
      exactIntermediaryIds.has('dead-sea-scrolls')
    ) {
      push('dead-sea-scrolls');
    }
    push('septuagint-lxx');
    if (exactIntermediaryIds.has('syriac-peshitta')) {
      push('syriac-peshitta');
    }
    if (exactIntermediaryIds.has('latin-vulgate')) {
      push('latin-vulgate');
    }
    push('bhs');
    push('hebrew-lexicon');
    push('english-lineage');
  } else {
    // New Testament contributing shelf
    if (
      isVaticanusExtantForVerse(bookId, chapter, verse) ||
      exactIntermediaryIds.has('codex-vaticanus')
    ) {
      push('codex-vaticanus');
    }
    if (
      isSinaiticusExtantForVerse(bookId, chapter, verse) ||
      exactIntermediaryIds.has('codex-sinaiticus')
    ) {
      push('codex-sinaiticus');
    }
    if (
      isAlexandrinusExtantForVerse(bookId, chapter, verse) ||
      exactIntermediaryIds.has('codex-alexandrinus')
    ) {
      push('codex-alexandrinus');
    }
    if (exactIntermediaryIds.has('syriac-peshitta')) {
      push('syriac-peshitta');
    }
    if (exactIntermediaryIds.has('latin-vulgate')) {
      push('latin-vulgate');
    }
    push('na28');
    push('greek-lexicon');
    push('english-lineage');
  }

  return orderedIds.map((id) => INTERMEDIARY_SOURCES_BY_ID[id]);
}

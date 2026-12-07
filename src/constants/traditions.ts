import type { BookCategory, ManuscriptTradition } from '../types/bible';

export interface TraditionDisplayMeta {
  id: ManuscriptTradition | 'editorial_assumption' | 'translation';
  label: string;
  shortLabel: string;
  color: string;
  tint: string;
  description: string;
}

export const TRADITION_META: Record<
  ManuscriptTradition | 'editorial_assumption' | 'translation',
  TraditionDisplayMeta
> = {
  pre_dss_hebrew: {
    id: 'pre_dss_hebrew',
    label: 'Pre-Qumran Hebrew',
    shortLabel: 'Pre-DSS',
    color: '#8B4A2B',
    tint: 'rgba(139, 74, 43, 0.12)',
    description: 'Iron Age silver amulets and pre-Common Era Hebrew inscriptions and papyri.',
  },
  dead_sea_scrolls: {
    id: 'dead_sea_scrolls',
    label: 'Dead Sea Scrolls',
    shortLabel: 'DSS',
    color: '#A85A32',
    tint: 'rgba(168, 90, 50, 0.12)',
    description: 'Judean Desert scrolls (3rd c. BCE – 1st c. CE) predating the Masoretic Text by a millennium.',
  },
  masoretic: {
    id: 'masoretic',
    label: 'Masoretic Text',
    shortLabel: 'MT',
    color: '#2F4F6F',
    tint: 'rgba(47, 79, 111, 0.12)',
    description: 'Consonantal and vocalized Hebrew codices preserved by the Masoretes (9th–11th c. CE).',
  },
  septuagint: {
    id: 'septuagint',
    label: 'Septuagint (LXX)',
    shortLabel: 'LXX',
    color: '#4D6B53',
    tint: 'rgba(77, 107, 83, 0.12)',
    description: 'Early Jewish Greek translations reflecting pre-Masoretic Hebrew Vorlagen.',
  },
  samaritan_pentateuch: {
    id: 'samaritan_pentateuch',
    label: 'Samaritan Pentateuch',
    shortLabel: 'SP',
    color: '#7A6A43',
    tint: 'rgba(122, 106, 67, 0.12)',
    description: 'Paleo-Hebrew Torah tradition preserved by the Samaritan community.',
  },
  syriac_peshitta: {
    id: 'syriac_peshitta',
    label: 'Syriac Peshitta',
    shortLabel: 'Syriac',
    color: '#9A5A7B',
    tint: 'rgba(154, 90, 123, 0.12)',
    description:
      'Eastern Christian Aramaic / Syriac translation (Peshitta), anchored by dated codex MS 5b1 (464 CE) and Codex Ambrosianus.',
  },
  latin_vulgate: {
    id: 'latin_vulgate',
    label: 'Latin Vulgate',
    shortLabel: 'Vulgate',
    color: '#5A6594',
    tint: 'rgba(90, 101, 148, 0.12)',
    description:
      'Jerome’s late 4th-century Latin translation directly from Hebrew and Greek, anchored by Codex Amiatinus (c. 700–716 CE).',
  },
  ancient_versions: {
    id: 'ancient_versions',
    label: 'Ancient Versions',
    shortLabel: 'Versions',
    color: '#6E655D',
    tint: 'rgba(110, 101, 93, 0.12)',
    description: 'Legacy combined grouping for Syriac Peshitta, Latin Vulgate, and Aramaic Targums.',
  },
  nt_papyri: {
    id: 'nt_papyri',
    label: 'Early NT Papyri',
    shortLabel: 'Papyri',
    color: '#9C7327',
    tint: 'rgba(156, 115, 39, 0.13)',
    description:
      '2nd–4th century Egyptian papyrus witnesses spanning landmark codex collections (Chester Beatty, Bodmer) and early Oxyrhynchus & Rylands fragments.',
  },
  alexandrian_uncials: {
    id: 'alexandrian_uncials',
    label: 'Great Uncials / Alexandrian',
    shortLabel: 'Uncials',
    color: '#6E3B4B',
    tint: 'rgba(110, 59, 75, 0.12)',
    description: '4th–5th century parchment codices (Sinaiticus, Vaticanus, Alexandrinus) anchoring NA28.',
  },
  byzantine_western: {
    id: 'byzantine_western',
    label: 'Byzantine & Western',
    shortLabel: 'Byz/West',
    color: '#5B6470',
    tint: 'rgba(91, 100, 112, 0.12)',
    description: 'Western bilingual codices (Bezae) and the Byzantine/Majority Greek tradition.',
  },
  editorial_assumption: {
    id: 'editorial_assumption',
    label: 'Textual Assumptions & Conjectures',
    shortLabel: 'Assumptions',
    color: '#B34B3A',
    tint: 'rgba(179, 75, 58, 0.12)',
    description: 'Where lacunae, scribal slips, or competing variants require editorial reconstruction.',
  },
  translation: {
    id: 'translation',
    label: 'English Translation Lineage',
    shortLabel: 'Lineage',
    color: '#3B4248',
    tint: 'rgba(59, 66, 72, 0.1)',
    description: 'Historical English translation chain from Tyndale and KJV through RSV to ESV.',
  },
};

export const CATEGORY_ORDER: BookCategory[] = [
  'Pentateuch',
  'Historical',
  'Wisdom & Poetry',
  'Major Prophets',
  'Minor Prophets',
  'Gospels',
  'Acts',
  'Pauline Epistles',
  'General Epistles',
  'Apocalyptic',
];

export function getTraditionColor(
  tradition?: ManuscriptTradition | 'editorial_assumption' | 'translation'
): string {
  if (!tradition) return '#6B6054';
  return TRADITION_META[tradition]?.color ?? '#6B6054';
}

export function getTraditionLabel(
  tradition?: ManuscriptTradition | 'editorial_assumption' | 'translation'
): string {
  if (!tradition) return 'Unknown Tradition';
  return TRADITION_META[tradition]?.label ?? tradition;
}

export function formatAgeYears(years: number): string {
  return `~${Math.round(years).toLocaleString()} yrs`;
}

export interface TraditionGuide {
  id: ManuscriptTradition;
  plainTitle: string;
  subtitle: string;
  dateSpan: string;
  typicalMedium: string;
  languageSummary: string;
  whatItIs: string;
  howPreserved: string;
  whyItMatters: string;
  funFact: string;
}

export const TRADITION_GUIDES: Record<ManuscriptTradition, TraditionGuide> = {
  pre_dss_hebrew: {
    id: 'pre_dss_hebrew',
    plainTitle: 'Ancient Silver Scrolls & Pre-Qumran Hebrew',
    subtitle: 'Tiny protective amulets and early prayer sheets from before the Dead Sea Scrolls',
    dateSpan: 'c. 600 – 150 BCE',
    typicalMedium: 'Hammered silver foil & early Egyptian papyrus',
    languageSummary: 'Ancient Hebrew (written in early Paleo-Hebrew & square script)',
    whatItIs:
      'These are the very oldest surviving physical fragments of Bible verses ever unearthed—predating even the Dead Sea Scrolls. The prize discovery is a pair of fingernail-sized silver scrolls from Jerusalem (Ketef Hinnom) engraved with the Priestly Blessing from Numbers 6:24–26, alongside the Nash Papyrus, a single leaf from Egypt containing the Ten Commandments and the Shema.',
    howPreserved:
      'The silver scrolls were rolled up like tiny charms and placed inside a family burial cave just outside Jerusalem’s walls around 600 BCE—shortly before Babylon destroyed the city. Unrolled painstakingly in a laboratory in 1979, the soft silver kept the microscopic scratches legible for 2,600 years. The Nash Papyrus survived in Egypt’s bone-dry desert air until an antiquities dealer found it in 1898.',
    whyItMatters:
      'For a lay reader, these tiny artifacts prove that iconic passages like “The Lord bless you and keep you” were already cherished, copied, and word-for-word recognizable centuries before Jesus was born—and even before the Babylonian exile.',
    funFact:
      'Each Ketef Hinnom silver scroll is barely an inch tall—smaller than a paperclip when rolled—and required special hospital-grade imaging and microscopes just to unroll without crumbling.',
  },
  dead_sea_scrolls: {
    id: 'dead_sea_scrolls',
    plainTitle: 'The Dead Sea Scrolls (Qumran Caves)',
    subtitle: 'Leather and papyrus scrolls hidden in desert clay jars two thousand years ago',
    dateSpan: 'c. 250 BCE – 68 CE',
    typicalMedium: 'Animal-skin parchment scrolls (plus some papyrus)',
    languageSummary: 'Hebrew, Aramaic, and a few Greek fragments',
    whatItIs:
      'A library of roughly 900 ancient manuscripts—including over 200 biblical scrolls—copied by Jewish scribes in the centuries just before and during the time of Jesus. Every Old Testament book except Esther appears among the surviving pieces, highlighted by the nearly intact 24-foot Great Isaiah Scroll.',
    howPreserved:
      'Before Roman armies swept through Judea in 68 CE, scribes tucked their precious leather scrolls inside sealed terracotta jars and hid them in dark, arid limestone caves overlooking the Dead Sea. The desert climate acted like a natural vault until 1947, when young Bedouin shepherds tossing rocks into a cave heard pottery shatter.',
    whyItMatters:
      'Before 1947, our oldest complete Hebrew Old Testament manuscripts were from around 1000 CE. The Dead Sea Scrolls jumped our evidence backward by a full thousand years—and showed that the Hebrew Bible had been copied with remarkable care, while also helping ESV translators clarify a handful of tricky verses in Samuel, Psalms, and Isaiah.',
    funFact:
      'When the Great Isaiah Scroll (copied around 125 BCE) is compared word for word with copies made 1,100 years later, Isaiah 53 agrees across more than 95% of its letters—most differences being tiny spelling updates.',
  },
  masoretic: {
    id: 'masoretic',
    plainTitle: 'The Masoretic Text (Medieval Jewish Codices)',
    subtitle: 'Master-copied Hebrew Bible books with vowel marks and built-in error checks',
    dateSpan: 'c. 895 – 1008 CE',
    typicalMedium: 'Large bound parchment books (codices)',
    languageSummary: 'Biblical Hebrew & Aramaic (with Tiberian vowel & accent marks)',
    whatItIs:
      'This is the standard, authoritative Hebrew text that forms the primary foundation of almost every English Old Testament, including the ESV. Produced by families of dedicated Jewish scholars called Masoretes (meaning “guardians of tradition”), these master volumes unified centuries of careful copying into handsome bound books.',
    howPreserved:
      'Early Hebrew was written with consonants only—readers knew the vowels from memory. To make sure no pronunciation or meaning was ever lost, the Masoretes invented tiny dot-and-dash vowel signs around the letters and filled the page margins with counting notes: tracking every word, rare spelling, and even the middle letter of each book. The 1008 CE Leningrad Codex survived intact in Egypt and later St. Petersburg.',
    whyItMatters:
      'Whenever you read Genesis, Psalms, or Proverbs in the ESV, roughly 90% or more of what you are reading comes directly from this painstakingly checked Hebrew tradition—making the Masoretic Text the backbone of the Old Testament.',
    funFact:
      'Masoretic scribes were so meticulous that if a copyist made a single mistake while transcribing a page’s word counts, they flagged it in the margin rather than silently guessing, leaving us an audit trail a thousand years later.',
  },
  septuagint: {
    id: 'septuagint',
    plainTitle: 'The Septuagint (Early Greek Old Testament)',
    subtitle: 'The ancient Greek translation read across the Mediterranean—and quoted in the New Testament',
    dateSpan: 'c. 250 BCE – 4th c. CE',
    typicalMedium: 'Papyrus rolls and later parchment codices',
    languageSummary: 'Koine (everyday) Greek translated from early Hebrew scrolls',
    whatItIs:
      'Begun in Alexandria, Egypt around the 3rd century BCE, the Septuagint (often abbreviated LXX, Roman numerals for “70”) was the first translation of the Hebrew Scriptures into Greek—the common international language of the ancient world after Alexander the Great.',
    howPreserved:
      'Early Jewish communities copied it on Egyptian papyrus (like Papyrus Rylands 458 and Fouad 266), while later Christian communities preserved full Greek Old Testaments inside monumental 4th-century parchment books such as Codex Vaticanus and Codex Sinaiticus in libraries and monasteries.',
    whyItMatters:
      'Because Greek was spoken everywhere in the 1st century, the Septuagint was the Bible quoted most often by Jesus’s earliest followers and the writers of the New Testament. It also preserves echoes of very old Hebrew manuscripts that occasionally clarify obscure phrases in our English Old Testament.',
    funFact:
      'Its name comes from a famous ancient legend that 70 (or 72) Jewish scholars brought to Alexandria independently translated the Torah into Greek in 72 days and produced identical versions.',
  },
  samaritan_pentateuch: {
    id: 'samaritan_pentateuch',
    plainTitle: 'The Samaritan Pentateuch',
    subtitle: 'The five books of Moses safeguarded independently for over two millennia',
    dateSpan: 'Origins c. 2nd c. BCE (surviving scrolls 11th–12th c. CE+)',
    typicalMedium: 'Large ceremonial parchment scrolls',
    languageSummary: 'Hebrew written in the older Paleo-Hebrew alphabet',
    whatItIs:
      'A distinct version of the Torah (Genesis through Deuteronomy—the only five books the Samaritan community regards as Scripture). After Jewish and Samaritan communities parted ways centuries before Christ, Samaritan scribes continued copying their own Hebrew Torah completely independently.',
    howPreserved:
      'Rather than adopting the newer square Hebrew letters used in Jerusalem, Samaritan scribes kept writing in an ancient angular script closely related to King David’s era. Treasured ceremonial scrolls like the Abisha Scroll were passed down from priest to priest and locked safely inside the synagogue at Nablus near Mount Gerizim.',
    whyItMatters:
      'Because this tradition branched off so early, it acts like a separate “witness” in court. When the Masoretic Text, the Dead Sea Scrolls, and the Samaritan Pentateuch agree, translators can be doubly confident; when they differ, translators check ESV footnotes to weigh the oldest wording.',
    funFact:
      'Even today, a small Samaritan community of fewer than a thousand people still lives near Mount Gerizim and reads these ancient Paleo-Hebrew Torah scrolls during worship.',
  },
  syriac_peshitta: {
    id: 'syriac_peshitta',
    plainTitle: 'The Syriac Peshitta (Eastern Christian Aramaic Bible)',
    subtitle: 'The standard Syriac Bible—preserving our oldest explicitly dated biblical manuscript',
    dateSpan: 'c. 2nd – 7th c. CE',
    typicalMedium: 'Bound Estrangelo parchment codices',
    languageSummary: 'Classical Syriac (an Eastern Christian dialect of Aramaic)',
    whatItIs:
      'Known as the Peshitta (“Simple” or “Clear” version, comparable to “Vulgate”), this is the authoritative Bible of Syriac-speaking churches across Syria, Mesopotamia, and the East. The Old Testament was translated directly from early Hebrew scrolls (with occasional awareness of the Septuagint), while the New Testament reflects early Greek witnesses across a 22-book Syriac canon.',
    howPreserved:
      'Syriac-speaking monks copied sturdy vellum volumes in Estrangelo script and preserved them in dry desert monasteries such as Dayr al-Suryan (Wadi al-Natrun, Egypt). Two crown jewels survive: MS 5b1 (BL Add. 14,425), whose scribe dated his colophon to 464 CE—making it the oldest explicitly dated biblical manuscript in any language—and the 6th–7th century Codex Ambrosianus (7a1), the diplomatic base of the modern Leiden Peshitta edition.',
    whyItMatters:
      'Because Syriac is a sister Semitic language closely related to Biblical Hebrew and Aramaic, Peshitta translators often recognized rare Hebrew idioms and historical details directly—helping ESV editors and textual critics verify tricky readings in Chronicles, Kings, and the Prophets.',
    funFact:
      'While most ancient manuscripts can only be dated within 50–100 years by handwriting style, Syriac MS 5b1 ends with a dated scribe’s colophon reading 775 of the Seleucid era—pinpointing its completion to 463/464 CE.',
  },
  latin_vulgate: {
    id: 'latin_vulgate',
    plainTitle: 'The Latin Vulgate (Jerome’s Translation & Codex Amiatinus)',
    subtitle: 'Jerome’s Bethlehem translation straight from Hebrew and Greek—and Western Europe’s Bible for a millennium',
    dateSpan: 'c. 382 – 716 CE',
    typicalMedium: 'Monumental vellum pandects and study codices',
    languageSummary: 'Late Classical / Ecclesiastical Latin',
    whatItIs:
      'Commissioned by Pope Damasus I around 382 CE to unify scattered Old Latin (Vetus Latina) translations, the scholar Jerome first revised the Gospels against Greek manuscripts and then moved to Bethlehem to translate the Old Testament directly from the Hebrew text (Hebraica veritas)—a radical break from translating only out of the Greek Septuagint.',
    howPreserved:
      'After circulating alongside earlier Old Latin copies, Jerome’s text was gathered into complete one-volume Latin Bibles. The finest surviving early witness is Codex Amiatinus (c. 700–716 CE), copied at Wearmouth–Jarrow Abbey in Northumbria, England under Abbot Ceolfrith as a gift for Rome—a 75-pound parchment monument across 1,030 leaves.',
    whyItMatters:
      'Because Jerome consulted 4th-century Hebrew scrolls and Jewish rabbis in Bethlehem, the Vulgate preserves an early snapshot of the pre-Masoretic Hebrew consonantal text (notably restoring a lost sentence in 1 Samuel 14:41) while also showing that authentic early Latin Bibles lacked later medieval additions such as the Comma Johanneum (1 John 5:7–8).',
    funFact:
      'To master Hebrew well enough to translate the Old Testament directly, Jerome hired a Jewish teacher to visit him secretly at night in Bethlehem so critics would not accuse him of abandoning the Greek Septuagint.',
  },
  ancient_versions: {
    id: 'ancient_versions',
    plainTitle: 'Early Ancient Translations (Syriac, Latin & Aramaic)',
    subtitle: 'Legacy combined view of Syriac Peshitta, Latin Vulgate, and Aramaic Targums',
    dateSpan: 'c. 2nd – 8th c. CE',
    typicalMedium: 'Bound parchment codices',
    languageSummary: 'Syriac (Christian Aramaic), Latin, and Jewish Aramaic',
    whatItIs:
      'As the biblical message spread beyond Hebrew and Greek speakers, communities translated Scripture into their own home tongues: the Syriac Peshitta for Christians across Syria and Mesopotamia, Jerome’s Latin Vulgate for the Roman West, and Aramaic Targums used in Jewish synagogues.',
    howPreserved:
      'Monks in desert monasteries like Wadi al-Natrun in Egypt and scribes across medieval Europe carefully copied these volumes onto sturdy animal-skin parchment, anchored by Syriac MS 5b1 (464 CE) and Codex Amiatinus (c. 700–716 CE).',
    whyItMatters:
      'When an ancient Hebrew word only appears once in the Bible and its meaning became fuzzy over time, these early translators—who lived closer to the biblical world—often preserve how that phrase was understood 1,500+ years ago.',
    funFact:
      'Jerome spent years living in Bethlehem consulting local Jewish rabbis so he could translate the Latin Vulgate straight from the Hebrew rather than relying only on Greek.',
  },
  nt_papyri: {
    id: 'nt_papyri',
    plainTitle: 'Early New Testament Papyri',
    subtitle: 'Landmark papyrus codex collections (Chester Beatty, Bodmer) & Oxyrhynchus / Rylands fragments',
    dateSpan: 'c. 125 – 350 CE',
    typicalMedium: 'Papyrus sheets bound into early notebook-style booklets (codices)',
    languageSummary: 'Koine Greek',
    whatItIs:
      'Our earliest surviving physical snapshots of the New Testament—copied within just 50 to 200 years of the apostles themselves. Rather than one uniform pile, these witnesses divide into landmark multi-book codex caches—the Chester Beatty Papyri (𝔓45, 𝔓46, 𝔓47) and Bodmer Papyri (𝔓66, 𝔓75, 𝔓72)—alongside early desert leaves from Oxyrhynchus and the Rylands collection (𝔓52, 𝔓137, and more).',
    howPreserved:
      'Papyrus, made by pressing strips of Nile river reeds together, normally rots within decades in damp climates. Fortunately, Christians in Egypt tossed worn-out pages into dry desert trash mounds (especially at Oxyrhynchus) or buried sealed codex collections in arid sand—preserving landmark Chester Beatty and Bodmer booklets alongside individual fragments.',
    whyItMatters:
      'Unlike almost any other book from the ancient world, the New Testament has handwritten copies surviving from just a generation or two after they were written—from credit-card-sized scraps like 𝔓52 to sweeping codices like 𝔓46 (Paul’s letters) and 𝔓75 (Luke and John)—giving ESV translators extraordinary closeness to the original Greek.',
    funFact:
      'Early Christians were pioneers of the “book” format (codex): while pagan literature and Jewish scrolls were still rolled up, Christians overwhelmingly stitched papyrus sheets together so travelers could flip quickly between passages.',
  },
  alexandrian_uncials: {
    id: 'alexandrian_uncials',
    plainTitle: 'The Great Uncial Codices (Sinaiticus, Vaticanus & Alexandrinus)',
    subtitle: 'Grand 4th–5th century parchment Bibles written in bold capital letters',
    dateSpan: 'c. 325 – 450 CE',
    typicalMedium: 'Fine calfskin or sheepskin vellum, bound into royal-sized volumes',
    languageSummary: 'Greek (all-capital “uncial” book hand, with no spaces between words)',
    whatItIs:
      'The earliest surviving near-complete Bibles ever made. Produced shortly after Christianity became legal in the Roman Empire, these monumental books—especially Codex Vaticanus and Codex Sinaiticus—contain both the Greek Old Testament (Septuagint) and the Greek New Testament.',
    howPreserved:
      'Codex Vaticanus rested quietly on the shelves of the Vatican Library for centuries before modern photography made it widely accessible. Codex Sinaiticus survived more than 1,500 years in the dry mountain air of St. Catherine’s Monastery at the foot of Mount Sinai in Egypt.',
    whyItMatters:
      'Because these codices preserve whole books (not just torn fragments) in a remarkably clean, disciplined Greek text from the 300s CE, they carry the single heaviest weight in modern critical Greek New Testaments—and therefore in the ESV.',
    funFact:
      'Ancient Greek uncial books had NO spaces between words and almost no punctuation—readers had to read aloud or train their eyes to spot where one word ended and the next began (e.g., GODISNOWHERE).',
  },
  byzantine_western: {
    id: 'byzantine_western',
    plainTitle: 'Byzantine & Western Manuscript Traditions',
    subtitle: 'Thousands of church-copied Greek Bibles across the medieval world',
    dateSpan: 'c. 400 – 1500 CE',
    typicalMedium: 'Parchment codices (later paper), written in uncial and flowing minuscule script',
    languageSummary: 'Greek (plus Greek–Latin bilingual volumes in the West)',
    whatItIs:
      'Two major streams of New Testament copying. The Byzantine (or Majority) tradition accounts for over 80% of all surviving Greek New Testament manuscripts—copied faithfully for centuries in churches and monasteries across the Eastern Mediterranean. The Western tradition includes early bilingual Greek–Latin books like Codex Bezae that sometimes preserve vivid extra details.',
    howPreserved:
      'Unlike fragile Egyptian papyri buried in sand, Byzantine manuscripts were actively used, repaired, and recopied in living monasteries from Greece and Turkey to Mount Athos. When printed Bibles began in the 1500s, scholars like Erasmus used the readily available Byzantine manuscripts to print the text that later shaped the King James Version.',
    whyItMatters:
      'Knowing about this tradition explains the occasional bracketed footnote you see in an ESV New Testament (like Mark 16:9–20 or John 7:53–8:11): those lines appear in most later medieval copies, while the older papyri and Great Uncials leave them out—so translators keep readers transparently informed.',
    funFact:
      'Around the 9th century, scribes switched from slow all-capital letters to a faster connected cursive called “minuscule”—allowing monks to fit an entire New Testament into a portable handheld book.',
  },
};

export interface TraditionCollection {
  id: string;
  tradition: ManuscriptTradition;
  label: string;
  shortLabel: string;
  era: string;
  summary: string;
  whyItMatters: string;
  manuscriptIds: string[];
}

export const TRADITION_COLLECTIONS: Partial<Record<ManuscriptTradition, TraditionCollection[]>> = {
  nt_papyri: [
    {
      id: 'chester-beatty-nt',
      tradition: 'nt_papyri',
      label: 'Chester Beatty Papyri',
      shortLabel: 'Chester Beatty (𝔓45–47)',
      era: 'c. 200 – 275 CE',
      summary:
        'Landmark 3rd-century Christian papyrus codices acquired in Egypt by Alfred Chester Beatty—combining the four Gospels and Acts (𝔓45), Paul’s collected letters (𝔓46), and Revelation (𝔓47).',
      whyItMatters:
        'Proves that multi-book New Testament collections (Gospels + Acts, Pauline corpus) were already circulating together in codex form more than a century before Sinaiticus and Vaticanus.',
      manuscriptIds: ['p45', 'p46', 'p47'],
    },
    {
      id: 'bodmer-nt',
      tradition: 'nt_papyri',
      label: 'Bodmer Papyri',
      shortLabel: 'Bodmer (𝔓66, 𝔓75, 𝔓72)',
      era: 'c. 175 – 325 CE',
      summary:
        'Extraordinarily well-preserved Egyptian codices from the Dishna/Pabau library—including a near-complete John (𝔓66), Luke–John twin codex (𝔓75), and Jude with 1–2 Peter (𝔓72).',
      whyItMatters:
        '𝔓75 closely matches Codex Vaticanus word for word, demonstrating that the crisp Alexandrian text of the 4th-century uncials already existed in Egypt around 200 CE.',
      manuscriptIds: ['p66', 'p75', 'p72'],
    },
    {
      id: 'oxyrhynchus-rylands-nt',
      tradition: 'nt_papyri',
      label: 'Oxyrhynchus & Rylands Fragments',
      shortLabel: 'Oxyrhynchus & Rylands',
      era: 'c. 125 – 300 CE',
      summary:
        'Early individual leaves and codex scraps recovered from Egyptian town refuse mounds and collections—anchored by Rylands 𝔓52 (John 18) and Oxyrhynchus finds like 𝔓137 (Mark) and 𝔓1 (Matthew).',
      whyItMatters:
        'Supplies our earliest chronological anchor points for the New Testament—showing Gospels and Epistles were actively read in provincial Egyptian towns within decades of composition.',
      manuscriptIds: [
        'p52',
        'p98',
        'p137',
        'p64-p67',
        'p32',
        'p23',
        'p87',
        'p1',
        'p13',
        'p30',
        'p133',
        'p9',
        'p115',
      ],
    },
  ],
  septuagint: [
    {
      id: 'chester-beatty-ot',
      tradition: 'septuagint',
      label: 'Chester Beatty OT Papyri',
      shortLabel: 'Chester Beatty OT',
      era: 'c. 150 – 300 CE',
      summary:
        'Pre-uncial Greek Old Testament codices from the Chester Beatty biblical collection—preserving Genesis, Numbers–Deuteronomy, Isaiah, and Ezekiel–Daniel–Esther.',
      whyItMatters:
        'Gives scholars direct pre-4th-century Christian Greek Old Testament text (including Rahlfs 967 Daniel–Ezekiel, which reveals an older Greek arrangement before Hexaplaric revisions).',
      manuscriptIds: [
        'chester-beatty-4-5',
        'chester-beatty-6',
        'chester-beatty-7',
        'chester-beatty-9-10',
      ],
    },
    {
      id: 'early-lxx-scrolls',
      tradition: 'septuagint',
      label: 'Pre-Christian LXX Scrolls',
      shortLabel: 'Pre-Christian LXX',
      era: 'c. 150 – 50 BCE',
      summary:
        'Rare BCE Jewish Greek fragments from Egypt and Qumran Cave 4—including Rylands 458 (reused in mummy cartonnage), Fouad 266 (writing YHWH in Hebrew square script), and 4QLXXLevᵇ.',
      whyItMatters:
        'Confirms the Septuagint existed in pre-Christian Jewish hands and preserves early translators’ rendering of the divine name before later Christian nomina sacra conventions.',
      manuscriptIds: ['p-rylands-458', '4qlxxlev-b', 'p-fouad-266'],
    },
  ],
  dead_sea_scrolls: [
    {
      id: 'qumran-cave-1',
      tradition: 'dead_sea_scrolls',
      label: 'Qumran Cave 1 Great Scrolls',
      shortLabel: 'Cave 1 Scrolls',
      era: 'c. 125 – 25 BCE',
      summary:
        'The monumental 1947 Cave 1 discoveries—featuring the complete 24-foot Great Isaiah Scroll (1QIsaᵃ), the proto-Masoretic Isaiah B scroll (1QIsaᵇ), and the Habakkuk Pesher (1QpHab).',
      whyItMatters:
        'Provides continuous multi-column biblical scrolls rather than tiny scraps, confirming 95%+ letter-for-letter stability over a millennium while supplying readings like Isaiah 53:11 (“light”).',
      manuscriptIds: ['1qisa-a', '1qisa-b', '1qphab'],
    },
    {
      id: 'qumran-caves-4-11',
      tradition: 'dead_sea_scrolls',
      label: 'Qumran Caves 4 & 11 Fragments',
      shortLabel: 'Caves 4 & 11',
      era: 'c. 250 BCE – 135 CE',
      summary:
        'Over thirty biblical scrolls from Qumran Caves 4, 6, 11, and Wadi Murabba’at—spanning Genesis 1:1 (4QGenᵍ), Samuel (4QSamᵃ/ᵇ), Deuteronomy 32:43 (4QDeutᵠ), Psalms (11QPsᵃ), and Minor Prophets.',
      whyItMatters:
        'Captures the full diversity of Second Temple Hebrew and Aramaic texts—helping ESV translators restore lines lost by scribal skip in Samuel, Psalms, and Deuteronomy.',
      manuscriptIds: [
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
      ],
    },
  ],
};

export function getCollectionsForTradition(tradition: ManuscriptTradition): TraditionCollection[] {
  return TRADITION_COLLECTIONS[tradition] ?? [];
}

export function getCollectionById(collectionId: string | null | undefined): TraditionCollection | null {
  if (!collectionId) return null;
  for (const list of Object.values(TRADITION_COLLECTIONS)) {
    if (!list) continue;
    const match = list.find((collection) => collection.id === collectionId);
    if (match) return match;
  }
  return null;
}

export function getCollectionForManuscript(manuscriptId: string): TraditionCollection | null {
  const normalized = (manuscriptId || '').trim().toLowerCase();
  if (!normalized) return null;
  for (const list of Object.values(TRADITION_COLLECTIONS)) {
    if (!list) continue;
    const match = list.find((collection) =>
      collection.manuscriptIds.some((id) => id.toLowerCase() === normalized)
    );
    if (match) return match;
  }
  return null;
}



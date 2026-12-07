export type TextualCriticismVariantType =
  | 'notable-variant'
  | 'observable-comparison'
  | 'manuscript-craft';

export interface TextualCriticismInsight {
  headline: string;
  variantType: TextualCriticismVariantType;
  whatToObserveInImages?: string;
  textualInsight: string;
  whatItMeans: string;
  witnessesCompared?: string[];
}

/**
 * Curated, historically verified textual criticism & visual manuscript insights
 * keyed by `<bookId>:<chapter>:<verse>`.
 */
export const CURATED_TEXTUAL_CRITICISM_INSIGHTS: Record<string, TextualCriticismInsight> = {
  // =========================================================================
  // OLD TESTAMENT
  // =========================================================================
  'genesis:1:1': {
    headline: 'Unpointed Creation Lines Across 1,050 Years',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Compare 4QGenᵍ (c. 50 BCE) on dark leather with Leningrad Codex fol. 1v (1008 CE): the exact same Hebrew consonants ("בראשית ברא אלהים את השמים ואת הארץ") appear in both, while Leningrad adds tiny vowel dots (niqqud) and cantillation marks.',
    textualInsight:
      'Before the medieval Masoretes added vowel dots, the unpointed Hebrew consonants of Genesis 1:1 could be read either as a bold absolute opening ("In the beginning, God created...") or as a temporal clause ("When God began to create..."). Both 4QGenᵍ and the Septuagint confirm the consonantal wording was fixed long before the first century.',
    whatItMeans:
      'Whether a modern Bible prints "In the beginning" or notes "When God began" in a margin, both readings stem from the same ancient Hebrew letters preserved intact from Qumran to today.',
    witnessesCompared: ['4QGenᵍ (c. 50 BCE)', 'Leningrad Codex (1008 CE)', 'Septuagint'],
  },
  'genesis:4:8': {
    headline: 'Cain’s Missing Invitation to the Field',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 3r, look for the verb "ויאמר" ("And Cain said to Abel his brother") followed immediately by a Masoretic pause mark (paseq) and "and when they were in the field"—with no spoken words between them.',
    textualInsight:
      'The Masoretic Hebrew text says Cain "said" (wayyomer) to Abel without recording what he spoke. The Samaritan Pentateuch, Septuagint, Syriac Peshitta, and Latin Vulgate all supply the brief line "Let us go out to the field," which may have dropped out early in Hebrew copying or been added by ancient translators to smooth the narrative.',
    whatItMeans:
      'This is the very first textual footnote in many English Bibles: translations like ESV keep the Masoretic text in the main line and transparently print the ancient versions’ reading below.',
    witnessesCompared: [
      'Leningrad Codex (1008 CE)',
      'Samaritan Pentateuch',
      'Septuagint (Codex Alexandrinus)',
      'Syriac Peshitta',
    ],
  },
  'exodus:3:14': {
    headline: '“I AM WHO I AM” & the Greek Echo of Being',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex fol. 32v, spot the repeated Hebrew phrase "אהיה אשר אהיה" (Ehyeh Asher Ehyeh) framed by tiny Tiberian vowel marks and marginal Masorah notes safeguarding the unusual verb sequence.',
    textualInsight:
      'The Hebrew manuscripts agree on the enigmatic imperfect phrase "Ehyeh Asher Ehyeh," which can be rendered "I AM WHO I AM" or "I WILL BE WHAT I WILL BE." Early Greek translators in the Septuagint rendered it philosophically as "I am the One Who Is" (Ἐγώ εἰμι ὁ ὤν), shaping centuries of Jewish and Christian reflection.',
    whatItMeans:
      'The Hebrew letters themselves are completely steady; the rich variety in English footnotes reflects the depth of God’s covenant name—both active presence ("I will be with you") and timeless self-existence.',
    witnessesCompared: ['Leningrad Codex (1008 CE)', 'Septuagint', 'Targum Onqelos'],
  },
  'exodus:20:2': {
    headline: 'The Nash Papyrus: Ten Commandments Before Jesus',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Compare the torn 2nd-century BCE Nash Papyrus with Leningrad Codex fol. 43r: on the papyrus, crisp pre-Masoretic square letters spell out the Decalogue without vowel points or verse numbers, combining Exodus 20 and Deuteronomy 5 for daily prayer.',
    textualInsight:
      'The Nash Papyrus (c. 150 BCE) is a devotional sheet pairing the Ten Commandments with the Shema. Its text blends phrases from Exodus 20 and Deuteronomy 5 and agrees closely with the Septuagint in minor order details (like putting "do not commit adultery" before "do not murder"), while preserving the core covenant wording intact.',
    whatItMeans:
      'Even before the Dead Sea Scrolls were found, the Nash Papyrus proved how deeply the Ten Commandments were woven into everyday Jewish worship over a century before Christ.',
    witnessesCompared: [
      'Nash Papyrus (c. 150 BCE)',
      '4QpaleoExodᵐ (c. 100 BCE)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'numbers:6:24': {
    headline: 'Oldest Biblical Words Ever Found: Silver Scroll KH2',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Look at the oxidized horizontal silver strip of Ketef Hinnom KH2 (c. 600 BCE) alongside Leningrad Codex fol. 78r: fine stylus-scratched Paleo-Hebrew letters spell "יברכך יהוה" ("May YHWH bless you") in First-Temple script 400 years before the Dead Sea Scrolls.',
    textualInsight:
      'Discovered in a Jerusalem burial cave from the time of Jeremiah, the miniature silver amulets KH1 and KH2 preserve the Priestly Blessing in archaic pre-exilic Hebrew script. Though slightly condensed as a protective amulet, the opening petition matches the Masoretic Hebrew nearly verbatim.',
    whatItMeans:
      'These tiny rolled silver sheets are our oldest surviving physical fragment of biblical wording—bridging more than 2,600 years to the exact blessing still spoken today.',
    witnessesCompared: ['Ketef Hinnom KH1 & KH2 (c. 600 BCE)', 'Leningrad Codex (1008 CE)'],
  },
  'numbers:6:25': {
    headline: '“Make His Face Shine” Etched in First-Temple Silver',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Across the bright center band of Ketef Hinnom KH2, trace the fine Paleo-Hebrew strokes of "יאר יהוה פניו" ("May YHWH make His face shine"), then compare the identical Hebrew consonants on Leningrad Codex fol. 78r.',
    textualInsight:
      'In KH2, the scribe condensed the middle clause slightly after "grace" compared to the fuller liturgical text in Leningrad Codex and KH1. Textual scholars recognize this as deliberate abbreviation for an amulet rather than a different biblical edition—the covenant name YHWH and the shining-face metaphor are unchanged.',
    whatItMeans:
      'Seeing the same Hebrew prayer etched in silver before Babylon destroyed Jerusalem shows that the Priestly Blessing was already cherished scripture in Judah’s First Temple era.',
    witnessesCompared: ['Ketef Hinnom KH2 (c. 600 BCE)', 'Ketef Hinnom KH1 (c. 600 BCE)', 'Leningrad Codex (1008 CE)'],
  },
  'numbers:6:26': {
    headline: 'Shalom Sealed on a 2,600-Year-Old Amulet',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Near the bottom detached fragment of Ketef Hinnom KH2, spot the three archaic consonants "שלם" (sh-l-m, "peace" / shalom), matching "שָׁלוֹם" in the pointed column of Leningrad Codex fol. 78r.',
    textualInsight:
      'Notice how Ketef Hinnom spells "shalom" defectively as three letters (שלם) without the middle vowel letter waw (ו), whereas the later Masoretic text spells it plene as שלום. That orthographic shift is a classic fingerprint of genuine pre-exilic First-Temple Hebrew.',
    whatItMeans:
      'Tiny spelling fingerprints like defective ש-ל-ם confirm the silver scroll’s extraordinary antiquity—dating the closing word "peace" right back to the days of the Judean kings.',
    witnessesCompared: ['Ketef Hinnom KH2 (c. 600 BCE)', 'Leningrad Codex (1008 CE)'],
  },
  'deuteronomy:6:4': {
    headline: 'The Two Oversized Letters of the Shema',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Look closely at Leningrad Codex fol. 103r: the final letter ayin (ע) of "שְׁמַע" ("Hear") and the final dalet (ד) of "אֶחָד" ("One") are drawn noticeably larger than every surrounding letter—while the Nash Papyrus above introduces the Shema with a Greek-style liturgical prologue.',
    textualInsight:
      'Masoretic scribes deliberately enlarged those two consonants (ע and ד), which together spell "עד" ("witness"), and warned copyists never to confuse dalet (ד, "one," echad) with the similar-looking resh (ר, "another" god, acher). Meanwhile, the Nash Papyrus adds an introductory verse ("These are the statutes and judgments...") preserved in the Septuagint.',
    whatItMeans:
      'Those two oversized ink letters show how scribes protected Israel’s foundational confession of one God from even a single-stroke copyist slip.',
    witnessesCompared: ['Nash Papyrus (c. 150 BCE)', 'Leningrad Codex (1008 CE)', 'Septuagint'],
  },
  'deuteronomy:32:8': {
    headline: 'Dead Sea Scrolls Restore “Sons of God”',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 118v, the closing words of verse 8 read "בני ישראל" ("sons of Israel"). Compare that with ancient Dead Sea Scroll fragment 4QDeutʲ and the Septuagint, which instead preserve "בני אלהים" ("sons of God" / heavenly beings).',
    textualInsight:
      'Most textual scholars conclude that "sons of God" (attested independently in 4QDeutʲ and early Septuagint manuscripts) was the original poetic reading in the Song of Moses, and that later scribes altered it to "sons of Israel" to guard against polytheistic misunderstanding.',
    whatItMeans:
      'This is one of the clearest places where the Dead Sea Scrolls discovery led modern translations (like ESV, NRSV, and CSB) to update the medieval Hebrew reading and restore the ancient poetic line.',
    witnessesCompared: ['4QDeutʲ (c. 50 CE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  'deuteronomy:32:43': {
    headline: 'Eight Lines at Qumran vs. Four in Masoretic Text',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 119r, the Song of Moses concludes smoothly in two poetic half-columns, preserving four short clauses in verse 43—half the length of the fuller eight-line ending preserved in 4QDeutᵠ and the Septuagint.',
    textualInsight:
      'Cave 4 fragment 4QDeutᵠ (c. 50 BCE) confirms that the longer closing praise ("Rejoice, O heavens, with him, and let all the gods/angels bow down to him...") wasn’t a Christian Greek invention—it existed in Hebrew before the New Testament. In fact, Hebrews 1:6 quotes that exact line from the longer tradition.',
    whatItMeans:
      'Comparing Qumran with Leningrad shows how the New Testament authors could quote an authentic ancient Hebrew/Greek version of Deuteronomy that later medieval Hebrew manuscripts had shortened.',
    witnessesCompared: ['4QDeutᵠ (c. 50 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  '1-samuel:17:4': {
    headline: 'Was Goliath Six Cubits or Four Cubits Tall?',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 159r, spot the Hebrew number "שש אמות וזרת" ("six cubits and a span"—nearly 9 ft 9 in). Ancient Dead Sea Scroll 4QSamᵃ, Josephus, and the Septuagint instead read "four cubits and a span" (about 6 ft 9 in).',
    textualInsight:
      'Both 4QSamᵃ (c. 50 BCE) and the pre-Christian Septuagint independently record Goliath’s height as "four cubits and a span"—still towering over ancient Israelites (whose average height was closer to 5 ft 3 in). Later Hebrew tradition may have heightened the number to "six cubits" or transmitted a different numerical figure.',
    whatItMeans:
      'Either measurement makes Goliath a formidable warrior champion, while 4QSamᵃ lets modern readers see why many Bibles print "six cubits" with a footnote citing the Dead Sea Scrolls and Septuagint.',
    witnessesCompared: ['4QSamᵃ (c. 50 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  '1-kings:11:2': {
    headline: 'Hebrew & Greek Editions of Solomon’s Court',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex fol. 192v, look at the three neat Masoretic columns showing the opening of 1 Kings 11 alongside small marginal Masorah notes flagging cross-references to Deuteronomy’s marriage warnings.',
    textualInsight:
      'In the books of Kings, the Septuagint (3 Kingdoms) frequently reflects an older Hebrew literary edition that arranges paragraphs and royal summaries slightly differently from the Masoretic Text. In 1 Kings 11:1–5, the Greek lists Solomon’s foreign wives and quotes the covenant warning in a slightly compressed, reordered sequence.',
    whatItMeans:
      'The core warning against divided loyalty is identical in both traditions, while comparing Masoretic and Septuagint Kings gives a rare window into how Israel’s court histories were edited in antiquity.',
    witnessesCompared: ['Leningrad Codex (1008 CE)', 'Septuagint (Codex Vaticanus & Alexandrinus)'],
  },
  'psalms:22:16': {
    headline: '“Like a Lion” vs. “They Have Pierced” (One Letter)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 369v (two poetic columns), the word before "my hands and my feet" is spelled "כָּאֲרִי" (ka’ari, "like a lion") ending in a short yod (י)—differing by a single downstroke from "כארו" (ka’aru, "they pierced") ending in waw (ו).',
    textualInsight:
      'In Jewish and Dead Sea Scrolls handwriting, yod (י) and waw (ו) can look nearly identical. The Nahal Hever Psalms scroll (5/6HevPs, c. 50 CE) preserves the waw spelling (כארו, matching the Septuagint "they dug/pierced," ὤρυξαν), whereas Masoretic manuscripts preserve "like a lion"—leaving an incomplete clause unless a verb is understood.',
    whatItMeans:
      'A single pen stroke separates two dramatically different readings of David’s lament; modern translations transparently print "they have pierced" while footnoting the Masoretic Hebrew "like a lion."',
    witnessesCompared: [
      'Nahal Hever Psalms (5/6HevPs, c. 50 CE)',
      'Septuagint (Codex Vaticanus)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'psalms:23:1': {
    headline: 'A Shepherd’s Psalm Unchanged Across Millennia',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'On Leningrad Codex fol. 369v, notice how the poetic layout shifts to a balanced two-column stichometry (unlike prose books), with superscript "מזמור לדוד" ("A Psalm of David") and the opening line "יהוה רעי לא אחסר" ("The LORD is my shepherd; I shall not want").',
    textualInsight:
      'Psalm 23 is attested with remarkable uniformity across Qumran fragments (4QPsᶜ), the Septuagint, the Syriac Peshitta, and medieval Masoretic codices. Apart from minor poetic division choices (and whether v. 6 reads "for length of days" or "forever"), the text shows virtually zero meaningful variation.',
    whatItMeans:
      'The most beloved poem in the Psalter comes to us without textual uncertainty—its opening line in 1008 CE reads word for word as it did in the ancient world.',
    witnessesCompared: ['4QPsᶜ', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  'psalms:119:105': {
    headline: 'Eightfold Nun: Acrostic Architecture on Parchment',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Look at Leningrad Codex fol. 392r: the scribe lays out Psalm 119 in two disciplined poetic columns, and every single line in this eight-verse stanza begins visually with the Hebrew letter nun (נ)—including "נֵר־לְרַגְלִי דְבָרֶךָ" ("Your word is a lamp to my feet").',
    textualInsight:
      'Psalm 119 is a massive 176-verse alphabetical acrostic (22 stanzas × 8 lines each), and Great Psalms Scroll 11QPsᵃ from Qumran preserves large stretches of it with the same eightfold letter structure. That built-in alphabetical grid acted as an error-checking checksum for ancient copyists.',
    whatItMeans:
      'The poet’s alphabetical design didn’t just beautify meditation on Scripture—it helped keep every stanza intact for over two thousand years.',
    witnessesCompared: ['Great Psalms Scroll 11QPsᵃ (c. 1–50 CE)', 'Leningrad Codex (1008 CE)'],
  },
  'psalms:145:13': {
    headline: 'The Missing Nun Verse Restored by Qumran',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 396r, Psalm 145 marches down the Hebrew alphabet—from mem (מ, v. 13a) straight to samekh (ס, v. 14), skipping the letter nun (נ)! Compare that with Great Psalms Scroll 11QPsᵃ and the Septuagint, which preserve the missing nun line.',
    textualInsight:
      'Psalm 145 is an alphabetical acrostic where each verse starts with the next Hebrew letter, yet the medieval Masoretic Text lost the nun (נ) verse. In 1956, Cave 11 at Qumran yielded 11QPsᵃ containing the missing Hebrew line beginning with nun: "Faithful [Ne’eman] is God in his words, and gracious in all his deeds"—matching the Septuagint, Syriac, and one medieval Hebrew manuscript.',
    whatItMeans:
      'Modern translations (ESV, NIV, NRSV, NLT) now restore that long-missing line right inside Psalm 145:13—one of the most celebrated Dead Sea Scrolls recoveries in the entire Bible.',
    witnessesCompared: [
      'Great Psalms Scroll 11QPsᵃ (c. 1–50 CE)',
      'Septuagint (Codex Sinaiticus)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'proverbs:1:1': {
    headline: 'Poetic Layout & Ancient Wisdom Headings',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'On Leningrad Codex fol. 409v, notice how the book of Job ends in the right margin and Proverbs begins cleanly with "מִשְׁלֵי שְׁלֹמֹה" ("The proverbs of Solomon") in the two-column poetic layout reserved in the codex for Job, Psalms, and Proverbs.',
    textualInsight:
      'While the opening heading in Proverbs 1:1 is consistent across Hebrew and Greek witnesses, comparing the Masoretic Text and the Septuagint across Proverbs reveals later chapters (especially chs. 24–31) arranged in a different sequence—showing how wisdom collections circulated in multiple ordered editions before reaching their final canonical shape.',
    whatItMeans:
      'The Masoretic scribes visually signaled Proverbs as sacred poetry by switching page format right on this leaf, preserving both its words and its artistic structure.',
    witnessesCompared: ['Leningrad Codex (1008 CE)', 'Septuagint (Codex Vaticanus)'],
  },
  'ecclesiastes:3:1': {
    headline: 'A Time for Everything: 4QQohᵃ Confirms Qohelet',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex fol. 426r, read the symmetrical poetic rhythm of "לַכֹּל זְמָן" ("For everything there is a season") in three prose-style columns—just as tiny Qumran fragments (4QQohᵃ, c. 175–150 BCE) confirm the book’s distinctive late Hebrew vocabulary centuries earlier.',
    textualInsight:
      'Before the Dead Sea Scrolls, some scholars wondered if Ecclesiastes had been written very late or translated from Aramaic. Fragment 4QQohᵃ (copied around 175–150 BCE) proved the Hebrew text of Ecclesiastes was already circulating in the second century BCE with virtually the same wording seen in Leningrad Codex.',
    whatItMeans:
      'The famous poem on time in chapter 3 comes down to us steady and unaltered from pre-Maccabean Judea to modern English Bibles.',
    witnessesCompared: ['4QQoheletᵃ (c. 175–150 BCE)', 'Leningrad Codex (1008 CE)', 'Septuagint'],
  },
  'song-of-solomon:4:1': {
    headline: 'Qumran’s Mini-Anthology vs. Full Canonical Song',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Leningrad Codex fols. 423v–424r, where the full text of Song of Solomon 4 flows uninterrupted across neat Masoretic columns. By contrast, Dead Sea Scroll 4QCantᵇ (c. 30–1 BCE) jumps straight from 4:3 to 4:8, skipping intermediate verses.',
    textualInsight:
      'At Qumran, manuscripts 4QCantᵃ and 4QCantᵇ omit whole sections of Song of Solomon (4QCantᵇ omits 3:6–8 and 4:4–7, ending at 5:1). Textual scholars recognize these scrolls not as defective copies of a shorter book, but as curated personal or liturgical anthologies excerpting favorite love lyrics from the full canonical Song.',
    whatItMeans:
      'The omissions in 4QCantᵇ show ancient readers carrying abbreviated pocket selections of Song of Solomon, while Leningrad Codex and the Septuagint preserve the complete poem.',
    witnessesCompared: ['4QCantᵇ (c. 30–1 BCE)', 'Leningrad Codex (1008 CE)', 'Septuagint'],
  },
  'isaiah:1:1': {
    headline: 'Opening Column of the 24-Foot Great Isaiah Scroll',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Compare Great Isaiah Scroll 1QIsaᵃ Col. 1 (c. 125 BCE)—notice the darkened, worn opening leather sheet and unpointed Hasmonean script—with Leningrad Codex fol. 220v (1008 CE), where Isaiah opens immediately after the closing lines of 2 Kings.',
    textualInsight:
      '1QIsaᵃ is the only complete biblical book recovered intact from the Dead Sea caves—17 stitched leather sheets stretching 24 feet (7.3 meters). Right from Column 1 ("The vision of Isaiah the son of Amoz..."), it matches the Masoretic consonantal text word for word in Isaiah 1:1 while using fuller vowel-helper letters (plene spelling).',
    whatItMeans:
      'Seeing the first column of 1QIsaᵃ next to Leningrad Codex lets you observe 1,130 years of continuous Hebrew transmission at a single glance.',
    witnessesCompared: ['Great Isaiah Scroll 1QIsaᵃ (c. 125 BCE)', 'Leningrad Codex (1008 CE)'],
  },
  'isaiah:7:14': {
    headline: 'Almah at Qumran & Parthenos in Greek',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Compare 1QIsaᵃ Col. 6 (c. 125 BCE) with Leningrad Codex fol. 223r (1008 CE): both Hebrew manuscripts read the exact word "העלמה" (ha-almah, "the young woman / virgin"), though 1QIsaᵃ writes the verb "and he/one will call" (וקרא) where Leningrad writes "and she/you will call" (וְקָרָאת).',
    textualInsight:
      'Long before Christianity, Jewish translators of the Septuagint translated Hebrew almah ("young woman of marriageable age") with the specific Greek word parthenos ("virgin")—the exact rendering Matthew 1:23 quotes. Meanwhile, 1QIsaᵃ confirms that "ha-almah" stood firmly in the Hebrew text centuries before Jesus.',
    whatItMeans:
      'Both Qumran and the Masoretes attest the identical Hebrew noun, while the ancient Greek translation explains why Matthew and most English Bibles render it "the virgin."',
    witnessesCompared: [
      'Great Isaiah Scroll 1QIsaᵃ (c. 125 BCE)',
      'Septuagint (Codex Vaticanus)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'isaiah:33:1': {
    headline: 'Across the Column Break: 1QIsaᵃ Clarifies a Rare Verb',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at 1QIsaᵃ Col. 26 (bottom) and Col. 27 (top) right alongside Leningrad Codex fol. 232r: Isaiah 33:1 splits across the Qumran column seam! Near the top of Col. 27, 1QIsaᵃ spells "when you finish" as "ככלותך" (from the common verb kalah), whereas Leningrad reads the unique form "כַּנְּלֹתְךָ" flagged by a Masoretic note.',
    textualInsight:
      'In the entire Hebrew Bible, the verb form kannelotekha appears only here in Isaiah 33:1, puzzling medieval grammarians. The Great Isaiah Scroll preserves the familiar spelling kekallotekha ("when you have made an end of"), confirming the exact sense ("when you finish betraying") without altering a single idea in the verse.',
    whatItMeans:
      'When an ancient Hebrew word occurs only once in the Bible, a thousand-year-older Dead Sea Scroll often steps in like a linguistic lantern—confirming what the verse has always meant.',
    witnessesCompared: ['Great Isaiah Scroll 1QIsaᵃ Col. 26–27 (c. 125 BCE)', 'Leningrad Codex (1008 CE)'],
  },
  'isaiah:40:3': {
    headline: 'Unpointed Punctuation: Where the Wilderness Sits',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Compare 1QIsaᵃ Col. 33 with Leningrad Codex fol. 235r: notice the Qumran scribe’s section spacing and tiny interlinear correction marks around the opening of Isaiah 40, and notice that 1QIsaᵃ has NO punctuation dots at all between "crying" and "in the wilderness."',
    textualInsight:
      'Without Masoretic accent marks (which Leningrad added in 1008 CE), the unpointed Hebrew "קול קורא במדבר פנו דרך יהוה" naturally balances in poetry as "A voice cries: ‘In the wilderness prepare the way of the LORD’" (so ESV/NIV). Yet the Septuagint and all four Gospels (Matt 3:3, Mark 1:3) pause after "wilderness": "A voice of one crying in the wilderness: ‘Prepare...’"',
    whatItMeans:
      'Neither reading alters a single Hebrew letter—the difference comes purely from where ancient readers placed the pause in an unpunctuated scroll.',
    witnessesCompared: [
      'Great Isaiah Scroll 1QIsaᵃ Col. 33 (c. 125 BCE)',
      'Leningrad Codex (1008 CE)',
      'Septuagint / Gospels',
    ],
  },
  'isaiah:53:5': {
    headline: '“Pierced for Our Transgressions” Across 1,130 Years',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Place 1QIsaᵃ Col. 44 (c. 125 BCE) beside Leningrad Codex fol. 241r (1008 CE): look for the extra vowel-helper waws (ו) in 1QIsaᵃ’s unpointed script ("מחולל... מדוכא") compared to Leningrad’s sparser letters surrounded by tiny Tiberian vowel dots.',
    textualInsight:
      'On one of the most scrutinized passages in the entire Hebrew Bible, 1QIsaᵃ and Leningrad Codex agree on every single word and theological claim—that the Servant was pierced for our transgressions and crushed for our iniquities. The only visible differences are fuller Qumran vowel spellings (matres lectionis).',
    whatItMeans:
      'Across more than eleven centuries of hand copying, Isaiah 53:5 demonstrates the astonishing fidelity of the Hebrew manuscript tradition.',
    witnessesCompared: ['Great Isaiah Scroll 1QIsaᵃ Col. 44 (c. 125 BCE)', 'Leningrad Codex (1008 CE)'],
  },
  'isaiah:53:11': {
    headline: 'Dead Sea Scrolls Restore “Light” (אוֹר)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look closely at 1QIsaᵃ Col. 44 (c. 125 BCE) versus Leningrad Codex fol. 241r (1008 CE): in 1QIsaᵃ, the short three-letter word "אור" ("light") stands clearly after "יראה" ("he shall see"), whereas Leningrad Codex moves straight from "he shall see" to "and be satisfied."',
    textualInsight:
      'In the Masoretic Text, the verb "he shall see" lacks an object ("out of the anguish of his soul he shall see and be satisfied"). Not just 1QIsaᵃ, but also 1QIsaᵇ, 4QIsaᵈ, and the pre-Christian Septuagint all include "light" (אוֹר): "he shall see light and be satisfied"—explaining how the Servant emerges from suffering into life.',
    whatItMeans:
      'Almost every major modern English Bible either restores "light" directly in the text (NIV, NLT, CSB, NRSV) or highlights the Dead Sea Scrolls & Septuagint reading in its footnote (ESV).',
    witnessesCompared: [
      '1QIsaᵃ Col. 44 (c. 125 BCE)',
      '1QIsaᵇ (c. 50 BCE)',
      'Septuagint (Codex Vaticanus)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'isaiah:61:1': {
    headline: '1QIsaᵃ & the Greek Line Jesus Quoted in Nazareth',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Compare 1QIsaᵃ Col. 49 (c. 125 BCE) with Leningrad Codex fol. 243v (1008 CE): both Hebrew manuscripts read identically from "רוח אדני יהוה עלי" ("The Spirit of the Lord GOD is upon me") down through "opening of the prison to those who are bound."',
    textualInsight:
      'Both Qumran and Masoretic manuscripts preserve the exact Hebrew line ("opening of the prison/eyes to those bound"). The Septuagint translated that idiom as "recovery of sight to the blind" (τυφλοῖς ἀνάβλεψιν), which Luke 4:18 preserves when Jesus reads the Isaiah scroll in the Nazareth synagogue.',
    whatItMeans:
      'Comparing Qumran’s Isaiah scroll with the Septuagint shows how first-century Jewish readers understood Isaiah’s "opening" imagery as both physical healing and spiritual release.',
    witnessesCompared: [
      '1QIsaᵃ Col. 49 (c. 125 BCE)',
      'Leningrad Codex (1008 CE)',
      'Septuagint (Luke 4:18)',
    ],
  },
  'jeremiah:29:11': {
    headline: 'A Beloved Promise Amid Two Editions of Jeremiah',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex fol. 261v, notice the clean three-column layout of Jeremiah 29:11 ("כי אנכי ידעתי את המחשבת..." — "For I know the plans I have for you") flanked by Masoretic margin notes counting rare words.',
    textualInsight:
      'The Book of Jeremiah as a whole circulated in two ancient editions: a shorter Hebrew edition (attested by Qumran fragments 4QJerᵇ and 4QJerᵈ and translated into the Septuagint, about one-seventh shorter) and the fuller Masoretic edition. Remarkably, chapter 29:11 itself appears in both editions with the same promise of peace and a future (shorter only by minor title variations in surrounding verses).',
    whatItMeans:
      'Even in the Old Testament book with the widest structural differences between Greek and Hebrew editions, this cherished promise of hope stands securely attested.',
    witnessesCompared: ['Leningrad Codex (1008 CE)', 'Septuagint (Codex Vaticanus)', '4QJerᵇ / 4QJerᵈ'],
  },
  'ezekiel:37:3': {
    headline: 'Dry Bones Before or After Gog? Papyrus 967’s Order',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex fol. 296r, Ezekiel 37 ("Can these bones live?") follows directly after chapter 36’s promise of a new heart. In our oldest Greek Ezekiel witness, Chester Beatty Papyrus IX–X (Rahlfs 967, c. 200 CE), chapters 38–39 precede chapter 37!',
    textualInsight:
      'While the wording of Ezekiel 37:3 itself is steady across Hebrew (MasEzek at Masada, Leningrad) and Greek witnesses, Papyrus 967 reveals that an early pre-Christian Greek edition omitted 36:23b–38 and placed the Valley of Dry Bones (ch. 37) after the Gog battle (chs. 38–39), linking resurrection directly to Israel’s final deliverance.',
    whatItMeans:
      'Seeing Papyrus 967 alongside Leningrad Codex illuminates how scribes sometimes grouped prophetic visions thematically while leaving the visions themselves intact.',
    witnessesCompared: [
      'Chester Beatty Papyrus IX–X (Rahlfs 967, c. 200 CE)',
      'MasEzek (c. 50 BCE)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'daniel:7:13': {
    headline: 'Aramaic “Son of Man” Confirmed at Qumran',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex fol. 444r, read the Aramaic phrase "כבר אנש" ("like a son of man") near the top of the column—written in the exact same square Aramaic script used for Hebrew, with Masoretic vowel points added.',
    textualInsight:
      'Eight Daniel scrolls from Qumran (4QDanᵃ⁻ᵉ, 1QDanᵃ⁻ᵇ, pap6QDan)—some copied barely a generation after the events of Antiochus Epiphanes—preserve Daniel’s switch from Hebrew to Aramaic at 2:4b–7:28 and confirm the wording of "one like a son of man" coming with the clouds of heaven (though the Old Greek translation has a famous prepositional variant "as the Ancient of Days" in one manuscript family).',
    whatItMeans:
      'Qumran’s Daniel fragments anchor the Aramaic title Jesus used most often for himself—showing it circulated in Judea long before the New Testament.',
    witnessesCompared: [
      '4QDanᵃ (c. 50 BCE)',
      'Chester Beatty Papyrus IX–X (c. 200 CE)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'habakkuk:2:4': {
    headline: '“His Faithfulness” vs. “My Faithfulness” in 1QpHab',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex fol. 316v, the final word of Habakkuk 2:4 ends with a third-person suffix: "באמונתו" ("by his faithfulness / faith"). In the Qumran Habakkuk Pesher (1QpHab, Col. VIII), the commentator quotes the verse and applies it directly to loyalty toward the Teacher of Righteousness.',
    textualInsight:
      'Leningrad and 1QpHab both read "by his faith(fulness)" (Hebrew emunato), whereas the Septuagint reads "by my faithfulness" (ἐκ πίστεώς μου—swapping final waw ו for yod י), and Paul in Romans 1:17 and Galatians 3:11 quotes it without any pronoun ("the righteous shall live by faith") to highlight trust in God’s promise.',
    whatItMeans:
      'Comparing 1QpHab, Leningrad, and Paul shows how one rich Hebrew word (emunah—"steadfast trust / faithfulness") bridged Qumran commentary and the heart of the New Testament gospel.',
    witnessesCompared: [
      'Habakkuk Pesher 1QpHab (c. 25 BCE)',
      'Septuagint (Codex Vaticanus)',
      'Leningrad Codex (1008 CE)',
    ],
  },
  'malachi:4:2': {
    headline: 'Hebrew Chapter 3:20 & Masoretic End-of-Scroll Lists',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Look at Leningrad Codex fol. 326r: you’ll see the final verses of Malachi (labeled 3:19–24 in Hebrew Bibles, which English Bibles number as 4:1–6!), immediately followed by tidy Masoretic statistical lists counting the verses and midpoint of the Twelve Prophets.',
    textualInsight:
      'The wording of Malachi 4:2 ("the sun of righteousness shall rise with healing in its wings") is stable across Qumran fragments (4QXIIᵃ, 4QXIIᶜ), the Septuagint, and Leningrad Codex. Only the chapter boundary differs—Medieval Latin chapter divisions split off the last six verses as "Chapter 4," whereas Hebrew manuscripts keep them inside Chapter 3.',
    whatItMeans:
      'Chapter and verse numbers are helpful later bookmarks added over a millennium after the Bible was written—not part of the original ink on the scroll.',
    witnessesCompared: ['4QXIIᵃ (c. 150 BCE)', 'Leningrad Codex fol. 326r (1008 CE)', 'Septuagint'],
  },

  // =========================================================================
  // ADDITIONAL ICONIC OLD TESTAMENT ENTRIES
  // =========================================================================
  'joshua:8:30': {
    headline: '4QJoshᵃ Moves the Altar Scene Four Chapters Earlier',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Joshua 8:30 ("Then Joshua built an altar on Mount Ebal") stands right after the defeat of Ai, whereas our oldest witness, 4QJoshᵃ (c. 100 BCE), places this exact ceremony immediately after Joshua 4:18—as soon as Israel crosses the Jordan.',
    textualInsight:
      'Notice how three ancient traditions place this passage in three different spots: 4QJoshᵃ puts it before chapter 5, the Masoretic Text puts it after 8:29, and the Septuagint puts it after 9:2. All three preserve the same covenant-renewal ceremony, arranged differently by ancient editors.',
    whatItMeans:
      '4QJoshᵃ gives us a rare glimpse of how ancient scrolls occasionally arranged an intact historical episode at a different narrative seam.',
    witnessesCompared: ['4QJoshᵃ (c. 100 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  'judges:6:7': {
    headline: '4QJudgᵃ Skips Verses 7–10 Directly to Gideon’s Call',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Judges 6:7–10 records an unnamed prophet warning Israel before the angel meets Gideon in v. 11. In Cave 4 scroll 4QJudgᵃ (c. 50 BCE), the text jumps straight from verse 6 to verse 11 without vv. 7–10.',
    textualInsight:
      'Scholars debate whether 4QJudgᵃ preserves an earlier, shorter edition of the Gideon story before a later editorial speech was woven in, or whether a Qumran scribe’s eye skipped cleanly over a paragraph break. Either way, the surrounding verses match word for word.',
    whatItMeans:
      'Tiny Qumran fragments like 4QJudgᵃ help historians trace how Israel’s historical books were compiled and preserved.',
    witnessesCompared: ['4QJudgᵃ (c. 50 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  '1-samuel:11:1': {
    headline: '4QSamᵃ Restores the Missing Opening Paragraph of Chapter 11',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Nahash the Ammonite appears abruptly at 1 Samuel 11:1 without explanation. Ancient Dead Sea Scroll 4QSamᵃ (and the historian Josephus) preserve an entire four-sentence prologue explaining how Nahash had already gouged out the right eyes of Gilead’s neighbors before reaching Jabesh-gilead.',
    textualInsight:
      'Without 4QSamᵃ, Nahash’s demand in 11:2 ("gouge out all your right eyes") sounds sudden and unexplained. The Cave 4 Samuel scroll supplies the exact backstory lost during early Hebrew copying—showing why Nahash had spared no one except the 7,000 fugitives who fled into Jabesh-gilead.',
    whatItMeans:
      'Several modern translations (like NRSV and CSB, plus ESV footnotes) include this recovered Qumran paragraph so readers can follow the narrative smoothly.',
    witnessesCompared: ['4QSamᵃ (c. 50 BCE)', 'Josephus (Antiquities 6.68–71)', 'Leningrad Codex (1008 CE)'],
  },
  '2-samuel:24:13': {
    headline: 'Seven Years of Famine or Three? 4QSamᵃ Matches Chronicles',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Gad offers David "seven years of famine" (2 Sam 24:13), whereas the parallel story in 1 Chronicles 21:12 says "three years of famine." Both 4QSamᵃ and the Septuagint read "three years" right here in 2 Samuel!',
    textualInsight:
      'A symmetrical "three years / three months / three days" pattern fits the parallel passage in 1 Chronicles 21:12, and 4QSamᵃ proves that "three years" stood in an early Hebrew copy of Samuel—meaning the number "seven" in later Masoretic Samuel likely crept in by scribal error.',
    whatItMeans:
      'Here the Dead Sea Scrolls and Septuagint resolve an apparent contradiction between Samuel and Chronicles, leading the ESV and several modern Bibles to adopt "three years" directly.',
    witnessesCompared: ['4QSamᵃ (c. 50 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  'job:13:15': {
    headline: '“I Have No Hope” vs. “I Will Hope in Him” (Kethib/Qere)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, the written consonants of Job 13:15 spell "לא" (lo, "not"—"Though he slay me, I have no hope"), while the tiny Masoretic margin note (Qere) directs the reader to pronounce the identical-sounding "לו" ("in him"—"yet I will hope in him").',
    textualInsight:
      'In Hebrew, לא ("not") and לו ("in/for him") sound completely identical and differ by a single letter (aleph vs. waw). The Masoretes preserved the stark written text (Kethib) while recording the traditional hopeful reading (Qere) in the margin—a classic dual preservation.',
    whatItMeans:
      'Whether Job expresses defiant despair or stubborn trust, both possibilities come directly from Jewish scribes preserving two ancient ways of hearing the same line.',
    witnessesCompared: ['Leningrad Codex Kethib/Qere (1008 CE)', 'Septuagint', 'Syriac Peshitta'],
  },
  'psalms:110:3': {
    headline: '“Holy Mountains” vs. “Holy Garments” (Dalet vs. Resh)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, spot the look-alike Hebrew letters dalet (ד) and resh (ר) in "בהדרי־קדש" ("in holy splendors/garments") vs. "בהררי־קדש" ("on the mountains of holiness")—differing only by a tiny corner overhang.',
    textualInsight:
      'Some Hebrew manuscripts, Symmachus, and Jerome read "splendors/garments of holiness" (בהדרי), while the main Masoretic line reads "holy mountains" (בהררי), and the Septuagint renders the second half of the verse "from the womb before the morning star I begot you."',
    whatItMeans:
      'Observing how close dalet (ד) and resh (ר) sit in square Hebrew script lets you see firsthand why careful editors compare multiple manuscript families.',
    witnessesCompared: ['Leningrad Codex (1008 CE)', 'Septuagint (Codex Vaticanus)', 'Other Hebrew MSS'],
  },
  'isaiah:21:8': {
    headline: '1QIsaᵃ Fixes “Lion” to “Lookout” (הרא vs. אריה)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In 1QIsaᵃ Col. 17 (c. 125 BCE), the watchman on the tower is called "הרא" ("he who saw / the lookout"), whereas Leningrad Codex reads "אריה" ("a lion")—a two-letter shuffle that baffled ancient readers.',
    textualInsight:
      'In Leningrad’s Masoretic text, Isaiah 21:8 awkwardly reads "And a lion cried out: Upon the watchtower I stand..."—a strange animal on a military tower! 1QIsaᵃ and the Syriac Peshitta preserve "the lookout / seer" (הרא), which fits the watchman context seamlessly.',
    whatItMeans:
      'Modern translations (ESV, NIV, NRSV, CSB) follow 1QIsaᵃ here and translate "Then he who saw [or the lookout] cried out," crediting the Dead Sea Scrolls in the margin.',
    witnessesCompared: ['Great Isaiah Scroll 1QIsaᵃ Col. 17 (c. 125 BCE)', 'Syriac Peshitta', 'Leningrad Codex (1008 CE)'],
  },
  'isaiah:45:2': {
    headline: 'Dalet vs. Resh: “Swelling Places” vs. “Mountains”',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Compare 1QIsaᵃ Col. 38 with Leningrad Codex: 1QIsaᵃ reads "והררים" ("and mountains / high places," with two resh letters רר), while Leningrad reads "והדורים" ("swelling/crooked places," with a dalet ד)—again differing by one tiny corner stroke.',
    textualInsight:
      'The Masoretic word hadurim appears nowhere else in the Bible, whereas "mountains" (hararim) in 1QIsaᵃ and the Septuagint makes clear poetic sense ("I will go before you and level the mountains").',
    whatItMeans:
      'Seeing 1QIsaᵃ and the Septuagint agree on "mountains" gives modern translators solid ancient backing to render Cyrus’s road-clearing promise clearly.',
    witnessesCompared: ['1QIsaᵃ Col. 38 (c. 125 BCE)', 'Septuagint', 'Leningrad Codex (1008 CE)'],
  },
  'isaiah:49:24': {
    headline: '“Captives of a Tyrant” Restored by 1QIsaᵃ',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In 1QIsaᵃ Col. 41, look for "עריץ" ("tyrant / ruthless one"), matching verse 25 right below it—whereas Leningrad Codex reads "צדיק" ("a righteous man"), creating a puzzle against the next verse.',
    textualInsight:
      'Isaiah 49:24 asks, "Can the prey be taken from the mighty, or the captives of a [righteous one / tyrant] be rescued?" Verse 25 immediately answers using the word "tyrant" (עריץ). 1QIsaᵃ, Syriac, and the Vulgate preserve "tyrant" in v. 24 too, matching the poetic parallelism.',
    whatItMeans:
      'The ESV and most modern translations adopt 1QIsaᵃ’s "tyrant" directly so the two-line Hebrew poem keeps its natural symmetry.',
    witnessesCompared: ['1QIsaᵃ Col. 41 (c. 125 BCE)', 'Syriac Peshitta', 'Leningrad Codex (1008 CE)'],
  },
  'jeremiah:10:11': {
    headline: 'An Aramaic Polemic Embedded in a Hebrew Scroll',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'In Leningrad Codex, Jeremiah 10:11 looks like ordinary Hebrew script—yet its language switches mid-chapter into Imperial Aramaic ("The gods who did not make the heavens and the earth shall perish..."), confirmed in 4QJerᵇ (c. 175 BCE).',
    textualInsight:
      'Jeremiah 10:11 is the only verse in Jeremiah written in Aramaic—the international language of Babylon—giving exiles a ready-made answer to speak to their Babylonian neighbors. Notably, Cave 4 fragment 4QJerᵇ confirms that the shorter edition of Jeremiah (matching the Septuagint, lacking vv. 6–8 and 10) already contained this Aramaic verse.',
    whatItMeans:
      'Ancient Judean scrolls preserved the exact multilingual switch so exiles could answer idolatry in the empire’s own tongue.',
    witnessesCompared: ['4QJerᵇ (c. 175 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  'jeremiah:33:14': {
    headline: 'The Longest Missing Passage in Greek Jeremiah (vv. 14–26)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Jeremiah 33:14–26 promises a "righteous Branch" from David’s line and an unbreakable covenant—yet all thirteen verses are completely absent from the Septuagint (Codex Vaticanus & Alexandrinus).',
    textualInsight:
      'The omission of 33:14–26 is the longest continuous gap between Greek and Hebrew Jeremiah. Most scholars believe the Septuagint was translated from an earlier, shorter Hebrew edition of Jeremiah before these verses (echoing ch. 23:5–6) were joined to chapter 33 in the fuller edition preserved by the Masoretes.',
    whatItMeans:
      'This comparison reveals how prophetic scrolls were thoughtfully edited and preserved across two distinct ancient Jewish communities.',
    witnessesCompared: ['Leningrad Codex (1008 CE)', 'Septuagint (Codex Vaticanus)'],
  },
  'ezekiel:36:25': {
    headline: 'Papyrus 967 Skips 36:23b–38 & Reorders Dry Bones',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Ezekiel 36:25–26 ("I will sprinkle clean water on you... and give you a new heart") leads directly into the Valley of Dry Bones. In Chester Beatty Papyrus IX–X (c. 200 CE), verses 23b–38 are missing altogether—perhaps via an accidental page-flip or an earlier Greek edition.',
    textualInsight:
      'Because every major Hebrew manuscript and the rest of the Greek tradition contain 36:23b–38, most textual critics view Papyrus 967’s gap as a mechanical parablepsis (eye-skip) in an early Greek ancestor where chs. 38–39 also sat before ch. 37.',
    whatItMeans:
      'Comparing Papyrus 967 with other witnesses shows how scholars distinguish an isolated copyist slip from a widespread reading.',
    witnessesCompared: ['Chester Beatty Papyrus IX–X (c. 200 CE)', 'Codex Vaticanus', 'Leningrad Codex (1008 CE)'],
  },
  'amos:9:12': {
    headline: '“Remnant of Edom” vs. “Remnant of Mankind” in Acts 15',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Amos 9:12 reads "ירשו את שארית אדום" ("they may possess the remnant of Edom"). Swap one Hebrew letter (w-to-d) and add vowels differently, and you get the Septuagint reading "that the remnant of mankind [אדם, Adam] may seek [ידרשו] the Lord"—which James quotes in Acts 15:17!',
    textualInsight:
      'In unpointed Hebrew, "Edom" (אדום) and "mankind/Adam" (אדם) share the exact same three base consonants, and "possess" (ירשו) differs by a single letter from "seek" (ידרשו). Early Greek translators read those consonants as a universal promise to all nations, and Luke records James citing that exact Greek wording at the Jerusalem Council.',
    whatItMeans:
      'Seeing how close those Hebrew consonants sit explains why the Old Testament in Greek sounded so naturally welcoming to Gentile believers in Acts.',
    witnessesCompared: ['MurXII (c. 125 CE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },
  'malachi:2:16': {
    headline: '4QXIIᵃ vs. Masoretic Text on Divorce',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Leningrad Codex, Malachi 2:16 famously reads "כי שנא שלח" (literally "For he/I hates divorce"). Dead Sea Scroll 4QXIIᵃ (c. 150 BCE) reads "כי אם שנא שלח" ("If you hate [her], send [her] away"), matching the Septuagint’s conditional clause.',
    textualInsight:
      'The Hebrew consonants of Malachi 2:16 are notoriously compressed and ambiguous ("he hates" vs. "I hate" vs. "if one hates"). Modern scholars examine 4QXIIᵃ, the Septuagint, and the Masoretic pointing side by side to weigh whether the verse condemns divorce outright or rebukes careless divorce followed by violence.',
    whatItMeans:
      'That is why careful English Bibles (like ESV) print both options openly in their footnotes—because the ancient Hebrew itself allows more than one grammatical parsing.',
    witnessesCompared: ['4QXIIᵃ (c. 150 BCE)', 'Septuagint (Codex Vaticanus)', 'Leningrad Codex (1008 CE)'],
  },

  // =========================================================================
  // NEW TESTAMENT
  // =========================================================================
  'matthew:6:13': {
    headline: 'The Lord’s Prayer Doxology in Sinaiticus & Vaticanus',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Codex Sinaiticus fol. 202v and Codex Vaticanus p. 1241 right above: both 4th-century manuscripts end the Lord’s Prayer cleanly at "deliver us from evil" (ΑΠΟ ΤΟΥ ΠΟΝΗΡΟΥ)—with NO "For yours is the kingdom and the power and the glory, forever. Amen."',
    textualInsight:
      'Early papyri, Sinaiticus, Vaticanus, Codex Bezae, the Latin Vulgate, and early church commentaries (Tertullian, Origen, Cyprian) all end Matthew 6:13 at "evil." As Christians prayed the Lord’s Prayer in worship—echoing David’s blessing in 1 Chronicles 29:11—scribes gradually added the closing doxology into later Byzantine manuscripts.',
    whatItMeans:
      'Modern translations omit the doxology from the main text (or place it in footnotes) to reflect Matthew’s original wording, while churches still cherish praying those historic closing words together.',
    witnessesCompared: [
      'Codex Vaticanus (c. 325–350 CE)',
      'Codex Sinaiticus (c. 350 CE)',
      'Codex Bezae (c. 400 CE)',
    ],
  },
  'matthew:17:21': {
    headline: 'A Verse Borrowed From Mark 9:29 by Scribal Memory',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Check Codex Sinaiticus and Codex Vaticanus: Matthew 17 jumps straight from verse 20 ("nothing will be impossible for you") to verse 22 ("As they were gathering in Galilee")—verse 21 isn’t there.',
    textualInsight:
      'Verse 21 ("But this kind never comes out except by prayer and fasting") is absent from Sinaiticus (original hand), Vaticanus, and early Egyptian and Syriac witnesses. Copyists who knew Mark’s parallel story (Mark 9:29) almost certainly wrote that memorable sentence in Matthew’s margin, and later scribes pulled it into the text.',
    whatItMeans:
      'Removing v. 21 from the main text of Matthew doesn’t remove Jesus’ teaching from the Bible—it remains right where it belongs in Mark 9:29!',
    witnessesCompared: ['Codex Vaticanus (c. 325–350 CE)', 'Codex Sinaiticus* (c. 350 CE)', 'Codex Bezae'],
  },
  'matthew:27:49': {
    headline: 'Even Vaticanus & Sinaiticus Have a Harmonized Addition',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Surprisingly, inside Codex Vaticanus and Codex Sinaiticus at Matthew 27:49, the scribes inserted a sentence saying "And another took a spear and pierced his side, and out came water and blood"—before Jesus died!',
    textualInsight:
      'That sentence comes from John 19:34 (where the piercing happens AFTER Jesus’ death). Even though our two greatest 4th-century uncials share this early harmonization, Codex Alexandrinus, Bezae, and most witnesses omit it—proving that textual critics weigh EVERY manuscript critically rather than blindly following any single codex.',
    whatItMeans:
      'No single ancient manuscript is infallible; comparing hundreds of copies across regions catches even early harmonizations made by well-meaning scribes.',
    witnessesCompared: ['Codex Vaticanus', 'Codex Sinaiticus', 'Codex Alexandrinus', 'Codex Bezae'],
  },
  'mark:1:1': {
    headline: 'Missing “Son of God” Across Sacred Contractions (Nomina Sacra)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Codex Vaticanus p. 1277 vs. Codex Sinaiticus fol. 217v: in unbroken ALL-CAPS scriptio continua, Vaticanus reads six sacred contractions with overbars ("ΙΥ ΧΥ ΥΥ ΘΥ"—Jesus Christ, Son of God), whereas Sinaiticus’s first scribe wrote only "ΙΥ ΧΥ" and a corrector squeezed "ΥΥ ΘΥ" above the line!',
    textualInsight:
      'Early Christians abbreviated sacred titles (like ΙΗΣΟΥ ΧΡΙΣΤΟΥ ΥΙΟΥ ΘΕΟΥ → ΙΥ ΧΥ ΥΥ ΘΥ) with matching -ΟΥ endings. A scribe’s eye could easily leap from ΧΥ straight past ΥΥ ΘΥ ("eye-skip" / homoioteleuton), explaining why Sinaiticus’s original hand lacked "Son of God" while Vaticanus and most witnesses preserve it.',
    whatItMeans:
      'Seeing those tiny two-letter overbar abbreviations in Sinaiticus and Vaticanus shows at a glance both how scribes revered Christ’s titles and how a simple eye-skip happened.',
    witnessesCompared: ['Codex Vaticanus p. 1277 (c. 325–350 CE)', 'Codex Sinaiticus fol. 217v (c. 350 CE)'],
  },
  'mark:16:8': {
    headline: 'The Famous Blank Column in Codex Vaticanus',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look right at Codex Vaticanus p. 1303 above! In the middle column, Mark ends abruptly at "ΕΦΟΒΟΥΝΤΟ ΓΑΡ" ("for they were afraid") followed by decorative dots and "ΚΑΤΑ ΜΑΡΚΟΝ"—and the entire third column sits completely BLANK, the only blank column in Vaticanus’s New Testament!',
    textualInsight:
      'Normally, Vaticanus begins the next biblical book at the very top of the very next column (as Codex Sinaiticus fol. 228r does, starting Luke immediately after Mark 16:8). By leaving an entire column blank, Vaticanus’s 4th-century scribe signaled awareness that longer endings existed in some copies while declining to include them.',
    whatItMeans:
      'That empty parchment column is one of the most dramatic visual clues in biblical scholarship—preserving the earliest abrupt ending of Mark’s Gospel right before your eyes.',
    witnessesCompared: ['Codex Vaticanus p. 1303 (c. 325–350 CE)', 'Codex Sinaiticus fol. 228r (c. 350 CE)'],
  },
  'mark:16:9': {
    headline: 'Where Mark 16:9–20 Appears—and Where It Doesn’t',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'On Codex Sinaiticus fol. 228r and Vaticanus p. 1303, Mark finishes cleanly at 16:8 and skips straight to Luke—verses 9–20 are absent. By contrast, Codex Washingtonianus (c. 400 CE) and Codex Alexandrinus include vv. 9–20 (and Washingtonianus even adds a unique paragraph after v. 14!).',
    textualInsight:
      'Mark 16:9–20 is missing from our two oldest complete Gospels (Vaticanus and Sinaiticus), early Syriac and Armenian manuscripts, and early Christian commentators (Clement, Origen, Eusebius). Meanwhile, later 5th-century codices and church fathers like Irenaeus (c. 180 CE) knew the Longer Ending, and one manuscript preserves a shorter two-sentence ending instead.',
    whatItMeans:
      'Bibles place brackets and clear notes around Mark 16:9–20 so every reader knows both that it is absent from our earliest manuscripts and that it has been treasured in church tradition since the second century.',
    witnessesCompared: [
      'Codex Vaticanus (ends at 16:8)',
      'Codex Sinaiticus (ends at 16:8)',
      'Codex Washingtonianus (c. 400 CE)',
      'Codex Alexandrinus (c. 425 CE)',
    ],
  },
  'luke:2:14': {
    headline: '“Peace, Goodwill Toward Men” vs. “Peace Among Those With Whom He Is Pleased”',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look closely at Codex Vaticanus p. 1307 and Codex Sinaiticus fol. 229v: at the very end of the angels’ song, both 4th-century uncials end with an extra final sigma ("ΕΥΔΟΚΙΑΣ" — "of [his] good pleasure"), not "ΕΥΔΟΚΙΑ" ("goodwill").',
    textualInsight:
      'A single final letter sigma (Σ) separates "peace, goodwill toward men" (εὐδοκία, in later Byzantine copies behind the KJV) from "peace among people of his favor / with whom he is pleased" (εὐδοκίας, in Sinaiticus, Vaticanus, Alexandrinus, Bezae, and the Latin Vulgate).',
    whatItMeans:
      'That tiny single-letter ending in our oldest Greek Bibles is why modern translations read "peace among those with whom he is pleased," matching the beloved Latin Gloria in excelsis Deo.',
    witnessesCompared: [
      'Codex Vaticanus p. 1307 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 229v (c. 350 CE)',
      'Codex Alexandrinus',
    ],
  },
  'luke:22:43': {
    headline: 'Sweat Like Drops of Blood: Marked in Sinaiticus, Absent in Vaticanus',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Sinaiticus fol. 244v above, Luke 22:43–44 ("an angel from heaven strengthening him... sweat became like great drops of blood") is present—and notice the ancient marginal dots/marks where later hands debated removing or keeping it! Meanwhile, 𝔓75 and Codex Vaticanus omit vv. 43–44.',
    textualInsight:
      'Early Alexandrian witnesses (𝔓75 c. 200 CE, Vaticanus, Alexandrinus) lack the strengthening angel and bloody sweat in Gethsemane, yet second-century writers Justin Martyr (c. 155 CE) and Irenaeus (c. 180 CE) already quote them. Some scholars think orthodox scribes omitted vv. 43–44 because an angel strengthening Jesus felt unsettling; others think they entered Luke early from oral tradition.',
    whatItMeans:
      'Because the evidence is finely balanced and remarkably early, critical editions place Luke 22:43–44 in double brackets while modern Bibles keep them in the text with an honest footnote.',
    witnessesCompared: [
      'Papyrus 𝔓75 (c. 200 CE)',
      'Codex Vaticanus (omits)',
      'Codex Sinaiticus fol. 244v (includes)',
      'Codex Bezae',
    ],
  },
  'luke:23:34': {
    headline: '“Father, Forgive Them”: Absent in 𝔓75 & Vaticanus, Present in Sinaiticus',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Compare Codex Vaticanus p. 1347 (which skips straight from "they crucified him" to "and they cast lots") with Codex Sinaiticus fol. 245v right above, which preserves Jesus’ prayer "ΠΡ ΑΦΕΣ ΑΥΤΟΙΣ..." ("Father, forgive them, for they know not what they do")—using the sacred contraction ΠΡ for "Father"!',
    textualInsight:
      'Jesus’ prayer from the cross is absent from Papyrus 𝔓75 (c. 200 CE), Vaticanus (B), and Codex Bezae (D*), yet present in original Sinaiticus, Codex Ephraemi, Old Latin, and early Syriac, and already echoed by Hegesippus and Irenaeus in the second century. Many scholars suspect early anti-Judaic scribes omitted it; others view it as an early oral addition.',
    whatItMeans:
      'Seeing Vaticanus and Sinaiticus disagree side-by-side explains why critical editions double-bracket the sentence while English Bibles retain it with a clear marginal note.',
    witnessesCompared: [
      'Papyrus 𝔓75 (c. 200 CE)',
      'Codex Vaticanus p. 1347 (omits)',
      'Codex Sinaiticus fol. 245v (includes)',
    ],
  },
  'john:1:1': {
    headline: 'Scriptio Continua & Nomina Sacra Across Three Centuries',
    variantType: 'observable-comparison',
    whatToObserveInImages:
      'Swipe across 𝔓66 (c. 200 CE), Codex Vaticanus p. 1349, Codex Sinaiticus fol. 247r, and Codex Bezae above: every witness writes unbroken uppercase Greek with NO spaces between words (ΕΝΑΡΧΗΗΝΟΛΟΓΟΣ), and contracts "God" to the two-letter nomen sacrum "ΘΣ" / "ΘΝ" with an overbar!',
    textualInsight:
      'Despite spanning Egypt and the wider Mediterranean from around 200 CE to 400 CE, 𝔓66, 𝔓75, Vaticanus, Sinaiticus, and Bezae agree word for word on the opening proclamation of John’s Gospel: "In the beginning was the Word, and the Word was with God, and the Word was God."',
    whatItMeans:
      'Swiping through four ancient photographs of John 1:1 lets you see with your own eyes how remarkably stable the opening of John’s Gospel is—and how early scribes visually honored "God" with sacred contractions.',
    witnessesCompared: [
      'Papyrus 𝔓66 (c. 200 CE)',
      'Codex Vaticanus p. 1349 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 247r (c. 350 CE)',
      'Codex Bezae (c. 400 CE)',
    ],
  },
  'john:1:18': {
    headline: '“The Only God” (ΘΣ) vs. “The Only Son” (ΥΣ)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Codex Vaticanus p. 1350 and Codex Sinaiticus fol. 247r above: both 4th-century uncials contract "God" into the two-letter nomen sacrum "ΘΣ" inside "ΜΟΝΟΓΕΝΗΣ ΘΣ" ("the only God"), differing by just one letter from "ΥΣ" ("Son") in later manuscripts.',
    textualInsight:
      'Our earliest Alexandrian witnesses (𝔓66, 𝔓75, Sinaiticus*, Vaticanus, Ephraemi*) read μονογενὴς θεός ("the only/unique God, who is at the Father’s side"), whereas Codex Alexandrinus and the vast majority of later Byzantine manuscripts read ὁ μονογενὴς υἱός ("the only Son"—matching John 3:16). Because ΘΣ and ΥΣ looked so similar as two-letter contractions, scribes could easily assimilate the rarer "only God" to the familiar "only Son."',
    whatItMeans:
      'The earliest Greek copies preserve one of the boldest statements of Jesus’ deity in the New Testament—which is why modern translations read "the only God" (or "God the one and only") and note "only Son" in the margin.',
    witnessesCompared: [
      'Papyrus 𝔓66 & 𝔓75 (c. 200 CE)',
      'Codex Vaticanus p. 1350 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 247r (c. 350 CE)',
      'Codex Alexandrinus (c. 425 CE)',
    ],
  },
  'john:3:16': {
    headline: 'Unbroken Stability on the Gospel’s Most Quoted Verse',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'In Codex Vaticanus p. 1352 and Codex Sinaiticus fol. 248r, notice the clean three- and four-column uncial prose with sacred contractions ("ΘΣ" for God, "ΥΝ" for Son) and zero marginal correction marks—both manuscripts agree down to the letter.',
    textualInsight:
      'John 3:16 is preserved in 𝔓66 (c. 200 CE), 𝔓75 (c. 200 CE), Sinaiticus, Vaticanus, Alexandrinus, and thousands of later copies with virtually no meaningful textual variation (only minor spelling or article details in late manuscripts). The Greek word monogenēs ("one and only / unique") is identical across every early witness.',
    whatItMeans:
      'The single most famous verse in the New Testament has zero contested words—standing rock-solid from second-century Egyptian papyrus to every translation today.',
    witnessesCompared: ['Papyrus 𝔓66 & 𝔓75 (c. 200 CE)', 'Codex Vaticanus p. 1352', 'Codex Sinaiticus fol. 248r'],
  },
  'john:5:4': {
    headline: 'The Angel Stirring the Pool: Absent From Earliest Copies',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Sinaiticus and Codex Vaticanus (as well as 𝔓66 and 𝔓75), John 5 jumps straight from the sick crowd in v. 3a ("waiting for the moving of the water" is also absent in B/𝔓66/𝔓75) right to the paralyzed man in v. 5—verse 4 isn’t there.',
    textualInsight:
      'Verse 4 explains the local belief that an angel stirred the Pool of Bethesda and healed the first person in. Because it is absent from 𝔓66, 𝔓75, Sinaiticus, Vaticanus, and Codex Bezae (and shows an unusually high concentration of non-Johannine words), scholars agree it began as an explanatory marginal note on why the invalid needed someone to put him in the water (v. 7).',
    whatItMeans:
      'Skipping verse 4 in modern translations leaves the numbering jump (v. 3 → v. 5) visible so readers immediately see where a helpful ancient footnote once entered the text.',
    witnessesCompared: ['Papyrus 𝔓66 & 𝔓75 (c. 200 CE)', 'Codex Vaticanus', 'Codex Sinaiticus', 'Codex Alexandrinus'],
  },
  'john:7:53': {
    headline: 'The Woman Caught in Adultery: Absent Before Codex Bezae',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Sinaiticus and Codex Vaticanus, John 7:52 ("No prophet arises from Galilee") is followed on the very next line by John 8:12 ("Again Jesus spoke to them, saying, ‘I am the light of the world’")—there is no 7:53–8:11 anywhere in the column.',
    textualInsight:
      'John 7:53–8:11 (the Pericope Adulterae) is missing from our oldest papyri (𝔓66, 𝔓75), Sinaiticus, Vaticanus, Alexandrinus, Ephraemi, Washingtonianus, and early Greek fathers. It first appears in Codex Bezae (c. 400 CE) and later medieval copies—some of which mark it with asterisks/obeli, place it at the end of John, or even insert it after Luke 21:38!',
    whatItMeans:
      'Most scholars believe this deeply compassionate story of Jesus is an authentic early oral memory about him, preserved by church tradition even though it wasn’t originally part of John’s written scroll.',
    witnessesCompared: [
      'Papyrus 𝔓66 & 𝔓75 (omits)',
      'Codex Vaticanus & Sinaiticus (omit)',
      'Codex Bezae (c. 400 CE, includes)',
    ],
  },
  'john:8:1': {
    headline: 'A Floating Story in Ancient Gospel Manuscripts',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at the gap in Codex Sinaiticus and Codex Vaticanus: neither 4th-century codex contains John 8:1–11 ("Jesus went to the Mount of Olives... Let him who is without sin...").',
    textualInsight:
      'When scribes finally added John 7:53–8:11 into manuscripts from the 5th century onward, its wording varied more wildly than almost any other paragraph in the Gospels, and one medieval manuscript family placed it in Luke instead of John. Both facts are classic hallmarks of an independent story later inserted into John’s Gospel.',
    whatItMeans:
      'Brackets and notes around 7:53–8:11 let readers treasure Jesus’ mercy ("Neither do I condemn you; go, and from now on sin no more") while understanding its unique manuscript journey.',
    witnessesCompared: [
      'Codex Vaticanus & Sinaiticus (omit)',
      'Codex Bezae (c. 400 CE)',
      'Family 1 & 13 Minuscules',
    ],
  },
  'john:18:31': {
    headline: '𝔓52 Recto: Our Earliest Surviving New Testament Fragment',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Compare credit-card-sized Papyrus 𝔓52 Recto (c. 125 CE) with Codex Vaticanus p. 1377 and Codex Sinaiticus fol. 258v above: on the torn front of the Egyptian papyrus leaf, bold rounded literary letters spell "...ΟΙ ΙΟΥΔΑΙΟΙ ΗΜΕΙΝ ΟΥΚ ΕΞΕΣΤΙΝ ΑΠΟΚΤΕΝΑΙ..." ("The Jews said to him, ‘It is not lawful for us to put anyone to death’").',
    textualInsight:
      'Copied within roughly a generation of John’s lifetime, Rylands Papyrus 𝔓52 proves two huge historical facts at once: John’s Gospel was already circulating in provincial Egypt early in the second century, and Christians were already using the leafed codex (written on BOTH front and back) rather than a scroll! Its surviving letters match Vaticanus and Sinaiticus closely.',
    whatItMeans:
      'Measuring just 3.5 by 2.5 inches, 𝔓52 lets you look directly at the oldest surviving scrap of the New Testament—matching our 4th-century codices word for word.',
    witnessesCompared: [
      'Papyrus 𝔓52 Recto (c. 125 CE)',
      'Codex Vaticanus p. 1377 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 258v (c. 350 CE)',
    ],
  },
  'john:18:37': {
    headline: '𝔓52 Verso: “For This I Was Born” on the Back of the Leaf',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Flip to the back side (Verso) of Papyrus 𝔓52 right above, alongside Vaticanus p. 1377 and Sinaiticus fol. 258v: on the vertical papyrus fibers, spot "ΕΙΣ ΤΟΥΤΟ ΓΕΓΕΝΝΗΜΑΙ" ("For this purpose I was born") and "ΑΛΗΘΕΙΑ" ("truth")—with an unusual double spelling "ΕΙΣ ΤΟΥΤΟΥ" (eis toutou) by the 2nd-century scribe.',
    textualInsight:
      'Because 𝔓52 carries John 18:31–33 on the front and 18:37–38 on the back, we know it came from a bound codex page—and the surviving snippet of v. 37 matches our 4th-century manuscripts except for a slight phonetic spelling slip (extra υ in τουτο) and an abbreviated space count suggesting "into the world" may have been written only once.',
    whatItMeans:
      'Even a tiny 2nd-century provincial papyrus confirms that Jesus’ testimony to the truth before Pilate stood in John’s Gospel from the earliest decades.',
    witnessesCompared: [
      'Papyrus 𝔓52 Verso (c. 125 CE)',
      'Codex Vaticanus p. 1377 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 258v (c. 350 CE)',
    ],
  },
  'acts:8:37': {
    headline: 'The Ethiopian’s Confession: Absent in Vaticanus & Sinaiticus',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Codex Vaticanus and Codex Sinaiticus on Acts 8: both 4th-century codices move directly from v. 36 ("What prevents me from being baptized?") to v. 38 ("And he commanded the chariot to stop")—there is no verse 37.',
    textualInsight:
      'Verse 37 ("And Philip said, ‘If you believe with all your heart, you may.’ And he replied, ‘I believe that Jesus Christ is the Son of God’") is missing from 𝔓45, Vaticanus, Sinaiticus, Alexandrinus, Ephraemi, and the Byzantine majority. It first surfaces in 6th-century Western bilingual manuscripts (like Codex Laudianus) as a liturgical baptismal confession added to explain why Philip baptized him immediately.',
    whatItMeans:
      'Leaving v. 37 in a footnote (as modern translations do) preserves the oldest text of Acts while honoring an early Christian confession that already echoes the faith of the apostles.',
    witnessesCompared: [
      'Papyrus 𝔓45 (c. 250 CE, omits)',
      'Codex Vaticanus & Sinaiticus (omit)',
      'Codex Laudianus (6th c., includes)',
    ],
  },
  'romans:5:1': {
    headline: 'One Greek Vowel: “We Have Peace” vs. “Let Us Have Peace”',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Vaticanus p. 1449 and Codex Sinaiticus fol. 262v above, notice the omega (Ω) instead of omicron (Ο) in "ΕΙΡΗΝΗΝ ΕΧΩΜΕΝ" ("let us have peace")—two Greek O-letters that sounded virtually identical when read aloud in the Roman world.',
    textualInsight:
      'Even though Sinaiticus*, Vaticanus*, Alexandrinus, Ephraemi, and Bezae all write the long O (ἔχωμεν, "let us have peace"), Paul is summarizing a settled reality ("Therefore, since we have been justified by faith, we have [ἔχομεν] peace with God"). Because Greek long-O and short-O merged in pronunciation, scribes copying by ear easily wrote the exhortation instead of the statement.',
    whatItMeans:
      'This is a textbook example where internal context and Paul’s logic lead modern translations to prefer "we have peace" while transparently footnoting the 4th-century uncial spelling.',
    witnessesCompared: [
      'Codex Vaticanus p. 1449 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 262v (c. 350 CE)',
      'Codex Bezae (c. 400 CE)',
    ],
  },
  'romans:8:1': {
    headline: '“No Condemnation”: Later Tail Clause Borrowed From v. 4',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Vaticanus p. 1452 and Codex Sinaiticus fol. 263v, Romans 8:1 ends crisply at "those who are in Christ Jesus" (ΤΟΙΣ ΕΝ ΧΩ ΙΥ)—notice the sacred contractions ΧΩ ΙΥ with overbars, and NO extra tail clause after them.',
    textualInsight:
      'Later Byzantine manuscripts (and the KJV) attach "who walk not according to the flesh, but according to the Spirit" at the end of Romans 8:1. Yet our earliest witnesses (Sinaiticus*, Vaticanus, Bezae*, Claromontanus*, Coptic) omit it—showing a scribe accidentally echoed verse 4 right into verse 1.',
    whatItMeans:
      'Reading Paul’s original shorter ending highlights the unconditional clarity of his opening declaration: there is now no condemnation for those who are in Christ Jesus.',
    witnessesCompared: [
      'Codex Vaticanus p. 1452 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 263v (c. 350 CE)',
      'Byzantine Majority Text',
    ],
  },
  'romans:8:28': {
    headline: 'Does “All Things Work Together” or Does “God Work All Things”?',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Compare Codex Vaticanus p. 1453 (which includes the sacred contraction "Ο ΘΣ"—"God"—after "works together") with Codex Sinaiticus fol. 264r (which omits "God" here, reading simply "all things work together for good").',
    textualInsight:
      'In Greek, the verb συνεργεῖ ("works together") can have either "all things" or "God" as its subject. Papyrus 𝔓46 (c. 200 CE), Vaticanus, and Alexandrinus explicitly include "God" (ὁ θεός)—"God works all things together for good"—while Sinaiticus and later manuscripts omit "God," yielding the classic "all things work together."',
    whatItMeans:
      'Both readings proclaim God’s providence; modern translations like ESV and NIV note the 𝔓46/Vaticanus reading ("God works all things...") right in their footnotes.',
    witnessesCompared: [
      'Papyrus 𝔓46 (c. 200 CE)',
      'Codex Vaticanus p. 1453 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 264r (c. 350 CE)',
    ],
  },
  '1-corinthians:13:3': {
    headline: '“To Be Burned” vs. “That I May Boast” (Θ vs. Χ)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at the bottom of the middle column in Codex Vaticanus p. 1472 right above: in clear uncials it reads "ΙΝΑ ΚΑΥΧΗΣΩΜΑΙ" ("so that I may boast") with a kappa-upsilon-chi (Χ)—NOT the later "ΚΑΥΘΗΣΩΜΑΙ" ("to be burned") with a theta (Θ).',
    textualInsight:
      'Only a single letter separates Paul’s two possible endings: καυχήσωμαι ("that I may boast," attested by 𝔓46 c. 200 CE, Sinaiticus, Vaticanus, and 1739) versus καυθήσωμαι ("to be burned," in Ephraemi, Claromontanus, and Byzantine copies). Later scribes living after martyrdoms or unfamiliar with Paul’s link to boasting (1 Cor 1:31; 9:15) probably changed Χ to Θ.',
    whatItMeans:
      'Critical editions like NA28 print "that I may boast," while English Bibles either adopt "boast" (CSB/NRSV) or keep traditional "to be burned" with a footnote (ESV).',
    witnessesCompared: [
      'Papyrus 𝔓46 (c. 200 CE)',
      'Codex Vaticanus p. 1472 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 272r (c. 350 CE)',
      'Codex Ephraemi (c. 450 CE)',
    ],
  },
  'ephesians:1:1': {
    headline: 'Blank Address? “In Ephesus” Omitted in Earliest Copies',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Check Codex Vaticanus p. 1493 and Codex Sinaiticus fol. 280v above: in the very first line of the letter, both original hands read "ΤΟΙΣ ΑΓΙΟΙΣ ΤΟΙΣ ΟΥΣΙΝ ΚΑΙ ΠΙΣΤΟΙΣ" ("to the saints who are [ ___ ] and faithful"), leaving out "in Ephesus" (ΕΝ ΕΦΕΣΩ)—which later correctors squeezed into the margin!',
    textualInsight:
      'Papyrus 𝔓46 (c. 200 CE), Sinaiticus*, and Vaticanus* all omit "in Ephesus," creating a grammatical gap right where a city name belongs ("who are ___ and faithful"). That astonishing detail supports the scholarly insight that Ephesians originally circulated as an encyclical letter among Asian churches, with messengers reading each congregation’s name aloud.',
    whatItMeans:
      'Seeing the gap in 𝔓46, Vaticanus, and Sinaiticus helps explain why Paul writes to believers whose faces he hadn’t all met personally—the letter was written for wide sharing across churches.',
    witnessesCompared: [
      'Papyrus 𝔓46 (c. 200 CE)',
      'Codex Vaticanus p. 1493* (c. 325–350 CE)',
      'Codex Sinaiticus fol. 280v* (c. 350 CE)',
    ],
  },
  '1-timothy:3:16': {
    headline: 'Watch a Later Scribe Change “He Who” (ΟΣ) Into “God” (ΘΣ)',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Zoom in on the Codex Sinaiticus fol. 294v close-up right above! On line 3, you can literally SEE the original 4th-century scribe’s letters "ΟΣ" ("He who was manifested in the flesh")—and a tiny medieval corrector’s curved line inside the Ο plus a bar above to turn ΟΣ into "ΘΣ" ("God")!',
    textualInsight:
      'Because Codex Vaticanus lost its final pages after Hebrews 9:14 and 𝔓46 lacks the Pastorals, Sinaiticus, Alexandrinus, and Ephraemi are crucial here: all three originally wrote ΟΣ ("He who"—matching early hymnic relative clauses like Col 1:15). Only centuries later did scribes add the two strokes turning ΟΣ into the sacred contraction ΘΣ ("God").',
    whatItMeans:
      'The verse still celebrates Christ’s incarnation from start to finish ("manifested in the flesh, vindicated by the Spirit..."), and Sinaiticus lets you watch the exact ink stroke where a later corrector altered a single letter.',
    witnessesCompared: [
      'Codex Sinaiticus fol. 294v* (c. 350 CE)',
      'Codex Alexandrinus* (c. 425 CE)',
      'Codex Ephraemi* (c. 450 CE)',
    ],
  },
  'hebrews:2:9': {
    headline: '“By the Grace of God” vs. “Apart From God”',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Vaticanus p. 1513 and Codex Sinaiticus fol. 289r above, both manuscripts clearly read "ΧΑΡΙΤΙ ΘΥ" ("by the grace of God") with the sacred contraction ΘΥ—unlike a few rare witnesses and patristic quotes that read "ΧΩΡΙΣ ΘΥ" ("apart from God").',
    textualInsight:
      'In Greek, χάριτι θεοῦ ("by the grace of God," supported by 𝔓46, Sinaiticus, Vaticanus, Alexandrinus, and Bezae) differs by just a few letters from χωρὶς θεοῦ ("apart from God," attested in two Greek minuscules and quoted by Origen, Jerome, and Syriac writers). Some scholars suspect a marginal gloss on 1 Cor 15:27 ("everything subjected except God") crept in, or vice versa.',
    whatItMeans:
      'Virtually all modern Bibles print "by the grace of God" backed by our oldest papyrus and uncials, while noting the striking "apart from God" variant (echoing Christ’s cry of forsakenness) in the footnote.',
    witnessesCompared: [
      'Papyrus 𝔓46 (c. 200 CE)',
      'Codex Vaticanus p. 1513 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 289r (c. 350 CE)',
    ],
  },
  '1-john:5:7': {
    headline: 'The Comma Johanneum: Absent From Every Early Greek Codex',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Codex Vaticanus p. 1441 and Codex Sinaiticus fol. 324r above: both 4th-century manuscripts read simply "there are three that testify: the Spirit and the water and the blood"—with NO mention of "the Father, the Word, and the Holy Spirit" in heaven.',
    textualInsight:
      'The Trinitarian expansion known as the Comma Johanneum ("in heaven: the Father, the Word, and the Holy Spirit, and these three are one") is completely absent from EVERY Greek manuscript before the 14th century, every early version (Syriac, Coptic, Armenian), and even early Latin copies like Codex Amiatinus. It began as an allegorical Latin margin comment in North Africa/Spain and entered Erasmus’s 3rd Greek edition (1522) under pressure.',
    whatItMeans:
      'Omitting this late Latin gloss keeps 1 John 5:7–8 faithful to the apostle’s original wording—while the Trinity remains firmly anchored across Matthew 28:19, 2 Corinthians 13:14, and John 1.',
    witnessesCompared: [
      'Codex Vaticanus p. 1441 (c. 325–350 CE)',
      'Codex Sinaiticus fol. 324r (c. 350 CE)',
      'Codex Amiatinus (c. 700 CE)',
    ],
  },
  'revelation:13:18': {
    headline: '666 vs. 616: Papyrus 𝔓115 Shows the Rare 616 Variant',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Compare all three photographs right above! On Papyrus 𝔓115 Plate 3v (c. 275 CE), spot the three Greek numeral letters "ΧΙΣ" (616); on Papyrus 𝔓47 fol. 7r (c. 275 CE), spot "ΧΞϚ" (666); and on Codex Sinaiticus fol. 330r (c. 350 CE), see 666 spelled out in full Greek words ("ΕΞΑΚΟΣΙΟΙ ΕΞΗΚΟΝΤΑ ΕΞ")!',
    textualInsight:
      'Even in the 2nd century, Church Father Irenaeus noted that most good copies read 666 while some read 616. Astonishingly, both numbers point to the same historical solution in Hebrew letter-values (gematria): "Neron Qesar" (Greek-style Nero Caesar) sums to 666, whereas Latin-style "Nero Qesar" (dropping the final n = 50) sums to 616!',
    whatItMeans:
      'Seeing 𝔓115 (616) and 𝔓47 (666) side-by-side from the very same century reveals how early readers adapted a cryptic symbolic number—while modern Bibles keep 666 and footnote 616.',
    witnessesCompared: [
      'Papyrus 𝔓115 (c. 275 CE — reads 616)',
      'Papyrus 𝔓47 (c. 275 CE — reads 666)',
      'Codex Sinaiticus fol. 330r (c. 350 CE — reads 666)',
    ],
  },

  // =========================================================================
  // ADDITIONAL ICONIC NEW TESTAMENT ENTRIES
  // =========================================================================
  'matthew:1:1': {
    headline: 'Papyrus 𝔓1: Two-Letter Sacred Names in a 3rd-Century Opening',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'On Papyrus 𝔓1 (c. 250 CE) above, look along the very first surviving lines for "ΙΥ ΧΥ" (Jesus Christ) written as contracted nomina sacra with horizontal overbars, in unbroken scriptio continua.',
    textualInsight:
      'Discovered at Oxyrhynchus in Egypt, 𝔓1 is our oldest surviving fragment of the Gospel of Matthew (Matt 1:1–9, 12, 14–20). Its text matches Codex Vaticanus closely, confirming that Matthew’s opening genealogy ("The book of the genealogy of Jesus Christ, the son of David, the son of Abraham") stood securely in third-century Egyptian copies.',
    whatItMeans:
      'Opening Matthew on a third-century papyrus sheet connects the very first page of the New Testament directly to early Christian codex craft.',
    witnessesCompared: ['Papyrus 𝔓1 (c. 250 CE)', 'Codex Vaticanus', 'Codex Sinaiticus'],
  },
  'acts:20:28': {
    headline: '“Church of God” vs. “Church of the Lord”',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Compare Codex Sinaiticus and Codex Vaticanus (reading "ΤΗΝ ΕΚΚΛΗΣΙΑΝ ΤΟΥ ΘΥ" — "the church of God" with sacred contraction ΘΥ) against Alexandrinus and Bezae (reading "ΤΟΥ ΚΥ" — "of the Lord").',
    textualInsight:
      'Because "God" (ΘΥ) and "Lord" (ΚΥ) are both two-letter contractions with an overbar, scribes differed over whether Paul called the flock "the church of God, which he obtained with his own blood" (or "the blood of his Own"). Sinaiticus and Vaticanus carry "of God," which modern editions adopt as the tougher, original wording.',
    whatItMeans:
      'Either reading affirms the precious cost of the church’s redemption, and footnotes openly show the early two-letter split between ΘΥ and ΚΥ.',
    witnessesCompared: ['Codex Vaticanus', 'Codex Sinaiticus', 'Codex Alexandrinus', 'Codex Bezae'],
  },
  'romans:16:25': {
    headline: 'Why the Closing Blessing Travels Across Chapters 14, 15 & 16',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Papyrus 𝔓46 (c. 200 CE), Paul’s grand closing doxology ("Now to him who is able to strengthen you...") stands at the end of chapter 15 instead of chapter 16! In Vaticanus and Sinaiticus it sits at 16:25–27, while Byzantine copies put it after 14:23.',
    textualInsight:
      'Notice how Romans 16:25–27 migrates across ancient manuscripts—appearing after 16:23 (𝔓61, Sinaiticus, Vaticanus), after 15:33 (𝔓46), after 14:23 (Byzantine majority), and even in BOTH places in Codex Alexandrinus! Many scholars think an early shorter circular copy of Romans ended at chapter 14 before the full 16-chapter Roman letter circulated.',
    whatItMeans:
      'Seeing the doxology’s travels explains why Minuscule 33 and our oldest papyrus preserve its exact words while placing it at different closing seams.',
    witnessesCompared: ['Papyrus 𝔓46 (c. 200 CE)', 'Codex Vaticanus', 'Codex Alexandrinus', 'Minuscule 33'],
  },
  '1-corinthians:14:34': {
    headline: 'Present in Every Manuscript—Yet Relocated in Western Copies',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'Look at Codex Vaticanus at 1 Corinthians 14:33–34: in the margin beside the verse sits a tiny ancient double-dot (distigme) signaling that a scribe knew of a textual question here—while Western manuscripts (Claromontanus, F, G) move vv. 34–35 down after v. 40!',
    textualInsight:
      'Every surviving Greek manuscript of 1 Corinthians contains vv. 34–35, so there is zero external witness omitting them. However, a small group of Western bilingual manuscripts places them after v. 40, and Vaticanus’s marginal distigme shows early scholars noticed that structural seam.',
    whatItMeans:
      'Ancient marginal dots like Vaticanus’s distigmai act like tiny scholarly bookmarks—revealing that fourth-century readers paid close attention to manuscript differences too.',
    witnessesCompared: ['Papyrus 𝔓46', 'Codex Vaticanus (with distigme)', 'Codex Claromontanus'],
  },
  '1-thessalonians:2:7': {
    headline: '“Gentle” (ἤπιοι) vs. “Little Children” (νήπιοι) by One Letter N',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Vaticanus and Sinaiticus*, the previous word ends in the letter nu ("ΕΓΕΝΗΘΗΜΕΝ") followed immediately by another nu ("ΝΗΠΙΟΙ"—"we became infants/little children among you")—a classic letter-doubling or letter-drop puzzle.',
    textualInsight:
      'In continuous uncial script without spaces (ΕΓΕΝΗΘΗΜΕΝΝΗΠΙΟΙ vs. ΕΓΕΝΗΘΗΜΕΝΗΠΙΟΙ), one letter N could easily be doubled (dittography) or dropped (haplography). Sinaiticus*, Vaticanus, Bezae*, and 𝔓65 read "infants/little children," whereas Alexandrinus and later correctors read "gentle"—which fits the nursing-mother metaphor in the next half of the verse.',
    whatItMeans:
      'Because the two words look identical apart from a single N across a word boundary, modern translations print "gentle" (or "little children") with a clear note pointing to the other reading.',
    witnessesCompared: ['Papyrus 𝔓65', 'Codex Vaticanus', 'Codex Sinaiticus*', 'Codex Alexandrinus'],
  },
  'hebrews:1:3': {
    headline: 'Vaticanus’s Famous Marginal Scolding: “Fool and Knave!”',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      'Look closely at the left margin of Codex Vaticanus right above! On "ΦΕΡΩΝ" ("upholding all things"), a medieval corrector changed ΦΕΡΩΝ to "ΦΑΝΕΡΩΝ" ("manifesting")—and a later scribe erased it, restored ΦΕΡΩΝ, and scolded him in the margin: "Ἀμαθέστατε καὶ κακέ, ἄφες τὸν παλαιόν, μὴ μεταποίει" ("Fool and knave, leave the old reading alone, do not change it!")!',
    textualInsight:
      'In the entire history of Bible manuscripts, few margin notes are as human and memorable as Vaticanus’s rebuke on Hebrews 1:3. The original 4th-century scribe wrote φέρων ("upholding/sustaining all things by his powerful word," matching 𝔓46 and Sinaiticus); when a careless medieval corrector altered it to φανερῶν, a sharp-eyed restorer scolded him in ink forever.',
    whatItMeans:
      'Seeing a real scribe defend the older reading right in the margin of Codex Vaticanus proves how fiercely copyists guarded textual fidelity across the centuries.',
    witnessesCompared: ['Papyrus 𝔓46 (c. 200 CE)', 'Codex Vaticanus (c. 325–350 CE)', 'Codex Sinaiticus (c. 350 CE)'],
  },
  '2-peter:3:10': {
    headline: 'Will the Earth “Be Burned Up” or “Be Laid Bare / Exposed”?',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Papyrus 𝔓72 (c. 300 CE), Codex Vaticanus, and Codex Sinaiticus, 2 Peter 3:10 ends with "ΕΥΡΕΘΗΣΕΤΑΙ" ("will be found / laid bare" before God’s judgment)—NOT "ΚΑΤΑΚΑΗΣΕΤΑΙ" ("will be burned up"), which appears in Alexandrinus and later Byzantine copies.',
    textualInsight:
      'Papyrus 𝔓72 (our oldest witness to 2 Peter), Sinaiticus, and Vaticanus all agree on "will be found" (meaning exposed or laid open to moral accountability—not annihilated). Later scribes puzzled by "will be found" replaced it with "will be burned up" (echoing the dissolving elements in the first half of the verse).',
    whatItMeans:
      'The oldest Greek witnesses shift the verse’s climax from sheer destruction to moral exposure before God—why modern translations like ESV and NIV now read "will be exposed" and footnote "burned up."',
    witnessesCompared: ['Papyrus 𝔓72 (c. 300 CE)', 'Codex Vaticanus', 'Codex Sinaiticus', 'Codex Alexandrinus'],
  },
  'jude:1:5': {
    headline: 'Did “Jesus” Save Israel Out of Egypt? 𝔓72 & Vaticanus',
    variantType: 'notable-variant',
    whatToObserveInImages:
      'In Codex Vaticanus and Codex Alexandrinus, Jude 5 reads the sacred contraction "ΙΣ" ("Jesus, who saved a people out of the land of Egypt"), whereas Codex Sinaiticus reads "ΚΣ" ("the Lord")—and 𝔓72 writes "ΘΣ ΧΣ" ("God Christ")!',
    textualInsight:
      'Modern critical scholarship (NA28/ECM) and the 2016 ESV now adopt "Jesus" (supported by Vaticanus, Alexandrinus, Minuscule 33, Coptic, and Vulgate) because a scribe was far more likely to soften the startling statement that "Jesus" led the Exodus than to invent it.',
    whatItMeans:
      'Recovering "Jesus" in Jude 5 reveals an astonishing early Christian conviction: the pre-incarnate Son was already Israel’s saving deliverer in the Exodus.',
    witnessesCompared: ['Papyrus 𝔓72 (c. 300 CE)', 'Codex Vaticanus', 'Codex Alexandrinus', 'Codex Sinaiticus'],
  },
};

/**
 * Multi-verse pericope ranges that share a unified curated insight.
 */
function resolveRangeEntry(bookId: string, chapter: number, verse: number): TextualCriticismInsight | null {
  if (bookId === 'mark' && chapter === 16 && verse >= 9 && verse <= 20) {
    return CURATED_TEXTUAL_CRITICISM_INSIGHTS['mark:16:9'] ?? null;
  }
  if (
    bookId === 'john' &&
    ((chapter === 7 && verse >= 53) || (chapter === 8 && verse >= 1 && verse <= 11))
  ) {
    return CURATED_TEXTUAL_CRITICISM_INSIGHTS[verse === 1 && chapter === 8 ? 'john:8:1' : 'john:7:53'] ?? null;
  }
  if (bookId === 'luke' && chapter === 22 && verse === 44) {
    return CURATED_TEXTUAL_CRITICISM_INSIGHTS['luke:22:43'] ?? null;
  }
  if (bookId === '1-john' && chapter === 5 && verse === 8) {
    return CURATED_TEXTUAL_CRITICISM_INSIGHTS['1-john:5:7'] ?? null;
  }
  if (bookId === 'john' && chapter === 5 && verse === 3) {
    return CURATED_TEXTUAL_CRITICISM_INSIGHTS['john:5:4'] ?? null;
  }
  return null;
}

const OT_BOOKS_WITH_DSS_FINDS = new Set([
  'genesis',
  'exodus',
  'leviticus',
  'numbers',
  'deuteronomy',
  'joshua',
  'judges',
  'ruth',
  '1-samuel',
  '2-samuel',
  '1-kings',
  '2-kings',
  '1-chronicles',
  '2-chronicles',
  'ezra',
  'nehemiah',
  'job',
  'psalms',
  'proverbs',
  'ecclesiastes',
  'song-of-solomon',
  'isaiah',
  'jeremiah',
  'lamentations',
  'ezekiel',
  'daniel',
  'hosea',
  'joel',
  'amos',
  'obadiah',
  'jonah',
  'micah',
  'nahum',
  'habakkuk',
  'zephaniah',
  'haggai',
  'zechariah',
  'malachi',
]);

function isDssWitnessId(id: string): boolean {
  return (
    id === 'dead-sea-scrolls' ||
    /^(1q|4q|6q|11q|mur-)/i.test(id) && !id.includes('lxx')
  );
}

function isPapyrusWitnessId(id: string): boolean {
  return /^p\d+(-p\d+)?$/i.test(id) || id === 'early-papyri' || id === 'nt-papyri';
}

function formatPapyrusLabel(id: string): string {
  const m = id.match(/^p(\d+)(?:-p(\d+))?$/i);
  if (!m) return id;
  if (m[2]) return `Papyrus 𝔓${m[1]}+𝔓${m[2]}`;
  return `Papyrus 𝔓${m[1]}`;
}

/**
 * Returns a curated scholarly textual-criticism insight if one exists for the verse
 * (or pericope range), or generates an honest, witness-tailored visual & historical
 * insight based on the actual `witnessIds` attested for that verse.
 */
export function getTextualCriticismInsight(
  bookId: string,
  chapter: number,
  verse: number,
  witnessIds: string[],
): TextualCriticismInsight {
  const normalizedBook = (bookId || '').trim().toLowerCase();
  const exactKey = `${normalizedBook}:${chapter}:${verse}`;
  const exact = CURATED_TEXTUAL_CRITICISM_INSIGHTS[exactKey];
  if (exact) return exact;

  const ranged = resolveRangeEntry(normalizedBook, chapter, verse);
  if (ranged) return ranged;

  const ids = Array.from(
    new Set(
      (witnessIds || [])
        .map((id) => (id || '').trim().toLowerCase())
        .filter(Boolean),
    ),
  );

  const has1QIsaA = ids.includes('1qisa-a');
  const hasLeningrad = ids.includes('leningrad-codex');
  const hasAleppo = ids.includes('aleppo-codex');
  const hasVaticanus = ids.includes('codex-vaticanus');
  const hasSinaiticus = ids.includes('codex-sinaiticus');
  const hasAlexandrinus = ids.includes('codex-alexandrinus');
  const hasBezae = ids.includes('codex-bezae');
  const dssIds = ids.filter((id) => isDssWitnessId(id) && id !== '1qisa-a');
  const preDssIds = ids.filter((id) => id === 'ketef-hinnom' || id === 'nash-papyrus');
  const papyrusIds = ids.filter(isPapyrusWitnessId);

  // 1. Isaiah: 1QIsaᵃ + Leningrad Codex (all 66 chapters!)
  if (has1QIsaA && hasLeningrad) {
    return {
      headline: '1,130 Years Across Scroll & Codex: Qumran vs. Leningrad',
      variantType: 'observable-comparison',
      whatToObserveInImages:
        'Compare the Great Isaiah Scroll (1QIsaᵃ, c. 125 BCE) with Leningrad Codex (1008 CE) right above: notice 1QIsaᵃ’s unpointed Hasmonean Hebrew letters with frequent vowel-helper letters (ו and י, plene spelling) and open paragraph breaks, versus Leningrad’s 3-column parchment packed with tiny Tiberian vowel dots (niqqud) and protective margin notes.',
      textualInsight:
        'Across more than eleven centuries separating the Qumran caves from medieval Cairo, the Hebrew text of Isaiah matches word for word across the vast majority of verses. Most visible differences are minor spelling conventions (extra vowel letters) or slight grammatical endings rather than changes in meaning.',
      whatItMeans:
        'Putting a 2nd-century BCE Dead Sea Scroll beside an 11th-century CE codex lets you verify firsthand how faithfully Isaiah’s prophecy was copied across more than a millennium.',
      witnessesCompared: ['Great Isaiah Scroll 1QIsaᵃ (c. 125 BCE)', 'Leningrad Codex B19ᴬ (1008 CE)'],
    };
  }

  // 2. Other Qumran / Pre-DSS Hebrew + Leningrad Codex
  if (hasLeningrad && (dssIds.length > 0 || preDssIds.length > 0 || has1QIsaA)) {
    const earlyLabel = preDssIds.includes('nash-papyrus')
      ? 'Nash Papyrus (c. 150 BCE)'
      : preDssIds.includes('ketef-hinnom')
        ? 'Ketef Hinnom Silver Scroll (c. 600 BCE)'
        : `${dssIds[0]?.toUpperCase() || 'Dead Sea Scroll'} (Qumran)`;
    return {
      headline: 'From Second-Temple Scroll to the Masoretic Page',
      variantType: 'observable-comparison',
      whatToObserveInImages:
        'Compare the early unpointed Hebrew witness above (clean consonant-only letters without vowel dots or verse numbers) against the Leningrad Codex folio (1008 CE), where Masoretic scribes wrapped those same consonants in tiny niqqud vowel dots and marginal Masorah counts.',
      textualInsight:
        'Ancient Judean scrolls like those from Qumran confirm the deep antiquity of the Hebrew wording while preserving early spelling habits and occasional minor variants. By comparing pre-Masoretic fragments with Leningrad Codex and the Septuagint, textual critics verify that the verse’s core message remained steady.',
      whatItMeans:
        'Every time an ancient cave fragment lines up with the medieval Leningrad Codex, it narrows the historical gap by a thousand years and strengthens confidence in our Hebrew Bible.',
      witnessesCompared: [earlyLabel, 'Leningrad Codex B19ᴬ (1008 CE)'],
    };
  }

  // 3. New Testament: Early Papyrus + 4th-Century Uncials
  if (papyrusIds.length > 0 && (hasVaticanus || hasSinaiticus || hasAlexandrinus)) {
    const papLabel = formatPapyrusLabel(papyrusIds[0]);
    const uncialNames: string[] = [];
    if (hasVaticanus) uncialNames.push('Codex Vaticanus (c. 325–350 CE)');
    if (hasSinaiticus) uncialNames.push('Codex Sinaiticus (c. 350 CE)');
    if (hasAlexandrinus) uncialNames.push('Codex Alexandrinus (c. 425 CE)');
    return {
      headline: `Papyrus & Parchment: ${papLabel} Beside 4th-Century Uncials`,
      variantType: 'observable-comparison',
      whatToObserveInImages:
        'Swipe between the early papyrus leaf and the 4th-century parchment columns above: look for unbroken uppercase Greek without word spaces (scriptio continua) and two-letter sacred contractions topped with horizontal overbars—nomina sacra such as ΚΣ (Lord), ΘΣ (God), ΙΣ (Jesus), and ΧΣ (Christ).',
      textualInsight:
        'Early Egyptian papyri like this one predate the great parchment Bibles by over a century, yet show remarkable agreement with Codex Vaticanus and Codex Sinaiticus. Where minor spelling or word-order shifts appear, independent regional copies allow textual scholars to trace the earliest wording.',
      whatItMeans:
        'Seeing a 2nd- or 3rd-century papyrus agree with later bound codices shows that the New Testament text was carefully preserved—not rewritten in the fourth century.',
      witnessesCompared: [papLabel, ...uncialNames],
    };
  }

  // 4. New Testament: Codex Vaticanus + Codex Sinaiticus (both 4th-century uncials)
  if (hasVaticanus && hasSinaiticus) {
    const extra: string[] = [];
    if (hasAlexandrinus) extra.push('Codex Alexandrinus (c. 425 CE)');
    if (hasBezae) extra.push('Codex Bezae (c. 400 CE)');
    return {
      headline: 'Two 4th-Century Witnesses: Vaticanus & Sinaiticus',
      variantType: 'observable-comparison',
      whatToObserveInImages:
        'Compare the two parchment photographs above: Vaticanus arranges its crisp Greek capitals in 3 tight columns per page, while Sinaiticus uses 4 columns. In both, spot unbroken scriptio continua (no spaces between words), nomina sacra contractions with overbars (ΚΣ, ΘΣ, ΙΣ, ΧΣ), and occasional faint margin dots or corrector notes.',
      textualInsight:
        'Written by independent scribes around 325–350 CE, Codex Vaticanus and Codex Sinaiticus are our two most important complete witnesses to the early New Testament text. Where they agree—which is the overwhelming majority of verses—modern critical editions (NA28/UBS5) have rock-solid footing for distinguishing original phrasing from later medieval expansions.',
      whatItMeans:
        'Comparing these two twin pillars side-by-side lets you read the New Testament in the exact handwriting style of fourth-century Christians.',
      witnessesCompared: [
        'Codex Vaticanus (c. 325–350 CE)',
        'Codex Sinaiticus (c. 350 CE)',
        ...extra,
      ],
    };
  }

  // 5. New Testament: Single Great Uncial (Vaticanus or Sinaiticus or Alexandrinus)
  if (hasVaticanus || hasSinaiticus || hasAlexandrinus) {
    const primary = hasVaticanus
      ? 'Codex Vaticanus (c. 325–350 CE)'
      : hasSinaiticus
        ? 'Codex Sinaiticus (c. 350 CE)'
        : 'Codex Alexandrinus (c. 425 CE)';
    return {
      headline: 'Inside a 4th-Century Greek Uncial Column',
      variantType: 'manuscript-craft',
      whatToObserveInImages:
        'Look closely at the parchment photograph above: every word runs together in rounded capital letters without spaces (scriptio continua), while sacred titles like ΚΣ (Lord), ΘΣ (God), ΙΣ (Jesus), and ΧΣ (Christ) are shortened to two letters under an overbar (nomina sacra).',
      textualInsight:
        'Early Christian scribes copied Scripture on fine animal-skin vellum using disciplined column layouts and reverent abbreviations for divine names. Textual scholars cross-check this uncial witness against early papyri, ancient translations (Latin, Syriac, Coptic), and later copies to verify every clause.',
      whatItMeans:
        'Even small details like overbar abbreviations and careful column corrections show how seriously fourth-century copyists treated every line of the New Testament.',
      witnessesCompared: [primary],
    };
  }

  // 6. Old Testament: Leningrad Codex (and/or Aleppo Codex)
  if (hasLeningrad || hasAleppo) {
    const hasDssForBook = OT_BOOKS_WITH_DSS_FINDS.has(normalizedBook);
    const primary = hasAleppo && !hasLeningrad
      ? 'Aleppo Codex (c. 930 CE)'
      : 'Leningrad Codex B19ᴬ (1008 CE)';
    return {
      headline: 'Masoretic Precision: Consonants, Vowel Dots & Margin Guards',
      variantType: 'manuscript-craft',
      whatToObserveInImages:
        'Zoom into the Leningrad Codex folio above to spot three distinct ink layers: bold dark square Hebrew consonants, tiny Tiberian vowel dots and melody marks (niqqud and te’amim) tucked around each letter, and microscopic Masorah notes in the side margins counting rare spellings.',
      textualInsight:
        hasDssForBook
          ? 'The Masoretes preserved the inherited consonantal text with extraordinary discipline—cross-checking word counts in the margins so nothing could slip in or drop out—while locking in traditional pronunciation. Dead Sea Scrolls fragments discovered for this book confirm that this consonantal tradition reaches back over a millennium before Leningrad.'
          : 'The Masoretes preserved the inherited consonantal text with extraordinary discipline—cross-checking word and letter counts in the margins so nothing could slip in or drop out—while adding vowel dots to lock in traditional pronunciation.',
      whatItMeans:
        'When you look at a Leningrad Codex page, you are seeing a thousand-year-old safeguard system built specifically to hand down the Hebrew Scriptures accurately.',
      witnessesCompared: hasDssForBook
        ? [primary, 'Dead Sea Scrolls (book attested at Qumran)', 'Septuagint']
        : [primary, 'Septuagint'],
    };
  }

  // 7. Honest general fallback for any other witness combination
  return {
    headline: 'Weighing Ancient Witnesses Across Centuries',
    variantType: 'manuscript-craft',
    whatToObserveInImages:
      ids.length > 0
        ? 'Look at the surviving manuscript image above—noting the script style (unpointed Hebrew consonants or space-free Greek capitals), column structure, and any marginal notes or corrections left by ancient scribes.'
        : undefined,
    textualInsight:
      'Textual criticism compares the oldest surviving copies of Scripture—Hebrew scrolls, early Greek papyri, great fourth-century parchment codices, and ancient translations—to identify any tiny scribal slips or later explanatory expansions and recover the earliest wording.',
    whatItMeans:
      'Rather than shaking confidence in the Bible, comparing manuscripts openly shows just how carefully these texts were copied and why modern translations clearly flag any rare differences.',
    witnessesCompared: ids.length > 0 ? ids : undefined,
  };
}

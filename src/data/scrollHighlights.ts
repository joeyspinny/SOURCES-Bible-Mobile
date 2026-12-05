export interface ScrollHighlightBox {
  x: number;      // 0..100 (% from left)
  y: number;      // 0..100 (% from top)
  width: number;  // 0..100 (% of image width)
  height: number; // 0..100 (% of image height)
}

export interface ScrollWordRegion {
  id: string;
  label: string;                // e.g. "Line 1 — 'In the beginning'"
  originalWord: string;         // Pointed/accented critical script, e.g. "ἐν ἀρχῇ"
  ancientLetters: string;       // Exact ancient scroll script, e.g. "ΕΝΑΡΧΗ"
  transliteration: string;      // e.g. "en archē"
  englishGloss: string;         // e.g. "In [the] beginning"
  englishPhraseMatch: string;   // Substring to highlight in the English verse
  letterGuide: string;          // Plain-English guide helping a lay reader spot the exact letters on the scroll!
  box: ScrollHighlightBox;
}

export interface ExactFolioHighlight {
  verseKeys: string[];          // e.g. ["john:18:31", "john:18:32", "john:18:33"]
  manuscriptId: string;
  imagePath: string;            // verified local path under /images/manuscripts/...
  imageCredit: string;
  folioLabel: string;           // e.g. "P.Rylands Gk. 457 (𝔓52) Recto — John 18:31–33"
  scriptDescription: string;    // e.g. "2nd-century Koine Greek literary hand, written without spaces (scriptio continua)"
  regions: ScrollWordRegion[];
}

export interface RepresentativeScriptSpecimen {
  manuscriptId: string;
  scriptStyleLabel: string;
  scribalHandNote: string;
  focusBox: ScrollHighlightBox; // Clean verified legible text region on that manuscript's JPEG
}

export const EXACT_FOLIO_HIGHLIGHTS: ExactFolioHighlight[] = [
  // =========================================================================
  // OLD TESTAMENT — PRE-DSS HEBREW, DEAD SEA SCROLLS, SEPTUAGINT, MASORETIC
  // =========================================================================
  {
    verseKeys: ['numbers:6:24', 'numbers:6:25', 'numbers:6:26'],
    manuscriptId: 'ketef-hinnom',
    imagePath: '/images/manuscripts/ketef-hinnom.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Ketef Hinnom KH2 Silver Scroll, Israel Museum',
    folioLabel: 'Ketef Hinnom Silver Amulet KH2 — Numbers 6:24–26',
    scriptDescription:
      'c. 600 BCE First-Temple Paleo-Hebrew script scratched with a stylus onto thin hammered silver (read right-to-left).',
    regions: [
      {
        id: 'kh2-bless',
        label: 'v. 24 · Line 5 — "May [He] bless [you]"',
        originalWord: 'יְבָרֶכְךָ',
        ancientLetters: '𐤉𐤁𐤓𐤊𐤊',
        transliteration: 'yevārekhekha',
        englishGloss: 'May He bless you',
        englishPhraseMatch: 'bless you',
        letterGuide:
          'Look along the middle horizontal crease of the upper silver strip for fine hairline Paleo-Hebrew strokes scratched right-to-left.',
        box: { x: 38, y: 33, width: 30, height: 7 },
      },
      {
        id: 'kh2-yhwh',
        label: 'v. 24 · Line 6 — Divine Name "the LORD" (YHWH)',
        originalWord: 'יְהוָה',
        ancientLetters: '𐤉𐤄𐤅𐤄',
        transliteration: 'YHWH',
        englishGloss: 'the LORD',
        englishPhraseMatch: 'the LORD',
        letterGuide:
          'Just below line 5 in the darker oxidized band sits the four-letter divine name YHWH in archaic First-Temple letters.',
        box: { x: 40, y: 40, width: 25, height: 6 },
      },
      {
        id: 'kh2-face',
        label: 'v. 25 · Lines 7–9 — "cause His face to shine"',
        originalWord: 'יָאֵר יְהוָה פָּנָיו',
        ancientLetters: '𐤉𐤀𐤓 𐤉𐤄𐤅𐤄 𐤐𐤍𐤉𐤅',
        transliteration: 'yāʾēr YHWH pānāw',
        englishGloss: 'make the LORD His face shine',
        englishPhraseMatch: 'face to shine',
        letterGuide:
          'Across the bright gleaming silver bands in the center of the plaque, the incisions trace "May YHWH make His face shine."',
        box: { x: 38, y: 47, width: 26, height: 11 },
      },
      {
        id: 'kh2-peace',
        label: 'v. 26 · Lower Plate — "give you peace"',
        originalWord: 'שָׁלוֹם',
        ancientLetters: '𐤔𐤋𐤌',
        transliteration: 'shālōm',
        englishGloss: 'peace',
        englishPhraseMatch: 'peace',
        letterGuide:
          'Near the bottom detached silver fragment, the closing lines of the Priestly Blessing conclude with the word for "peace" (shlm).',
        box: { x: 38, y: 82, width: 28, height: 11 },
      },
    ],
  },
  {
    verseKeys: ['genesis:1:1', 'genesis:1:2'],
    manuscriptId: '4qgen-g',
    imagePath: '/images/manuscripts/4qgen-g.jpg',
    imageCredit: 'Wikimedia Commons (CC0) — Dead Sea Scroll fragment 4QGenᵍ (4Q7), IAA',
    folioLabel: '4QGenesisᵍ (4Q7) Fragment 1 — Genesis 1:1–8',
    scriptDescription:
      'c. 50 BCE Late Hasmonean Square Hebrew script on parchment, written without vowel points (read right-to-left on the left panel).',
    regions: [
      {
        id: '4qgeng-heavens-earth',
        label: 'v. 1 · Line 1 — "God [created] the heavens and the earth"',
        originalWord: 'אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ',
        ancientLetters: 'אלהים את השמים ואת הארץ',
        transliteration: 'ʾĕlōhîm ʾēt hashāmayim wəʾēt hāʾāreṣ',
        englishGloss: 'God [created] the heavens and the earth',
        englishPhraseMatch: 'the heavens and the earth',
        letterGuide:
          'Top intact line of the dark leather fragment (left panel), reading right-to-left: "ʾlhym" (God) on the right, "hšmym" (the heavens) in the center, and "hʾrṣ" (the earth) at left.',
        box: { x: 6, y: 21, width: 37, height: 6.5 },
      },
      {
        id: '4qgeng-spirit',
        label: 'v. 2 · Line 2 — "Spirit of God hovering over the waters"',
        originalWord: 'וְרוּחַ אֱלֹהִים מְרַחֶפֶת עַל־פְּנֵי הַמָּיִם',
        ancientLetters: 'ורוח אלהים מרחפת על פני המים',
        transliteration: 'wərûaḥ ʾĕlōhîm məraḥepet ʿal-pənê hammāyim',
        englishGloss: 'and the Spirit of God was hovering over the face of the waters',
        englishPhraseMatch: 'Spirit of God',
        letterGuide:
          'Second full line directly beneath line 1: "wrwḥ" (and Spirit) begins on the right margin, followed by "ʾlhym" (God) and "hmym" (the waters) near the center tear.',
        box: { x: 5, y: 27.5, width: 43, height: 6.5 },
      },
      {
        id: '4qgeng-light',
        label: 'v. 4 · Line 3 — "the light, that it was good"',
        originalWord: 'אֶת־הָאוֹר כִּי־טוֹב',
        ancientLetters: 'את האור כי טוב',
        transliteration: 'ʾet-hāʾôr kî-ṭôb',
        englishGloss: 'the light, that [it was] good',
        englishPhraseMatch: 'waters',
        letterGuide:
          'Third line down, just above the horizontal crack: crisp square letters spelling "ʾt hʾwr ky ṭwb" ("the light, that it was good").',
        box: { x: 6, y: 34, width: 41, height: 6 },
      },
    ],
  },
  {
    verseKeys: [
      'exodus:20:2',
      'exodus:20:5',
      'exodus:20:7',
      'deuteronomy:5:6',
      'deuteronomy:5:9',
      'deuteronomy:5:11',
    ],
    manuscriptId: 'nash-papyrus',
    imagePath: '/images/manuscripts/nash-papyrus.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Nash Papyrus, Cambridge University Library',
    folioLabel: 'Nash Papyrus (MS Or. 233) — Liturgical Decalogue',
    scriptDescription:
      'c. 150 BCE Late Hasmonean Square Hebrew on Egyptian papyrus, combining Exodus 20 and Deuteronomy 5 right-to-left.',
    regions: [
      {
        id: 'nash-lord-god',
        label: 'Exod 20:2 / Deut 5:6 · Line 1 — "the LORD your God"',
        originalWord: 'יְהוָה אֱלֹהֶיךָ אֲשֶׁר',
        ancientLetters: 'יהוה אלהיך אשר',
        transliteration: 'YHWH ʾĕlōhekhā ʾăsher',
        englishGloss: 'the LORD your God, who',
        englishPhraseMatch: 'the LORD your God',
        letterGuide:
          'Top surviving line of the papyrus: notice the open square Hebrew letters "ʾlhyk" (your God) and "ʾšr" (who) in the center.',
        box: { x: 16, y: 3.5, width: 48, height: 5 },
      },
      {
        id: 'nash-jealous',
        label: 'Exod 20:5 / Deut 5:9 · Line 5 — "for I, the LORD your God, am a jealous God"',
        originalWord: 'כִּי אָנֹכִי יְהוָה אֱלֹהֶיךָ אֵל קַנָּא',
        ancientLetters: 'כי אנכי יהוה אלהיך אל קנא',
        transliteration: 'kî ʾānōkhî YHWH ʾĕlōhekhā ʾēl qannāʾ',
        englishGloss: 'for I, the LORD your God, am a jealous God',
        englishPhraseMatch: 'jealous God',
        letterGuide:
          'Fifth line down: read right-to-left to spot "yhwh ʾlhyk ʾl qnʾ" ("the LORD your God, a jealous God").',
        box: { x: 12, y: 19, width: 54, height: 5 },
      },
      {
        id: 'nash-vain',
        label: 'Exod 20:7 / Deut 5:11 · Lines 8–9 — "in vain... the LORD"',
        originalWord: 'לַשָּׁוְא כִּי לֹא יְנַקֶּה יְהוָה',
        ancientLetters: 'לשוא כי לא ינקה יהוה',
        transliteration: 'lashāwʾ kî lōʾ yənaqqeh YHWH',
        englishGloss: 'in vain, for the LORD will not leave unpunished',
        englishPhraseMatch: 'in vain',
        letterGuide:
          'Just below the narrow horizontal papyrus tear near a third of the way down: "lšwʾ" (in vain) sits toward the right edge.',
        box: { x: 12, y: 30, width: 52, height: 5 },
      },
    ],
  },
  {
    verseKeys: ['deuteronomy:6:4'],
    manuscriptId: 'nash-papyrus',
    imagePath: '/images/manuscripts/nash-papyrus.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Nash Papyrus, Cambridge University Library',
    folioLabel: 'Nash Papyrus (MS Or. 233) — The Shema (Deut 6:4)',
    scriptDescription:
      'c. 150 BCE Late Hasmonean Square Hebrew on papyrus; the Shema directly follows the Decalogue at the bottom of the leaf.',
    regions: [
      {
        id: 'nash-statutes',
        label: 'Introductory Line 22 — "These are the statutes and judgments"',
        originalWord: 'וְאֵלֶּה הַמִּשְׁפָּטִים אֲשֶׁר צִוָּה מֹשֶׁה',
        ancientLetters: 'ואלה המשפטים אשר צוה משה',
        transliteration: 'wəʾēlleh hammishpāṭîm ʾăsher ṣiwwāh Mōsheh',
        englishGloss: 'These are the statutes which Moses commanded',
        englishPhraseMatch: 'Hear, O Israel',
        letterGuide:
          'In the bottom detached piece, the top line introduces Moses’ statutes (matching the Septuagint preface to Deut 6:4!).',
        box: { x: 12, y: 84, width: 60, height: 5.5 },
      },
      {
        id: 'nash-shema',
        label: 'Deut 6:4 · Bottom Lines — "Hear, O Israel: The LORD our God, the LORD is One"',
        originalWord: 'שְׁמַע יִשְׂרָאֵל יְהוָה אֱלֹהֵינוּ יְהוָה אֶחָד',
        ancientLetters: 'שמע ישראל יהוה אלהינו יהוה אחד',
        transliteration: 'shəmaʿ Yiśrāʾēl YHWH ʾĕlōhênû YHWH ʾeḥād',
        englishGloss: 'Hear, Israel: the LORD our God, the LORD is One',
        englishPhraseMatch: 'The LORD our God, the LORD is One',
        letterGuide:
          'The very lowest surviving lines on the bottom fragment preserve the opening words of Israel’s Shema confession.',
        box: { x: 12, y: 89, width: 62, height: 6.5 },
      },
    ],
  },
  {
    verseKeys: ['deuteronomy:32:3'],
    manuscriptId: 'p-fouad-266',
    imagePath: '/images/manuscripts/p-fouad-266.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Papyrus Fouad 266 (Rahlfs 848)',
    folioLabel: 'P.Fouad 266 (Rahlfs 848) — Deuteronomy 32:3 (LXX with Hebrew YHWH)',
    scriptDescription:
      'c. 50 BCE Ptolemaic Greek Septuagint papyrus that leaves the divine name YHWH untranslated in Hebrew square letters inside Greek lines.',
    regions: [
      {
        id: 'fouad-yhwh',
        label: 'v. 3 · Line 7 — "the name of the LORD" (Greek + Hebrew יהוה)',
        originalWord: 'ὅτι τὸ ὄνομα κυρίου (יהוה)',
        ancientLetters: 'ΤΟΟΝΟΜΑ יהוה',
        transliteration: 'to onoma YHWH',
        englishGloss: 'the name of the LORD',
        englishPhraseMatch: 'name of the LORD',
        letterGuide:
          'In the center papyrus column, look just left-to-right at "ΤΟΝΟΜΑ" ("the name") followed immediately by the four Hebrew letters "יהוה" (tinted red for clarity)!',
        box: { x: 39, y: 40.5, width: 22, height: 5.5 },
      },
      {
        id: 'fouad-faithful-god',
        label: 'v. 4 · Lines 10–11 — "God is faithful and without iniquity"',
        originalWord: 'θεὸς πιστός, καὶ οὐκ ἔστιν ἀδικία',
        ancientLetters: 'ΘΕΟΣΠΙΣΤΟΣΚΑΙΟΥΚ',
        transliteration: 'theos pistos kai ouk',
        englishGloss: 'a faithful God and without',
        englishPhraseMatch: 'our God',
        letterGuide:
          'Four lines below the Tetragrammaton, read "ΘΣ ΠΙΣΤΟΣ ΚΑΙ" ("a faithful God and...") in neat 1st-century BCE Greek bookhand.',
        box: { x: 39, y: 51, width: 23, height: 6 },
      },
    ],
  },
  {
    verseKeys: ['psalms:145:1', 'psalms:145:2'],
    manuscriptId: '11qps-a',
    imagePath: '/images/manuscripts/folios/11qps-a-photo.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Great Psalms Scroll (11Q5 / 11QPsᵃ), Israel Museum',
    folioLabel: 'Great Psalms Scroll (11QPsᵃ / 11Q5) Col. XVII — Psalm 145:1–2',
    scriptDescription:
      'c. 1–50 CE Herodian Square Hebrew on parchment, writing the divine name YHWH in archaic Paleo-Hebrew letters (𐤉𐤄𐤅𐤄).',
    regions: [
      {
        id: '11qps-title',
        label: 'v. 1 · Line 1 — "A Prayer of David: I will exalt You, YHWH"',
        originalWord: 'תְּפִלָּה לְדָוִד אֲרוֹמִמְךָ יְהוָה',
        ancientLetters: 'תפלה לדויד ארוממכה 𐤉𐤄𐤅𐤄',
        transliteration: 'təpillāh ləDāwîd ʾărômimkā YHWH',
        englishGloss: 'A Prayer of David: I will exalt You, O LORD',
        englishPhraseMatch: 'I will exalt You',
        letterGuide:
          'Middle-right column, right below the blank horizontal gap: read right-to-left "tplh ldwyd ʾrwmmkh" ("A prayer of David, I will exalt You").',
        box: { x: 41, y: 48.5, width: 23, height: 5.5 },
      },
      {
        id: '11qps-yhwh-paleo',
        label: 'v. 1 · Line 1 — Paleo-Hebrew Tetragrammaton (𐤉𐤄𐤅𐤄)',
        originalWord: 'יְהוָה',
        ancientLetters: '𐤉𐤄𐤅𐤄',
        transliteration: 'YHWH',
        englishGloss: 'the LORD',
        englishPhraseMatch: 'my God and King',
        letterGuide:
          'Notice the slanted, spiky archaic Paleo-Hebrew letters in the middle of line 1—the Qumran scribe switched scripts out of reverence whenever writing God’s name!',
        box: { x: 46.5, y: 48.5, width: 4.5, height: 5.5 },
      },
      {
        id: '11qps-bless-name',
        label: 'v. 2 · Line 3 — "Every day I will bless You and praise Your name"',
        originalWord: 'בְּכָל־יוֹם אֲבָרֲכֶכָּה וַאֲהַלְלָה שִׁמְךָ לְעוֹלָם וָעֶד',
        ancientLetters: 'בכול יום אברככה ואהללה שמכה לעולם ועד',
        transliteration: 'bəkōl yôm ʾăbārekhekāh waʾăhaləlāh shimkā ləʿôlām wāʿed',
        englishGloss: 'Every day I will bless You and praise Your name forever and ever',
        englishPhraseMatch: 'praise Your name forever and ever',
        letterGuide:
          'Two lines down in the same column, spot "wʾhllh šmkh lʿwlm wʿd" ("and praise Your name forever and ever") across the center.',
        box: { x: 41, y: 60.5, width: 23, height: 5.5 },
      },
    ],
  },
  {
    verseKeys: ['isaiah:53:10', 'isaiah:53:11'],
    manuscriptId: '1qisa-a',
    imagePath: '/images/manuscripts/1qisa-a.jpg',
    imageCredit: 'Wikimedia Commons (Public domain, photo by Ardon Bar Hama) — Israel Museum, Jerusalem',
    folioLabel: 'Great Isaiah Scroll (1QIsaᵃ) Col. XLIV — Isaiah 53:10–11',
    scriptDescription:
      'c. 125 BCE Hasmonean Square Hebrew on parchment (read right-to-left). Preserves the famous "light" reading in Isa 53:11 adopted by the ESV and BSB.',
    regions: [
      {
        id: '1qisa-will-lord',
        label: 'v. 10 · Line 14 — "Yet it was the LORD’s will to crush him"',
        originalWord: 'וַיהוָה חָפֵץ דַּכְּאוֹ הֶחֱלִי',
        ancientLetters: 'ויהוה חפץ דכאו החלי',
        transliteration: 'waYHWH ḥāpēṣ dakkəʾô heḥĕlî',
        englishGloss: 'and the LORD was pleased to crush him',
        englishPhraseMatch: 'the LORD’s will to crush Him',
        letterGuide:
          'On the left end of line 14 (under the large indented paragraph gap), read right-to-left: "wyhwh ḥpṣ dkʾw hḥly".',
        box: { x: 3, y: 67.5, width: 32, height: 4.5 },
      },
      {
        id: '1qisa-offspring',
        label: 'v. 10 · Line 15 — "when his soul makes a guilt offering, he shall see offspring"',
        originalWord: 'אִם־תָּשִׂים אָשָׁם נַפְשׁוֹ יִרְאֶה זֶרַע',
        ancientLetters: 'אם תשים אשם נפשו יראה זרע',
        transliteration: 'ʾim-tāśîm ʾāshām napshô yirʾeh zeraʿ',
        englishGloss: 'if You make his soul a guilt offering, he shall see offspring',
        englishPhraseMatch: 'see His offspring',
        letterGuide:
          'Right half of line 15: "ʾm tśym ʾšm npšw yrʾh zrʿ" ("he will see his offspring").',
        box: { x: 49, y: 72, width: 46, height: 4.5 },
      },
      {
        id: '1qisa-see-light',
        label: 'v. 11 · Line 16 — "he shall see LIGHT" (יראה אור — DSS reading!)',
        originalWord: 'מֵעֲמַל נַפְשׁוֹ יִרְאֶה אוֹר וְיִשְׂבָּע',
        ancientLetters: 'מעמל נפשו יראה אור וישבע',
        transliteration: 'mēʿămal napshô yirʾeh ʾôr wəyiśbāʿ',
        englishGloss: 'out of the anguish of his soul he shall see light and be satisfied',
        englishPhraseMatch: 'see the light',
        letterGuide:
          'Line 16, right half: look in the middle of the box for "yrʾh ʾwr" ("he will see LIGHT")—the two-word phrase missing in the Masoretic Text that 1QIsaᵃ & LXX preserve!',
        box: { x: 48, y: 76.5, width: 47, height: 4.5 },
      },
      {
        id: '1qisa-justify-many',
        label: 'v. 11 · Line 17 — "My righteous servant will justify many"',
        originalWord: 'בְּדַעְתּוֹ יַצְדִּיק צַדִּיק עַבְדִּי לָרַבִּים',
        ancientLetters: 'בדעתו יצדיק צדיק עבדי לרבים',
        transliteration: 'bədaʿtô yaṣdîq ṣaddîq ʿabdî lārabbîm',
        englishGloss: 'by his knowledge my righteous servant will justify many',
        englishPhraseMatch: 'justify many',
        letterGuide:
          'Line 17, right half directly beneath "see light": "bdʿtw yṣdyq ṣdyq ʿbdy lrbym".',
        box: { x: 42, y: 81.5, width: 54, height: 4.5 },
      },
    ],
  },
  {
    verseKeys: ['habakkuk:1:12', 'habakkuk:1:13'],
    manuscriptId: '1qphab',
    imagePath: '/images/manuscripts/1qphab.jpg',
    imageCredit: 'Wikimedia Commons (Public domain, Google Art Project) — Israel Museum, Jerusalem',
    folioLabel: 'Habakkuk Pesher (1QpHab) Cols. IV–V — Habakkuk 1:12–13',
    scriptDescription:
      'c. 30–1 BCE Early Herodian Square Hebrew on parchment, alternating prophetic verses with Qumran "pesher" (interpretation).',
    regions: [
      {
        id: '1qphab-god-paleo',
        label: 'v. 12 · Col. IV — "My God" / "to his God" (with scribal pesher below)',
        originalWord: 'אֱלֹהַי קְדֹשִׁי',
        ancientLetters: 'לאלוהו',
        transliteration: 'lʾlwhw / ʾĕlōhay',
        englishGloss: 'to his God / my God',
        englishPhraseMatch: 'my God',
        letterGuide:
          'Middle column (Col. IV), line 10 just above the parchment gap: notice the crisp Herodian script right where the citation transitions into commentary.',
        box: { x: 44, y: 61, width: 33, height: 6.5 },
      },
      {
        id: '1qphab-pure-eyes',
        label: 'v. 13 · Col. V Line 2 — "Your eyes are too pure to look upon evil"',
        originalWord: 'טְהוֹר עֵינַיִם מֵרְאוֹת בְּרָע וְהַבִּיט אֶל־עָמָל לֹא תוּכָל',
        ancientLetters: 'טהור עינים מראות ברע והבט אל עמל לוא תוכל',
        transliteration: 'ṭəhôr ʿênayim mērəʾôt bərāʿ wəhabbēṭ ʾel-ʿāmāl lôʾ tûkāl',
        englishGloss: 'too pure of eyes to look on evil and cannot look at wrongdoing',
        englishPhraseMatch: 'too pure to look upon evil',
        letterGuide:
          'Left column (Col. V), second full line from the top: read right-to-left "ṭhwr ʿynym mrʾwt brʿ" ("pure of eyes to see evil").',
        box: { x: 3, y: 20, width: 37, height: 6 },
      },
      {
        id: '1qphab-pesher',
        label: 'Pesher on v. 13 · Col. V Line 3 — "Its interpretation concerns..."',
        originalWord: 'פִּשְׁרוֹ הַדָּבָר אֲשֶׁר לֹא יְכַלֶּה אֵל אֶת־עַמּוֹ',
        ancientLetters: 'פשרו הדבר אשר לוא יכלה אל את עמו',
        transliteration: 'pishrô haddābār ʾăsher lôʾ yəkalleh ʾĒl ʾet-ʿammô',
        englishGloss: 'Its interpretation is that God will not destroy His people',
        englishPhraseMatch: 'wrongdoing',
        letterGuide:
          'Directly under line 2: the Qumran commentary begins with "pšrw" ("its interpretation") showing how the scroll cites Scripture line by line.',
        box: { x: 3, y: 26.5, width: 37, height: 6 },
      },
    ],
  },
  {
    verseKeys: ['genesis:15:1'],
    manuscriptId: 'leningrad-codex',
    imagePath: '/images/manuscripts/leningrad-codex.jpg',
    imageCredit: 'Wikimedia Commons (Public domain, USC Dornsife scan) — National Library of Russia',
    folioLabel: 'Leningrad Codex (B19ᴬ) fol. 8r — Genesis 15:1',
    scriptDescription:
      '1008 CE Tiberian Square Hebrew with full vowel points (niqqud), cantillation marks, and marginal Masorah.',
    regions: [
      {
        id: 'leningrad-gen15-1',
        label: 'Center Column · Lines 12–15 — "the word of the LORD came to Abram in a vision"',
        originalWord: 'אַחַר הַדְּבָרִים הָאֵלֶּה הָיָה דְבַר־יְהוָה אֶל־אַבְרָם בַּמַּחֲזֶה',
        ancientLetters: 'אחר הדברים האלה היה דבר יהוה אל אברם במחזה',
        transliteration: 'ʾaḥar haddəbārîm hāʾēlleh hāyāh dəbar-YHWH ʾel-ʾAbrām bammaḥăzeh',
        englishGloss: 'After these things the word of the LORD came to Abram in a vision',
        englishPhraseMatch: 'the word of the LORD came to Abram',
        letterGuide:
          'Center column, just below the open blank paragraph break ("setumah"): read right-to-left "ʾḥr hdbrym hʾlh hyh dbr yhwh ʾl ʾbrm" with full Tiberian vowel dots.',
        box: { x: 40, y: 49.5, width: 17.5, height: 9 },
      },
    ],
  },
  {
    verseKeys: ['genesis:15:6'],
    manuscriptId: 'leningrad-codex',
    imagePath: '/images/manuscripts/leningrad-codex.jpg',
    imageCredit: 'Wikimedia Commons (Public domain, USC Dornsife scan) — National Library of Russia',
    folioLabel: 'Leningrad Codex (B19ᴬ) fol. 8r — Genesis 15:6',
    scriptDescription:
      '1008 CE Tiberian Square Hebrew — oldest complete manuscript of the Hebrew Bible and base text of Biblia Hebraica.',
    regions: [
      {
        id: 'leningrad-gen15-6',
        label: 'Left Column · Lines 5–7 — "Abram believed the LORD, and it was credited as righteousness"',
        originalWord: 'וְהֶאֱמִן בַּיהוָה וַיַּחְשְׁבֶהָ לּוֹ צְדָקָה',
        ancientLetters: 'והאמן ביהוה ויחשבה לו צדקה',
        transliteration: 'wəheʾĕmin baYHWH wayyaḥshəbehā lô ṣədāqāh',
        englishGloss: 'And he believed in the LORD, and He counted it to him as righteousness',
        englishPhraseMatch: 'believed the LORD',
        letterGuide:
          'Upper left column, lines 5–7: look at the bottom line of the box for "whʾmn byhwh wyḥšbh lw ṣdqh" ("and he believed in YHWH, and He counted it to him as righteousness").',
        box: { x: 14, y: 27, width: 18, height: 8 },
      },
    ],
  },
  {
    verseKeys: ['deuteronomy:33:1'],
    manuscriptId: 'aleppo-codex',
    imagePath: '/images/manuscripts/aleppo-codex.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Ben-Zvi Institute / aleppocodex.org',
    folioLabel: 'Aleppo Codex (Keter Aram Tzova) — Deuteronomy 33:1',
    scriptDescription:
      'c. 930 CE master Tiberian Masoretic codex vocalized by Aaron ben Asher, with small Masorah Parva notes between columns.',
    regions: [
      {
        id: 'aleppo-deut33-1',
        label: 'Right Column · Lines 7–9 — "This is the blessing that Moses pronounced"',
        originalWord: 'וְזֹאת הַבְּרָכָה אֲשֶׁר בֵּרַךְ מֹשֶׁה אִישׁ הָאֱלֹהִים',
        ancientLetters: 'וזאת הברכה אשר ברך משה איש האלהים',
        transliteration: 'wəzōʾt habbərākhāh ʾăsher bērak Mōsheh ʾîsh hāʾĕlōhîm',
        englishGloss: 'And this is the blessing with which Moses the man of God blessed',
        englishPhraseMatch: 'blessing that Moses',
        letterGuide:
          'Right column, directly beneath the blank line break and marginal "parashah" sign (פ): "wzʾt hbrkh ʾšr brk mšh ʾyš hʾlhym".',
        box: { x: 64, y: 28, width: 22, height: 8.5 },
      },
    ],
  },
  {
    verseKeys: ['deuteronomy:33:27'],
    manuscriptId: 'aleppo-codex',
    imagePath: '/images/manuscripts/aleppo-codex.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Ben-Zvi Institute / aleppocodex.org',
    folioLabel: 'Aleppo Codex (Keter Aram Tzova) — Deuteronomy 33:27',
    scriptDescription:
      'c. 930 CE Tiberian Square Hebrew in three columns, famous for the highest Masoretic vocalization precision.',
    regions: [
      {
        id: 'aleppo-deut33-27',
        label: 'Left Column · Lines 23–25 — "The eternal God is your dwelling place"',
        originalWord: 'מְעֹנָה אֱלֹהֵי קֶדֶם וּמִתַּחַת זְרֹעֹת עוֹלָם',
        ancientLetters: 'מענה אלהי קדם ומתחת זרעת עולם',
        transliteration: 'məʿōnāh ʾĕlōhê qedem ûmittaḥat zərōʿōt ʿôlām',
        englishGloss: 'a dwelling place is the eternal God, and underneath are the everlasting arms',
        englishPhraseMatch: 'eternal God',
        letterGuide:
          'Lower left column: read right-to-left "mʿnh ʾlhy qdm wmtḥt zrʿt ʿwlm" ("the eternal God is a dwelling place, and underneath are everlasting arms").',
        box: { x: 8, y: 76, width: 23, height: 8 },
      },
    ],
  },

  // =========================================================================
  // NEW TESTAMENT — EARLY PAPYRI, GREAT UNCIALS, QUEEN OF THE MINUSCULES
  // =========================================================================
  {
    verseKeys: ['matthew:1:1', 'matthew:1:2'],
    manuscriptId: 'p1',
    imagePath: '/images/manuscripts/p1.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Penn Museum, University of Pennsylvania',
    folioLabel: 'Papyrus 𝔓1 (P.Oxy. 2) Recto — Matthew 1:1–2',
    scriptDescription:
      'c. 250 CE Koine Greek literary hand on papyrus, written in scriptio continua (no word spaces) with overbars marking sacred abbreviations (nomina sacra).',
    regions: [
      {
        id: 'p1-book-genealogy',
        label: 'v. 1 · Line 1 Left — "The book of the genealogy"',
        originalWord: 'βίβλος γενέσεως',
        ancientLetters: 'ΒΙΒΛΟΣΓΕΝΕΣΕΩΣ',
        transliteration: 'biblos geneseōs',
        englishGloss: 'record/book of the genealogy',
        englishPhraseMatch: 'genealogy',
        letterGuide:
          'Top intact line right under the page number "α": read left-to-right "ΒΙΒΛΟΣΓΕΝΕΣΕΩΣ" in bold rounded uncial letters.',
        box: { x: 24, y: 9, width: 29, height: 4 },
      },
      {
        id: 'p1-nomina-sacra',
        label: 'v. 1 · Line 1 Right — "of Jesus Christ, son of David" (ΙΥ ΧΥ ΥΥ)',
        originalWord: 'Ἰησοῦ Χριστοῦ υἱοῦ Δαυίδ',
        ancientLetters: 'ΙΥΧΥΥΥΔΑΥΙΔ',
        transliteration: 'Iēsou Christou huiou Dauid',
        englishGloss: 'of Jesus Christ, son of David',
        englishPhraseMatch: 'Jesus Christ, the son of David',
        letterGuide:
          'Right half of line 1: spot the horizontal scribal overbars above "ΙΥ ΧΥ ΥΥ"—early Christian shorthand (nomina sacra) for Jesus, Christ, and Son!',
        box: { x: 52, y: 9, width: 25, height: 4 },
      },
      {
        id: 'p1-abraham-isaac',
        label: 'v. 2 · Lines 2–3 — "Abraham fathered Isaac; Isaac fathered Jacob"',
        originalWord: 'Ἀβραὰμ ἐγέννησεν τὸν Ἰσαάκ',
        ancientLetters: 'ΑΒΡΑΑΜΔΕΕΓΕΝΝΗΣΕΝΤΟΝΙΣΑΑΚ',
        transliteration: 'Abraam de egennēsen ton Isaak',
        englishGloss: 'Abraham was the father of Isaac',
        englishPhraseMatch: 'father of Isaac',
        letterGuide:
          'Lines 2–3 directly beneath: "ΑΒΡΑΑΜ" begins line 2 and "ΙΣΑΑΚ" begins line 3, linking the genealogy without spaces.',
        box: { x: 24, y: 12.5, width: 52, height: 6.5 },
      },
    ],
  },
  {
    verseKeys: ['matthew:1:23'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/codex-vaticanus.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Vat.gr.1209)',
    folioLabel: 'Codex Vaticanus (B / 03) — Matthew 1:23',
    scriptDescription:
      'c. 325–350 CE crisp three-column Biblical Majuscule on fine vellum parchment, written in continuous uppercase letters.',
    regions: [
      {
        id: 'vat-matt1-virgin',
        label: 'Col. 1 · Lines 4–6 — "Behold, the virgin shall conceive and bear a son"',
        originalWord: 'ἰδοὺ ἡ παρθένος ἐν γαστρὶ ἕξει καὶ τέξεται υἱόν',
        ancientLetters: 'ΙΔΟΥΗΠΑΡΘΕΝΟΣΕΝΓΑΣΤΡΙΕΞΕΙΚΑΙΤΕΞΕΤΑΙΥΙΟΝ',
        transliteration: 'idou hē parthenos en gastri hexei kai texetai huion',
        englishGloss: 'Behold, the virgin will be with child and give birth to a son',
        englishPhraseMatch: 'virgin will be with child',
        letterGuide:
          'Left column, lines 4–6 from the top: clean square uncials reading "ΙΔΟΥ Η ΠΑΡΘΕΝΟΣ ΕΝ ΓΑΣΤΡΙ ΕΞΕΙ".',
        box: { x: 17, y: 17, width: 18, height: 7 },
      },
      {
        id: 'vat-matt1-immanuel',
        label: 'Col. 1 · Lines 7–10 — "Immanuel (which means, God with us)"',
        originalWord: 'Ἐμμανουήλ ὅ ἐστιν μεθερμηνευόμενον μεθ’ ἡμῶν ὁ θεός',
        ancientLetters: 'ΕΜΜΑΝΟΥΗΛΟΕΣΤΙΝΜΕΘΕΡΜΗΝΕΥΟΜΕΝΟΝΜΕΘΗΜΩΝΟΘΣ',
        transliteration: 'Emmanouēl ho estin methermēneuomenon meth’ hēmōn ho theos',
        englishGloss: 'Immanuel, which means God with us',
        englishPhraseMatch: 'Immanuel',
        letterGuide:
          'Lines 7–10 just below: ends with "ΜΕΘ ΗΜΩΝ Ο ΘΣ" ("with us, God"), using the two-letter nomen sacrum ΘΣ with overbar.',
        box: { x: 17, y: 23.5, width: 18, height: 8 },
      },
    ],
  },
  {
    verseKeys: ['matthew:6:11', 'matthew:6:12', 'matthew:6:13'],
    manuscriptId: 'codex-sinaiticus',
    imagePath: '/images/manuscripts/codex-sinaiticus.jpg',
    imageCredit: 'Wikimedia Commons (CC BY-SA 4.0) — British Library / Codex Sinaiticus Project',
    folioLabel: 'Codex Sinaiticus (א / 01) — The Lord’s Prayer (Matt 6:11–13)',
    scriptDescription:
      'c. 330–360 CE Biblical Majuscule on parchment. Notice Matthew 6:13 ends at "deliver us from evil" without the later liturgical doxology.',
    regions: [
      {
        id: 'sin-matt6-bread',
        label: 'v. 11 · Col. 2 Top — "Give us today our daily bread"',
        originalWord: 'τὸν ἄρτον ἡμῶν τὸν ἐπιούσιον δὸς ἡμῖν σήμερον',
        ancientLetters: 'ΤΟΝΕΠΙΟΥΣΙΟΝΔΟΣΗΜΙΝΣΗΜΕΡΟΝ',
        transliteration: 'ton epiousion dos hēmin sēmeron',
        englishGloss: 'our daily [bread] give us today',
        englishPhraseMatch: 'daily bread',
        letterGuide:
          'Top of the right column (highlighted bright parchment): lines 1–2 clearly show "ΤΟΝ ΕΠΙΟΥΣΙΟΝ ΔΟΣ ΗΜΙΝ ΣΗΜΕΡΟΝ".',
        box: { x: 53, y: 2, width: 41, height: 6 },
      },
      {
        id: 'sin-matt6-debts',
        label: 'v. 12 · Col. 2 Lines 3–4 — "and forgive us our debts"',
        originalWord: 'καὶ ἄφες ἡμῖν τὰ ὀφειλήματα ἡμῶν',
        ancientLetters: 'ΚΑΙΑΦΕΣΗΜΙΝΤΑΟΦΙΛΗΜΑΤΑΗΜΩΝ',
        transliteration: 'kai aphes hēmin ta opheilēmata hēmōn',
        englishGloss: 'and forgive us our debts',
        englishPhraseMatch: 'forgive us our debts',
        letterGuide:
          'Lines 3–4 of the right column: "ΚΑΙ ΑΦΕΣ ΗΜΙΝ ΤΑ ΟΦΙΛΗΜΑΤΑ ΗΜΩΝ".',
        box: { x: 53, y: 7, width: 41, height: 7 },
      },
      {
        id: 'sin-matt6-deliver',
        label: 'v. 13 · Col. 2 Lines 8–11 — "lead us not into temptation, but deliver us from evil"',
        originalWord: 'καὶ μὴ εἰσενέγκῃς ἡμᾶς εἰς πειρασμόν, ἀλλὰ ῥῦσαι ἡμᾶς ἀπὸ τοῦ πονηροῦ',
        ancientLetters: 'ΚΑΙΜΗΕΙΣΕΝΕΓΚΗΣΗΜΑΣΕΙΣΠΙΡΑΣΜΟΝΑΛΛΑΡΥΣΑΙΗΜΑΣΑΠΟΤΟΥΠΟΝΗΡΟΥ',
        transliteration: 'kai mē eisenenkēs hēmas eis peirasmon alla rhysai hēmas apo tou ponērou',
        englishGloss: 'and do not lead us into temptation, but deliver us from the evil one',
        englishPhraseMatch: 'deliver us from the evil one',
        letterGuide:
          'Lines 8–11 at the bottom of the highlighted box: after "ΑΠΟ ΤΟΥ ΠΟΝΗΡΟΥ" ("from the evil one"), the next verse immediately begins "ΕΑΝ ΓΑΡ ΑΦΗΤΕ..." (Matt 6:14) with no doxology!',
        box: { x: 53, y: 17, width: 41, height: 8.5 },
      },
    ],
  },
  {
    verseKeys: ['mark:16:8'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-mark16.jpg',
    imageCredit: 'Biblioteca Apostolica Vaticana (DigiVatLib, Vat.gr.1209 p. 1303)',
    folioLabel: 'Codex Vaticanus (B / 03) p. 1303 — Ending of Mark at 16:8',
    scriptDescription:
      'c. 325–350 CE three-column Biblical Majuscule. Mark stops at 16:8 ("they were afraid") followed by an unprecedented blank third column!',
    regions: [
      {
        id: 'vat-mark16-afraid',
        label: 'Col. 2 · Lines 30–36 — "they said nothing to anyone, for they were afraid"',
        originalWord: 'καὶ οὐδενὶ οὐδὲν εἶπον· ἐφοβοῦντο γάρ',
        ancientLetters: 'ΚΑΙΟΥΔΕΝΙΟΥΔΕΝΕΙΠΟΝΕΦΟΒΟΥΝΤΟΓΑΡ',
        transliteration: 'kai oudeni ouden eipon ephobounto gar',
        englishGloss: 'and they said nothing to anyone, for they were afraid',
        englishPhraseMatch: 'in their fear',
        letterGuide:
          'Bottom of the middle column: read "ΕΦΟΒΟΥΝΤΟ ΓΑΡ" ("for they were afraid") followed by decorative dots and the book title "ΚΑΤΑ ΜΑΡΚΟΝ".',
        box: { x: 42, y: 56, width: 19, height: 10 },
      },
      {
        id: 'vat-mark16-blank-col',
        label: 'Col. 3 · Famous Blank Column (vv. 9–20 omitted)',
        originalWord: '[κατὰ Μᾶρκον — στήλη κενή]',
        ancientLetters: 'ΚΑΤΑΜΑΡΚΟΝ',
        transliteration: 'Kata Markon',
        englishGloss: 'According to Mark (blank column left by scribe)',
        englishPhraseMatch: 'did not say a word',
        letterGuide:
          'Unlike anywhere else in Codex Vaticanus, the scribe left the entire third column blank—likely aware of the longer ending (vv. 9–20) without having it in his exemplar.',
        box: { x: 63, y: 19, width: 20, height: 55 },
      },
    ],
  },
  {
    verseKeys: ['mark:16:15'],
    manuscriptId: 'codex-washingtonianus',
    imagePath: '/images/manuscripts/folios/washingtonianus-mk16.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Freer Gallery of Art, Smithsonian (Codex W / 032)',
    folioLabel: 'Codex Washingtonianus (W / 032) — Mark 16:14–15 (+ Freer Logion)',
    scriptDescription:
      'c. 400 CE sloping Greek uncial on parchment from Egypt, uniquely preserving the Longer Ending of Mark with the interpolated "Freer Logion."',
    regions: [
      {
        id: 'w032-mark16-15',
        label: 'Lines 24–27 — "Go into all the world and proclaim the gospel"',
        originalWord: 'πορευθέντες εἰς τὸν κόσμον ἅπαντα κηρύξατε τὸ εὐαγγέλιον πάσῃ τῇ κτίσει',
        ancientLetters: 'ΠΟΡΕΥΘΕΝΤΕΣΕΙΣΤΟΝΚΟΣΜΟΝΑΠΑΝΤΑΚΗΡΥΞΑΤΕΤΟΕΥΑΓΓΕΛΙΟΝΠΑΣΗΤΗΚΤΙΣΕΙ',
        transliteration: 'poreuthentes eis ton kosmon hapanta kēryxate to euangelion pasē tē ktisei',
        englishGloss: 'Go into all the world and preach the gospel to all creation',
        englishPhraseMatch: 'Go into all the world',
        letterGuide:
          'Near the bottom of the page (lines 24–27), right after the unique Freer Logion dialogue, read "ΑΛΛΑ ΠΟΡΕΥΘΕΝΤΕΣ ΕΙΣ ΤΟΝ ΚΟΣΜΟΝ ΑΠΑΝΤΑ".',
        box: { x: 8, y: 76.5, width: 78, height: 9.5 },
      },
    ],
  },
  {
    verseKeys: ['luke:14:11'],
    manuscriptId: 'p75',
    imagePath: '/images/manuscripts/p75.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Hanna Papyrus 1)',
    folioLabel: 'Papyrus 𝔓75 (Hanna Papyrus 1) — Luke 14:11',
    scriptDescription:
      'c. 175–225 CE crisp vertical Alexandrian uncial hand on papyrus—a remarkably close textual twin to Codex Vaticanus.',
    regions: [
      {
        id: 'p75-luke14-11',
        label: 'Lines 26–29 — "everyone who exalts himself will be humbled"',
        originalWord: 'ὅτι πᾶς ὁ ὑψῶν ἑαυτὸν ταπεινωθήσεται καὶ ὁ ταπεινῶν ἑαυτὸν ὑψωθήσεται',
        ancientLetters: 'ΟΤΙΠΑΣΟΥΨΩΝΕΑΥΤΟΝΤΑΠΕΙΝΩΘΗΣΕΤΑΙΚΑΙΟΤΑΠΕΙΝΩΝΕΑΥΤΟΝΥΨΩΘΗΣΕΤΑΙ',
        transliteration: 'hoti pas ho hypsōn heauton tapeinōthēsetai kai ho tapeinōn heauton hypsōthēsetai',
        englishGloss: 'for everyone who exalts himself will be humbled, and he who humbles himself will be exalted',
        englishPhraseMatch: 'exalts himself will be humbled',
        letterGuide:
          'Lower third of the papyrus column (lines 26–29): spot "ΟΤΙ ΠΑΣ Ο ΥΨΩΝ ΕΑΥΤΟΝ ΤΑΠΕΙΝΩΘΗΣΕΤΑΙ" in neat upright uncials.',
        box: { x: 19, y: 63.5, width: 64, height: 8.5 },
      },
    ],
  },
  {
    verseKeys: ['john:1:1'],
    manuscriptId: 'p66',
    imagePath: '/images/manuscripts/folios/p66-john1-strip.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Fondation Martin Bodmer (P.Bodmer II, fol. 1r)',
    folioLabel: 'Papyrus 𝔓66 (P.Bodmer II) fol. 1r — John 1:1',
    scriptDescription:
      'c. 200 CE Reformed Literary Majuscule on papyrus, written without word spaces (scriptio continua) under the Gospel title.',
    regions: [
      {
        id: 'p66-title',
        label: 'Title Line — "Gospel According to John"',
        originalWord: 'Εὐαγγέλιον κατὰ Ἰωάννην',
        ancientLetters: 'ΕΥΑΓΓΕΛΙΟΝΚΑΤΑΙΩΑΝΝΗΝ',
        transliteration: 'Euangelion kata Iōannēn',
        englishGloss: 'Gospel according to John',
        englishPhraseMatch: 'In the beginning',
        letterGuide:
          'Top header line above the main column: "ΕΥΑΓΓΕΛΙΟΝ ΚΑΤΑ ΙΩΑΝΝΗΝ" marks the very opening leaf of the codex.',
        box: { x: 33, y: 5, width: 62, height: 32 },
      },
      {
        id: 'p66-in-beginning',
        label: 'Line 1 Left — "In the beginning" (ΕΝ ΑΡΧΗ)',
        originalWord: 'Ἐν ἀρχῇ',
        ancientLetters: 'ΕΝΑΡΧΗ',
        transliteration: 'en archē',
        englishGloss: 'In [the] beginning',
        englishPhraseMatch: 'In the beginning',
        letterGuide:
          'Very first six letters of the main text on the left: "Ε Ν Α Ρ Χ Η" (the initial E sits at the left margin).',
        box: { x: 18, y: 45, width: 17, height: 24 },
      },
      {
        id: 'p66-was-word',
        label: 'Line 1 Center — "was the Word" (ΗΝ Ο ΛΟΓΟΣ)',
        originalWord: 'ἦν ὁ λόγος',
        ancientLetters: 'ΗΝΟΛΟΓΟΣ',
        transliteration: 'ēn ho logos',
        englishGloss: 'was the Word',
        englishPhraseMatch: 'was the Word',
        letterGuide:
          'Directly right of ΕΝΑΡΧΗ on line 1: "ΗΝ Ο ΛΟΓΟΣ"—note the triangular Λ (lambda) and round Ο (omicron) of ΛΟΓΟΣ.',
        box: { x: 35, y: 45, width: 23, height: 24 },
      },
      {
        id: 'p66-and-god-word',
        label: 'Line 2 Left — "and the Word was God" (ΚΑΙ ΘΣ ΗΝ Ο ΛΟΓΟΣ)',
        originalWord: 'καὶ θεὸς ἦν ὁ λόγος',
        ancientLetters: 'ΚΑΙΘΣΗΝΟΛΟΓΟΣ',
        transliteration: 'kai theos ēn ho logos',
        englishGloss: 'and God was the Word',
        englishPhraseMatch: 'the Word was God',
        letterGuide:
          'Start of line 2: "ΚΑΙ ΘΣ ΗΝ Ο ΛΟΓΟΣ" with an overbar above ΘΣ (early Christian abbreviation for "God"!).',
        box: { x: 18, y: 69, width: 35, height: 24 },
      },
    ],
  },
  {
    verseKeys: ['john:1:1'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-john1.jpg',
    imageCredit: 'Biblioteca Apostolica Vaticana (DigiVatLib, Vat.gr.1209 p. 1349)',
    folioLabel: 'Codex Vaticanus (B / 03) p. 1349 — John 1:1',
    scriptDescription:
      'c. 325–350 CE Biblical Majuscule on parchment. Column 2 closes Luke ("ΚΑΤΑ ΛΟΥΚΑΝ") and Column 3 opens John with a later illuminated E.',
    regions: [
      {
        id: 'vat-john1-heading',
        label: 'Col. 3 Header — "+ According to John +"',
        originalWord: 'Κατὰ Ἰωάνην',
        ancientLetters: 'ΚΑΤΑΙΩΑΝΗΝ',
        transliteration: 'Kata Iōanēn',
        englishGloss: 'According to John',
        englishPhraseMatch: 'In the beginning',
        letterGuide:
          'Top right margin above the three red crosses: "+ ΚΑΤΑ ΙΩΑΝΗΝ +" introduces John’s Gospel.',
        box: { x: 64, y: 6, width: 17, height: 4.5 },
      },
      {
        id: 'vat-john1-text',
        label: 'Col. 3 · Lines 1–4 — "In the beginning was the Word... and the Word was God"',
        originalWord: 'Ἐν ἀρχῇ ἦν ὁ λόγος, καὶ ὁ λόγος ἦν πρὸς τὸν θεόν, καὶ θεὸς ἦν ὁ λόγος',
        ancientLetters: 'ΕΝΑΡΧΗΗΝΟΛΟΓΟΣΚΑΙΟΛΟΓΟΣΗΝΠΡΟΣΤΟΝΘΝΚΑΙΘΣΗΝΟΛΟΓΟΣ',
        transliteration: 'En archē ēn ho logos kai ho logos ēn pros ton theon kai theos ēn ho logos',
        englishGloss: 'In the beginning was the Word, and the Word was with God, and the Word was God',
        englishPhraseMatch: 'the Word was with God',
        letterGuide:
          'Top four lines of the right column beside the large decorated blue/gold Ε: notice "ΘΝ" and "ΘΣ" abbreviated with horizontal overbars.',
        box: { x: 62, y: 17, width: 21, height: 8.5 },
      },
    ],
  },
  {
    verseKeys: ['john:1:1'],
    manuscriptId: 'codex-bezae',
    imagePath: '/images/manuscripts/codex-bezae.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Cambridge University Library (Codex Bezae D / 05)',
    folioLabel: 'Codex Bezae (D / 05) — John 1:1 (Sense-line Greek Uncial)',
    scriptDescription:
      'c. 400 CE Western bilingual (Greek/Latin) parchment codex arranged in readable "sense lines" (cola et commata).',
    regions: [
      {
        id: 'bezae-john1-line1',
        label: 'Line 1 — "In the beginning was the Word, and the Word was with God"',
        originalWord: 'Ἐν ἀρχῇ ἦν ὁ λόγος καὶ ὁ λόγος ἦν πρὸς τὸν θεόν',
        ancientLetters: 'ΕΝΑΡΧΗΗΝΟΛΟΓΟΣΚΑΙΟΛΟΓΟΣΗΝΠΡΟΣΤΟΝΘΝ',
        transliteration: 'En archē ēn ho logos kai ho logos ēn pros ton theon',
        englishGloss: 'In the beginning was the Word, and the Word was with God',
        englishPhraseMatch: 'Word was with God',
        letterGuide:
          'Very first line across the top of the parchment page: bold 5th-century uncials ending in "ΠΡΟΣ ΤΟΝ ΘΝ" with a space separating the clauses.',
        box: { x: 3, y: 10.5, width: 83, height: 4.5 },
      },
      {
        id: 'bezae-john1-line2',
        label: 'Line 2 — "and the Word was God"',
        originalWord: 'καὶ θεὸς ἦν ὁ λόγος',
        ancientLetters: 'ΚΑΙΘΣΗΝΟΛΟΓΟΣ',
        transliteration: 'kai theos ēn ho logos',
        englishGloss: 'and God was the Word',
        englishPhraseMatch: 'the Word was God',
        letterGuide:
          'Start of line 2: "ΚΑΙ ΘΣ ΗΝ Ο ΛΟΓΟΣ" directly below "ΕΝ ΑΡΧΗ".',
        box: { x: 3, y: 14.5, width: 83, height: 4.5 },
      },
    ],
  },
  {
    verseKeys: ['john:18:31', 'john:18:32', 'john:18:33'],
    manuscriptId: 'p52',
    imagePath: '/images/manuscripts/p52.jpg',
    imageCredit: 'Wikimedia Commons (CC BY-SA 4.0, RylandsImaging) — John Rylands Library, Manchester',
    folioLabel: 'P.Rylands Gk. 457 (𝔓52) Recto — John 18:31–33',
    scriptDescription:
      'c. 125 CE Roman-period Koine Greek literary hand—the oldest surviving physical fragment of the New Testament.',
    regions: [
      {
        id: 'p52-jews-to-us',
        label: 'v. 31 · Line 1 — "The Jews [said], ‘To us [it is not lawful]’"',
        originalWord: 'οἱ Ἰουδαῖοι· ἡμῖν',
        ancientLetters: 'ΟΙΙΟΥΔΑΙΟΙΗΜΕΙΝ',
        transliteration: 'hoi Ioudaioi hēmin',
        englishGloss: 'the Jews: to us',
        englishPhraseMatch: 'the Jews',
        letterGuide:
          'Top intact line of text: "ΟΙ ΙΟΥΔΑΙΟΙ" sits left of the vertical papyrus gap and "ΗΜΕΙ[Ν]" ("to us") sits on the upper-right tab.',
        box: { x: 36, y: 30, width: 53, height: 7.5 },
      },
      {
        id: 'p52-no-one-word',
        label: 'vv. 31–32 · Line 2 — "‘[to kill] anyone,’ so that the word..."',
        originalWord: 'οὐδένα· ἵνα ὁ λόγος',
        ancientLetters: 'ΟΥΔΕΝΑΙΝΑΟΛΟΓ',
        transliteration: 'oudena hina ho logos',
        englishGloss: 'anyone, so that the word',
        englishPhraseMatch: 'anyone',
        letterGuide:
          'Second line: very clear "ΟΥΔΕΝΑ ΙΝΑ Ο ΛΟΓ[ΟΣ]" ("no one; so that the word...") stretching straight across the fragment.',
        box: { x: 33, y: 38, width: 56, height: 7.5 },
      },
      {
        id: 'p52-signifying',
        label: 'v. 32 · Line 3 — "[which he] spoke, signifying"',
        originalWord: 'εἶπεν σημαίνων',
        ancientLetters: 'ΙΠΕΝΣΗΜΑΙΝΩ',
        transliteration: 'eipen sēmainōn',
        englishGloss: 'he spoke, indicating/signifying',
        englishPhraseMatch: 'spoken',
        letterGuide:
          'Third line: read "[Ε]ΙΠΕΝ ΣΗΜΑΙΝΩ[Ν]" ("he spoke, signifying [by what death]").',
        box: { x: 34, y: 46, width: 48, height: 7 },
      },
      {
        id: 'p52-die-entered',
        label: 'vv. 32–33 · Line 4 — "[to] die. Entered [again]"',
        originalWord: 'ἀποθνῄσκειν· εἰσῆλθεν',
        ancientLetters: 'ΘΝΗΣΚΕΙΝΕΙΣΗ',
        transliteration: 'apothnēskein eisēlthen',
        englishGloss: 'to die. Entered',
        englishPhraseMatch: 'going to die',
        letterGuide:
          'Fourth line: "[ΑΠΟ]ΘΝΗΣΚΕΙΝ ΕΙΣΗ[ΛΘΕΝ]" bridges the end of v. 32 directly into v. 33.',
        box: { x: 35, y: 54, width: 46, height: 7 },
      },
      {
        id: 'p52-praetorium',
        label: 'v. 33 · Line 5 — "[Praeto]rium [again] Pilate"',
        originalWord: 'εἰς τὸ πραιτώριον πάλιν ὁ Πιλᾶτος',
        ancientLetters: 'ΡΙΟΝΟΠΙ',
        transliteration: 'praitōrion ho Pilatos',
        englishGloss: 'Praetorium... Pilate',
        englishPhraseMatch: 'Praetorium',
        letterGuide:
          'Fifth line on the narrow lower stem: clear letters "ΡΙΟΝ Ο Π" from "[πραιτώ]ριον ὁ Π[ιλᾶτος]".',
        box: { x: 35, y: 62, width: 30, height: 7 },
      },
    ],
  },
  {
    verseKeys: ['john:18:37', 'john:18:38'],
    manuscriptId: 'p52',
    imagePath: '/images/manuscripts/folios/p52-verso.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — John Rylands Library, Manchester (P.Ryl. Gk. 457 Verso)',
    folioLabel: 'P.Rylands Gk. 457 (𝔓52) Verso — John 18:37–38',
    scriptDescription:
      'c. 125 CE back side (verso) of the same codex leaf, proving 𝔓52 came from an early two-sided codex rather than a single-sided scroll.',
    regions: [
      {
        id: 'p52v-born',
        label: 'v. 37 · Line 1 — "for this I have been born"',
        originalWord: 'εἰς τοῦτο γεγέννημαι',
        ancientLetters: 'ΤΟΥΤΟΓΕΓΕΝΝΗΜΑΙ',
        transliteration: 'eis touto gegennēmai',
        englishGloss: 'for this I have been born',
        englishPhraseMatch: 'I was born',
        letterGuide:
          'Top visible line on the verso: "ΤΟ Γ[ΕΓΕ]Ν[ΝΗΜ]ΑΙ" from Jesus’ answer to Pilate.',
        box: { x: 6, y: 29, width: 74, height: 7 },
      },
      {
        id: 'p52v-testify',
        label: 'v. 37 · Line 2 — "to testify"',
        originalWord: 'ἵνα μαρτυρήσω',
        ancientLetters: 'ΙΝΑΜΑΡΤΥΡΗΣΩ',
        transliteration: 'hina martyrēsō',
        englishGloss: 'that I might testify',
        englishPhraseMatch: 'testify to the truth',
        letterGuide:
          'Second line: very clear "ΙΝΑ ΜΑΡΤ[ΥΡΗΣΩ]" ("in order that I might bear witness").',
        box: { x: 6, y: 37, width: 73, height: 7 },
      },
      {
        id: 'p52v-truth',
        label: 'v. 37 · Line 3 — "to the truth" (ΤΗΣ ΑΛΗΘΕΙΑΣ)',
        originalWord: 'τῇ ἀληθείᾳ',
        ancientLetters: 'ΤΗΣΑΛΗΘΕΙΑΣ',
        transliteration: 'tēs alētheias',
        englishGloss: 'of/to the truth',
        englishPhraseMatch: 'truth',
        letterGuide:
          'Third line: unmistakable rounded letters "ΤΗΣ ΑΛΗΘΕ[ΙΑΣ]" right across the middle of the papyrus!',
        box: { x: 18, y: 45, width: 62, height: 7 },
      },
      {
        id: 'p52v-pilate-asks',
        label: 'v. 38 · Line 4 — "Pilate said to him"',
        originalWord: 'λέγει αὐτῷ ὁ Πιλᾶτος',
        ancientLetters: 'ΛΕΓΕΙΑΥΤΩ',
        transliteration: 'legei autō',
        englishGloss: 'he said to him',
        englishPhraseMatch: 'What is truth',
        letterGuide:
          'Fourth line: "ΛΕΓΕΙ ΑΥΤΩ" introduces Pilate’s famous question "What is truth?"',
        box: { x: 17, y: 53, width: 60, height: 7 },
      },
    ],
  },
  {
    verseKeys: ['romans:11:26'],
    manuscriptId: 'p46',
    imagePath: '/images/manuscripts/p46.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Chester Beatty Library, Dublin (BP II ff. 15 & 90)',
    folioLabel: 'Papyrus 𝔓46 (P.Chester Beatty II) fol. 15v — Romans 11:26',
    scriptDescription:
      'c. 200 CE reformed literary hand on papyrus—oldest surviving codex of Paul’s letters.',
    regions: [
      {
        id: 'p46-rom11-26',
        label: 'Left Leaf · Lines 8–10 — "and in this way all Israel will be saved"',
        originalWord: 'καὶ οὕτως πᾶς Ἰσραὴλ σωθήσεται, καθὼς γέγραπται· ἥξει ἐκ Σιὼν ὁ ῥυόμενος',
        ancientLetters: 'ΚΑΙΟΥΤΩΣΠΑΣΙΣΡΑΗΛΣΩΘΗΣΕΤΑΙΚΑΘΩΣΓΕΓΡΑΠΤΑΙΗΞΕΙΕΚΣΙΩΝΟΡΥΟΜΕΝΟΣ',
        transliteration: 'kai houtōs pas Israēl sōthēsetai kathōs gegraptai hēxei ek Siōn ho rhyomenos',
        englishGloss: 'and so all Israel will be saved, as it is written: The Deliverer will come from Zion',
        englishPhraseMatch: 'all Israel will be saved',
        letterGuide:
          'Left-hand papyrus page, lines 8–10: read "ΚΑΙ ΟΥΤΩΣ ΠΑΣ ΙΣΡΑΗΛ ΣΩΘΗΣΕΤΑΙ ΚΑΘΩΣ ΓΕΓΡΑΠΤΑΙ".',
        box: { x: 10, y: 40.5, width: 37, height: 8 },
      },
    ],
  },
  {
    verseKeys: ['philippians:4:19'],
    manuscriptId: 'p46',
    imagePath: '/images/manuscripts/p46.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Chester Beatty Library, Dublin (BP II ff. 15 & 90)',
    folioLabel: 'Papyrus 𝔓46 (P.Chester Beatty II) fol. 90r — Philippians 4:19',
    scriptDescription:
      'c. 200 CE single-quire Pauline papyrus codex; folio 90 shows the end of Philippians flowing straight into Colossians.',
    regions: [
      {
        id: 'p46-phil4-19',
        label: 'Right Leaf · Lines 10–12 — "my God will supply all your needs"',
        originalWord: 'ὁ δὲ θεός μου πληρώσει πᾶσαν χρείαν ὑμῶν κατὰ τὸ πλοῦτος αὐτοῦ',
        ancientLetters: 'ΟΔΕΘΣΜΟΥΠΛΗΡΩΣΕΙΠΑΣΑΝΧΡΕΙΑΝΥΜΩΝΚΑΤΑΤΟΠΛΟΥΤΟΣΑΥΤΟΥ',
        transliteration: 'ho de theos mou plērōsei pasan chreian hymōn kata to ploutos autou',
        englishGloss: 'And my God will supply every need of yours according to His riches',
        englishPhraseMatch: 'God will supply all your needs',
        letterGuide:
          'Right-hand papyrus page, middle: note the tiny curved breathing/paragraph hook just before "Ο ΔΕ ΘΣ ΜΟΥ ΠΛΗΡΩΣΕΙ ΠΑΣΑΝ ΧΡΕΙΑΝ ΥΜΩΝ".',
        box: { x: 51, y: 42.5, width: 37, height: 7.5 },
      },
    ],
  },
  {
    verseKeys: ['colossians:1:1'],
    manuscriptId: 'p46',
    imagePath: '/images/manuscripts/p46.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Chester Beatty Library, Dublin (BP II ff. 15 & 90)',
    folioLabel: 'Papyrus 𝔓46 (P.Chester Beatty II) fol. 90r — Colossians 1:1',
    scriptDescription:
      'c. 200 CE Pauline codex; notice the centered epistle heading "ΠΡΟΣ ΚΟΛΑΣΣΑΕΙΣ" separating Philippians and Colossians.',
    regions: [
      {
        id: 'p46-col1-1',
        label: 'Right Leaf Bottom — "To the Colossians: Paul, an apostle of Christ Jesus"',
        originalWord: 'Πρὸς Κολασσαεῖς · Παῦλος ἀπόστολος Χριστοῦ Ἰησοῦ',
        ancientLetters: 'ΠΡΟΣΚΟΛΑΣΣΑΕΙΣΠΑΥΛΟΣΑΠΟΣΤΟΛΟΣΧΡΥΙΗΣ',
        transliteration: 'Pros Kolassaeis · Paulos apostolos Christou Iēsou',
        englishGloss: 'To the Colossians: Paul, an apostle of Christ Jesus',
        englishPhraseMatch: 'Paul, an apostle of Christ Jesus',
        letterGuide:
          'Bottom of the right-hand leaf under the horizontal divider line: centered heading "ΠΡΟΣ ΚΟΛΑΣΣΑΕΙΣ" followed by "ΠΑΥΛΟΣ ΑΠΟΣΤΟΛΟΣ ΧΡΥ ΙΗΣ".',
        box: { x: 51, y: 72, width: 35, height: 11 },
      },
    ],
  },
  {
    verseKeys: ['romans:16:25'],
    manuscriptId: 'minuscule-33',
    imagePath: '/images/manuscripts/minuscule-33.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Bibliothèque nationale de France (BnF Gr. 14)',
    folioLabel: 'Minuscule 33 ("Queen of the Minuscules") — Romans 16:25',
    scriptDescription:
      '9th-century CE early Greek cursive/minuscule on parchment with accents, breathings, and word spacing—preserving Alexandrian readings.',
    regions: [
      {
        id: 'm33-rom16-25',
        label: 'Lines 20–22 — "Now to Him who is able to strengthen you by my gospel"',
        originalWord: 'Τῷ δὲ δυναμένῳ ὑμᾶς στηρίξαι κατὰ τὸ εὐαγγέλιόν μου',
        ancientLetters: 'ΤΩΔΕΔΥΝΑΜΕΝΩΥΜΑΣΣΤΗΡΙΞΑΙΚΑΤΑΤΟΕΥΑΓΓΕΛΙΟΝΜΟΥ',
        transliteration: 'Tō de dynamenō hymas stērixai kata to euangelion mou',
        englishGloss: 'To Him who is able to strengthen you according to my gospel',
        englishPhraseMatch: 'able to strengthen you',
        letterGuide:
          'Lower fourth of the parchment page above the wavy closing border: Minuscule 33 places the doxology here at Romans 16:25–27 rather than after chapter 14!',
        box: { x: 9, y: 75, width: 82, height: 11 },
      },
    ],
  },
  {
    verseKeys: ['1-corinthians:13:3'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-1cor13.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Vat.gr.1209)',
    folioLabel: 'Codex Vaticanus (B / 03) — 1 Corinthians 13:3',
    scriptDescription:
      'c. 325–350 CE Biblical Majuscule. Preserves "ΚΑΥΧΗΣΩΜΑΙ" ("that I may boast") rather than the later "burned" (καυθήσωμαι) variant.',
    regions: [
      {
        id: 'vat-1cor13-3',
        label: 'Col. 2 Bottom — "give my body that I may boast" (ΚΑΥΧΗΣΩΜΑΙ)',
        originalWord: 'κἂν παραδῶ τὸ σῶμά μου ἵνα καυχήσωμαι, ἀγάπην δὲ μὴ ἔχω, οὐδὲν ὠφελοῦμαι',
        ancientLetters: 'ΚΑΝΠΑΡΑΔΩΤΟΣΩΜΑΜΟΥΙΝΑΚΑΥΧΗΣΩΜΑΙ',
        transliteration: 'kan paradō to sōma mou hina kauchēsōmai',
        englishGloss: 'and if I deliver my body so that I may boast',
        englishPhraseMatch: 'surrender of my body',
        letterGuide:
          'Bottom of the center column: lines 3–4 read "ΠΑΡΑΔΩ ΤΟ ΣΩΜΑ ΜΟΥ ΙΝΑ ΚΑΥΧΗΣΩΜΑΙ" ("that I may boast")—followed by "ΑΓΑΠΗΝ ΔΕ ΜΗ ΕΧΩ ΟΥΔΕΝ ΩΦΕΛΟΥΜΑΙ" ("but have not love, I gain nothing").',
        box: { x: 35, y: 76.5, width: 30, height: 11.5 },
      },
    ],
  },
  {
    verseKeys: ['1-corinthians:13:4'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-1cor13.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Vat.gr.1209)',
    folioLabel: 'Codex Vaticanus (B / 03) — 1 Corinthians 13:4',
    scriptDescription:
      'c. 325–350 CE three-column Biblical Majuscule on parchment.',
    regions: [
      {
        id: 'vat-1cor13-4',
        label: 'Col. 2 Bottom — "Love is patient, love is kind"',
        originalWord: 'Ἡ ἀγάπη μακροθυμεῖ, χρηστεύεται ἡ ἀγάπη, οὐ ζηλοῖ',
        ancientLetters: 'ΗΑΓΑΠΗΜΑΚΡΟΘΥΜΕΙΧΡΗΣΤΕΥΕΤΑΙ',
        transliteration: 'Hē agapē makrothumei chrēsteuetai',
        englishGloss: 'Love is patient, love is kind',
        englishPhraseMatch: 'Love is patient, love is kind',
        letterGuide:
          'Very last three lines at the bottom of the center column: spot "Η ΑΓΑΠΗ ΜΑΚΡΟΘΥΜΕΙ ΧΡΗΣΤΕΥΕΤΑΙ" just before the verse wraps to the top of column 3.',
        box: { x: 35, y: 88.5, width: 30, height: 8.5 },
      },
    ],
  },
  {
    verseKeys: ['1-corinthians:13:13'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-1cor13.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Vat.gr.1209)',
    folioLabel: 'Codex Vaticanus (B / 03) — 1 Corinthians 13:13',
    scriptDescription:
      'c. 325–350 CE three-column Biblical Majuscule on parchment.',
    regions: [
      {
        id: 'vat-1cor13-13',
        label: 'Col. 3 Lower — "faith, hope, and love... the greatest of these is love"',
        originalWord: 'νυνὶ δὲ μένει πίστις, ἐλπίς, ἀγάπη, τὰ τρία ταῦτα· μείζων δὲ τούτων ἡ ἀγάπη',
        ancientLetters: 'ΝΥΝΙΔΕΜΕΝΕΙΠΙΣΤΙΣΕΛΠΙΣΑΓΑΠΗΤΑΤΡΙΑΤΑΥΤΑΜΕΙΖΩΝΔΕΤΟΥΤΩΝΗΑΓΑΠΗ',
        transliteration: 'nyni de menei pistis elpis agapē ta tria tauta meizōn de toutōn hē agapē',
        englishGloss: 'now remain faith, hope, love, these three; and the greatest of these is love',
        englishPhraseMatch: 'faith, hope, and love',
        letterGuide:
          'Right column, lower fifth: read "ΝΥΝΙ ΔΕ ΜΕΝΕΙ ΠΙΣΤΙΣ ΕΛΠΙΣ ΑΓΑΠΗ ΤΑ ΤΡΙΑ ΤΑΥΤΑ ΜΕΙΖΩΝ ΔΕ ΤΟΥΤΩΝ Η ΑΓΑΠΗ".',
        box: { x: 67, y: 78, width: 31, height: 11 },
      },
    ],
  },
  {
    verseKeys: ['1-timothy:3:16'],
    manuscriptId: 'codex-sinaiticus',
    imagePath: '/images/manuscripts/folios/sinaiticus-1tim3.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — British Library / Codex Sinaiticus Project',
    folioLabel: 'Codex Sinaiticus (א / 01) — 1 Timothy 3:16 ("He who" vs "God")',
    scriptDescription:
      'c. 330–360 CE close-up on parchment showing the original scribe’s "ΟΣ" ("He who") AND a later corrector’s "ΘΣ" ("God") inked right above it!',
    regions: [
      {
        id: 'sin-1tim-mystery',
        label: 'Lines 1–2 — "the mystery of godliness"',
        originalWord: 'τὸ τῆς εὐσεβείας μυστήριον',
        ancientLetters: 'ΤΟΤΗΣΕΥΣΕΒΕΙΑΣΜΥΣΤΗΡΙΟΝ',
        transliteration: 'to tēs eusebeias mystērion',
        englishGloss: 'the mystery of godliness',
        englishPhraseMatch: 'mystery of godliness',
        letterGuide:
          'Top two lines: crisp uncials spelling "ΤΟ ΤΗΣ ΕΥΣΕΒΕΙΑΣ" on line 1 and "ΜΥΣΤΗΡΙΟΝ" on line 2.',
        box: { x: 8, y: 14, width: 62, height: 36 },
      },
      {
        id: 'sin-1tim-hos-theos',
        label: 'Line 2 Right — Original "ΟΣ" ("He who") with later "ΘΣ" correction above',
        originalWord: 'ὃς [corr. θεός]',
        ancientLetters: 'ΟΣ (corr. ΘΣ)',
        transliteration: 'hos [theos]',
        englishGloss: 'He who [later corrector: God]',
        englishPhraseMatch: 'He appeared',
        letterGuide:
          'Look closely at the right end of line 2: the original scribe wrote "ΟΣ" ("He who"), and centuries later a corrector added a tiny "ΘΣ" ("God") with a cross-bar right above it!',
        box: { x: 66, y: 26, width: 26, height: 26 },
      },
      {
        id: 'sin-1tim-flesh',
        label: 'Lines 3–4 — "appeared in the flesh, was vindicated"',
        originalWord: 'ἐφανερώθη ἐν σαρκί, ἐδικαιώθη',
        ancientLetters: 'ΕΦΑΝΕΡΩΘΗΕΝΣΑΡΚΙΕΔΙΚΑΙΩΘΗ',
        transliteration: 'ephanerōthē en sarki edikaiōthē',
        englishGloss: 'was manifested in flesh, was vindicated',
        englishPhraseMatch: 'appeared in the flesh',
        letterGuide:
          'Bottom two lines: "ΦΑΝΕΡΩΘΗ ΕΝ ΣΑΡ-" on line 3 wrapping into "-ΚΙ ΕΔΙΚΑΙΩΘΗ ΕΝ" on line 4.',
        box: { x: 9, y: 52, width: 86, height: 42 },
      },
    ],
  },
  {
    verseKeys: ['hebrews:1:1'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-heb1.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Vat.gr.1209)',
    folioLabel: 'Codex Vaticanus (B / 03) — Hebrews 1:1',
    scriptDescription:
      'c. 325–350 CE Biblical Majuscule on parchment; opening of Hebrews (+ ΠΡΟΣ ΕΒΡΑΙΟΥΣ +).',
    regions: [
      {
        id: 'vat-heb1-1',
        label: 'Col. 2 Top — "In many ways God spoke to our fathers through the prophets"',
        originalWord: 'Πολυμερῶς καὶ πολυτρόπως πάλαι ὁ θεὸς λαλήσας τοῖς πατράσιν ἐν τοῖς προφήταις',
        ancientLetters: 'ΠΟΛΥΜΕΡΩΣΚΑΙΠΟΛΥΤΡΟΠΩΣΠΑΛΑΙΟΘΣΛΑΛΗΣΑΣΤΟΙΣΠΑΤΡΑΣΙΝΕΝΤΟΙΣΠΡΟΦΗΤΑΙΣ',
        transliteration: 'Polymerōs kai polytropōs palai ho theos lalēsas tois patrasin en tois prophētais',
        englishGloss: 'In many parts and many ways long ago God spoke to the fathers in the prophets',
        englishPhraseMatch: 'God spoke to our fathers',
        letterGuide:
          'Top of the center column beginning with the large red-and-blue decorated Π: read down through "ΛΑΛΗΣΑΣ ΤΟΙΣ ΠΑΤΡΑΣΙΝ ΕΝ ΤΟΙΣ ΠΡΟΦΗΤΑΙΣ".',
        box: { x: 36, y: 15.5, width: 27, height: 10 },
      },
    ],
  },
  {
    verseKeys: ['hebrews:1:3'],
    manuscriptId: 'codex-vaticanus',
    imagePath: '/images/manuscripts/folios/vaticanus-heb1.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (Vat.gr.1209)',
    folioLabel: 'Codex Vaticanus (B / 03) — Hebrews 1:3 (with Famous Marginal Note)',
    scriptDescription:
      'c. 325–350 CE Biblical Majuscule. In the left margin, a medieval scribe famously scolded another corrector: "Fool and knave, leave the old reading, do not change it!"',
    regions: [
      {
        id: 'vat-heb1-3',
        label: 'Col. 2 · Lines 9–14 — "upholding all things by His powerful word" (ΦΕΡΩΝ vs ΦΑΝΕΡΩΝ)',
        originalWord: 'φέρων τε τὰ πάντα τῷ ῥήματι τῆς δυνάμεως αὐτοῦ',
        ancientLetters: 'ΦΕΡΩΝΤΕΤΑΠΑΝΤΑΤΩΡΗΜΑΤΙΤΗΣΔΥΝΑΜΕΩΣΑΥΤΟΥ',
        transliteration: 'pherōn te ta panta tō rhēmati tēs dynameōs autou',
        englishGloss: 'upholding all things by the word of His power',
        englishPhraseMatch: 'upholding all things',
        letterGuide:
          'Look inside the middle column and its left margin: someone changed ΦΕΡΩΝ ("upholding") to ΦΑΝΕΡΩΝ ("manifesting"), and a later reader wrote the scolding note right in the margin!',
        box: { x: 36, y: 29.5, width: 27, height: 14 },
      },
    ],
  },
  {
    verseKeys: ['hebrews:3:1'],
    manuscriptId: 'p13',
    imagePath: '/images/manuscripts/p13.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — British Library / CSNTM (P.Oxy. 657)',
    folioLabel: 'Papyrus 𝔓13 (P.Oxy. 657) — Hebrews 3:1',
    scriptDescription:
      'c. 225–250 CE Greek semi-cursive bookhand written on the back of a recycled Roman historical scroll.',
    regions: [
      {
        id: 'p13-heb3-1',
        label: 'Lines 12–13 — "consider Jesus, the apostle and high priest"',
        originalWord: 'κατανοήσατε τὸν ἀπόστολον καὶ ἀρχιερέα τῆς ὁμολογίας ἡμῶν Ἰησοῦν',
        ancientLetters: 'ΚΑΤΑΝΟΗΣΑΤΕΤΟΝΑΠΟΣΤΟΛΟΝΚΑΙΑΡΧΙΕΡΕΑΤΗΣΟΜΟΛΟΓΙΑΣΗΜΩΝΙΝ',
        transliteration: 'katanoēsate ton apostolon kai archierea tēs homologias hēmōn Iēsoun',
        englishGloss: 'consider the apostle and high priest of our confession, Jesus',
        englishPhraseMatch: 'apostle and high priest',
        letterGuide:
          'Just above the horizontal break in the papyrus: "ΚΑΤΑΝΟΗΣΑΤΕ ΤΟΝ ΑΠΟΣΤΟΛΟΝ" on line 12, ending with nomen sacrum "ΙΝ" (Jesus) on line 13.',
        box: { x: 11, y: 40.5, width: 62, height: 6.5 },
      },
    ],
  },
  {
    verseKeys: ['hebrews:3:7', 'hebrews:3:8'],
    manuscriptId: 'p13',
    imagePath: '/images/manuscripts/p13.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — British Library / CSNTM (P.Oxy. 657)',
    folioLabel: 'Papyrus 𝔓13 (P.Oxy. 657) — Hebrews 3:7–8',
    scriptDescription:
      'c. 225–250 CE Greek semi-cursive bookhand on papyrus.',
    regions: [
      {
        id: 'p13-heb3-7-8',
        label: 'Lines 23–25 — "Today, if you hear His voice, do not harden your hearts"',
        originalWord: 'σήμερον ἐὰν τῆς φωνῆς αὐτοῦ ἀκούσητε, μὴ σκληρύνητε τὰς καρδίας ὑμῶν',
        ancientLetters: 'ΣΗΜΕΡΟΝΕΑΝΤΗΣΦΩΝΗΣΑΥΤΟΥΑΚΟΥΣΗΤΕΜΗΣΚΛΗΡΥΝΗΤΕΤΑΣΚΑΡΔΙΑΣΥΜΩΝ',
        transliteration: 'sēmeron ean tēs phōnēs autou akousēte mē sklērynēte tas kardias hymōn',
        englishGloss: 'Today, if you hear His voice, do not harden your hearts',
        englishPhraseMatch: 'harden your hearts',
        letterGuide:
          'Near the bottom of the column: "ΣΗΜΕΡΟΝ ΕΑΝ ΤΗΣ ΦΩΝΗΣ ΑΥΤΟΥ" wraps directly into "ΜΗ ΣΚΛΗΡΥΝΗΤΕ ΤΑΣ ΚΑΡΔΙΑΣ ΥΜΩΝ".',
        box: { x: 7, y: 73, width: 68, height: 9 },
      },
    ],
  },
  {
    verseKeys: ['2-peter:1:1'],
    manuscriptId: 'p72',
    imagePath: '/images/manuscripts/p72.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Biblioteca Apostolica Vaticana (P.Bodmer VIII)',
    folioLabel: 'Papyrus 𝔓72 (P.Bodmer VIII) — 2 Peter 1:1',
    scriptDescription:
      'c. 300 CE semi-literary Greek hand on papyrus—oldest surviving witness to 1 & 2 Peter (with a scribal blessing on the facing page).',
    regions: [
      {
        id: 'p72-title',
        label: 'Right Page Header — "Second Epistle of Peter"',
        originalWord: 'Πέτρου ἐπιστολὴ Β',
        ancientLetters: 'ΠΕΤΡΟΥΕΠΙΣΤΟΛΗΒ',
        transliteration: 'Petrou epistolē B',
        englishGloss: 'Peter’s Epistle 2',
        englishPhraseMatch: 'Simon Peter',
        letterGuide:
          'Top of the right-hand papyrus page under the page number ΚΓ (23): "ΠΕΤΡΟΥ ΕΠΙΣΤΟΛΗ Β".',
        box: { x: 56, y: 14.5, width: 26, height: 5 },
      },
      {
        id: 'p72-opening',
        label: 'Right Page · Lines 2–4 — "Simon Peter, servant and apostle of Jesus Christ"',
        originalWord: 'Σίμων Πέτρος δοῦλος καὶ ἀπόστολος Ἰησοῦ Χριστοῦ',
        ancientLetters: 'ΣΙΜΩΝΠΕΤΡΟΣΔΟΥΛΟΣΚΑΙΑΠΟΣΤΟΛΟΣΙΗΥΧΡΥ',
        transliteration: 'Simōn Petros doulos kai apostolos Iēsou Christou',
        englishGloss: 'Simon Peter, a servant and apostle of Jesus Christ',
        englishPhraseMatch: 'servant and apostle of Jesus Christ',
        letterGuide:
          'Lines 2–3 right under the heading: notice the rare 3-letter nomina sacra "ΙΗΥ ΧΡΥ" with overbars!',
        box: { x: 54, y: 20, width: 32, height: 10 },
      },
    ],
  },
  {
    verseKeys: ['1-john:4:11'],
    manuscriptId: 'p9',
    imagePath: '/images/manuscripts/p9.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Houghton Library, Harvard University (P.Oxy. 402)',
    folioLabel: 'Papyrus 𝔓9 (P.Oxy. 402) — 1 John 4:11',
    scriptDescription:
      'c. 250 CE rough Greek uncial on papyrus—oldest surviving manuscript of 1 John.',
    regions: [
      {
        id: 'p9-beloved-loved',
        label: 'Lines 2–6 — "Beloved, if God so loved us"',
        originalWord: 'Ἀγαπητοί, εἰ οὕτως ὁ θεὸς ἠγάπησεν ἡμᾶς',
        ancientLetters: 'ΑΓΑΠΗΤΟΙΕΙΟΥΤΩΣΟΘΣΗΓΑΠΗΣΕΝΗΜΑΣ',
        transliteration: 'Agapētoi ei houtōs ho theos ēgapēsen hēmas',
        englishGloss: 'Beloved, if thus God loved us',
        englishPhraseMatch: 'God so loved us',
        letterGuide:
          'Upper half of the papyrus fragment: notice "ΗΓΑΠΗΣΕΝ" ("loved") and the wide uncial letters across the center fibers.',
        box: { x: 16, y: 25, width: 68, height: 16 },
      },
    ],
  },
  {
    verseKeys: ['revelation:13:18'],
    manuscriptId: 'p47',
    imagePath: '/images/manuscripts/p47.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Chester Beatty Library, Dublin (BP III fol. 7r)',
    folioLabel: 'Papyrus 𝔓47 (P.Chester Beatty III) fol. 7r — Revelation 13:18 (666)',
    scriptDescription:
      'c. 250–300 CE rough Greek codex hand—oldest extensive witness to Revelation, writing the number of the beast as ΧΞϚ (666).',
    regions: [
      {
        id: 'p47-wisdom',
        label: 'Line 6 — "Here is wisdom" (ΩΔΕ Η ΣΟΦΙΑ ΕΣΤΙΝ)',
        originalWord: 'ὧδε ἡ σοφία ἐστίν',
        ancientLetters: 'ΩΔΕΗΣΟΦΙΑΕΣΤΙΝ',
        transliteration: 'hōde hē sophia estin',
        englishGloss: 'Here is wisdom',
        englishPhraseMatch: 'wisdom',
        letterGuide:
          'Sixth line down from the top edge: read "ΩΔΕ Η ΣΟΦΙΑ ΕΣΤΙΝ" on the right half of the line.',
        box: { x: 46, y: 21.5, width: 32, height: 4 },
      },
      {
        id: 'p47-calculate',
        label: 'Lines 7–8 — "calculate the number of the beast, for it is the number of a man"',
        originalWord: 'ὁ ἔχων νοῦν ψηφισάτω τὸν ἀριθμὸν τοῦ θηρίου· ἀριθμὸς γὰρ ἀνθρώπου ἐστίν',
        ancientLetters: 'ΟΕΧΩΝΝΟΥΝΨΗΦΙΣΑΤΩΤΟΝΑΡΙΘΜΟΝΤΟΥΘΗΡΙΟΥΑΡΙΘΜΟΣΓΑΡΑΝΘΡΩΠΟΥΕΣΤΙΝ',
        transliteration: 'ho echōn noun psēphisatō ton arithmon tou thēriou arithmos gar anthrōpou estin',
        englishGloss: 'let the one with understanding calculate the number of the beast',
        englishPhraseMatch: 'calculate the number of the beast',
        letterGuide:
          'Lines 7–8: spot "ΨΗΦΙΣΑΤΩ ΤΟΝ ΑΡΙΘΜΟΝ" ("calculate the number") and "ΑΝΘΡΩΠΟΥ" written as an abbreviated nomen sacrum.',
        box: { x: 24, y: 25, width: 54, height: 6.5 },
      },
      {
        id: 'p47-666',
        label: 'Line 9 — "and it is 666" (ΧΞϚ)',
        originalWord: 'καὶ ὁ ἀριθμὸς αὐτοῦ ἑξακόσιοι ἑξήκοντα ἕξ (χξϛ)',
        ancientLetters: 'ΕΣΤΙΝΔΕΧΞϚ',
        transliteration: 'estin de ch-x-stigma (666)',
        englishGloss: 'and [the number] is 666',
        englishPhraseMatch: '666',
        letterGuide:
          'Left half of line 9: three Greek numeral letters with an overbar—"ΧΞϚ" (Chi = 600, Xi = 60, Stigma = 6 = 666)!',
        box: { x: 24, y: 31.5, width: 24, height: 3.8 },
      },
    ],
  },
  {
    verseKeys: ['revelation:13:18'],
    manuscriptId: 'p115',
    imagePath: '/images/manuscripts/folios/p115-rev13.jpg',
    imageCredit: 'Wikimedia Commons (Public domain) — Sackler Library, Oxford (P.Oxy. 4499 Plate 3v)',
    folioLabel: 'Papyrus 𝔓115 (P.Oxy. 4499) Plate 3v — Revelation 13:18 (616 Variant!)',
    scriptDescription:
      'c. 275–300 CE Alexandrian literary majuscule—famous for preserving the rare ancient variant ΧΙC (616) instead of 666.',
    regions: [
      {
        id: 'p115-man',
        label: 'Middle-Left Fragment · Line 2 — "[number] of a man" (ΑΝΟΥ)',
        originalWord: 'ἀριθμὸς γὰρ ἀνθρώπου',
        ancientLetters: 'ΓΑΡΑΝΟΥ',
        transliteration: 'gar anthrōpou',
        englishGloss: 'for [it is the number] of a man',
        englishPhraseMatch: 'number of a man',
        letterGuide:
          'On the middle-left papyrus fragment, line 2 clearly shows "ΑΝΟΥ" with an overbar—the abbreviated form of "man" (anthrōpou).',
        box: { x: 27, y: 41, width: 13, height: 2.8 },
      },
      {
        id: 'p115-616',
        label: 'Middle-Left Fragment · Line 3 — "or 616" (ΧΙC)',
        originalWord: 'ἑξακόσιοι δέκα ἕξ (χιϛ)',
        ancientLetters: 'ΗΧΙC',
        transliteration: 'ē ch-i-stigma (616)',
        englishGloss: 'or 616 (famous textual variant)',
        englishPhraseMatch: '666',
        letterGuide:
          'Directly beneath ΑΝΟΥ on line 3: crystal-clear letters "Χ Ι C" (Chi = 600, Iota = 10, Stigma = 6 = 616)—the very variant Irenaeus discussed in 180 CE!',
        box: { x: 29, y: 43.5, width: 10, height: 2.5 },
      },
    ],
  },
];

// =============================================================================
// REPRESENTATIVE SCRIBAL-HAND SPECIMENS (ALL 48 MANUSCRIPTS WITH LOCAL JPEGS)
// =============================================================================
export const REPRESENTATIVE_SCRIPT_SPECIMENS: Record<string, RepresentativeScriptSpecimen> = {
  'ketef-hinnom': {
    manuscriptId: 'ketef-hinnom',
    scriptStyleLabel: 'First-Temple Paleo-Hebrew Silver Engraving (c. 600 BCE)',
    scribalHandNote:
      'Microscopic Paleo-Hebrew letters incised with a sharp metal stylus onto a rolled silver amulet—the oldest surviving biblical script style.',
    focusBox: { x: 38, y: 34, width: 30, height: 24 },
  },
  'nash-papyrus': {
    manuscriptId: 'nash-papyrus',
    scriptStyleLabel: 'Late Hasmonean Square Hebrew on Papyrus (c. 150 BCE)',
    scribalHandNote:
      'Early pre-Masoretic square Aramaic-derived Hebrew script written right-to-left in carbon ink without vowel points.',
    focusBox: { x: 14, y: 18, width: 52, height: 22 },
  },
  '1qisa-a': {
    manuscriptId: '1qisa-a',
    scriptStyleLabel: 'Hasmonean Square Hebrew Scroll Hand (c. 125 BCE)',
    scribalHandNote:
      'Uniform, suspended square Hebrew letters hanging beneath dry-ruled horizontal guide lines on sewn leather sheets.',
    focusBox: { x: 46, y: 66, width: 49, height: 20 },
  },
  '1qisa-b': {
    manuscriptId: '1qisa-b',
    scriptStyleLabel: 'Early Herodian Square Hebrew (c. 50 BCE)',
    scribalHandNote:
      'Formal, tightly spaced Herodian bookhand whose consonantal text matches the later Masoretic tradition remarkably closely.',
    focusBox: { x: 28, y: 36, width: 44, height: 26 },
  },
  '1qphab': {
    manuscriptId: '1qphab',
    scriptStyleLabel: 'Early Herodian Hebrew with Paleo-Hebrew YHWH (c. 30 BCE)',
    scribalHandNote:
      'Crisp Herodian square script on tanned leather; whenever the divine name YHWH appears, the scribe switches to archaic Paleo-Hebrew letters.',
    focusBox: { x: 3, y: 18, width: 38, height: 24 },
  },
  '4qgen-g': {
    manuscriptId: '4qgen-g',
    scriptStyleLabel: 'Late Hasmonean Square Hebrew (c. 50 BCE)',
    scribalHandNote:
      'Unpointed consonantal Hebrew inked onto thin parchment; compare the letter shapes directly with the unpointed Hebrew text of this verse.',
    focusBox: { x: 6, y: 21, width: 44, height: 22 },
  },
  '11qpaleolev': {
    manuscriptId: '11qpaleolev',
    scriptStyleLabel: 'Qumran Paleo-Hebrew Torah Bookhand (1st c. BCE–CE)',
    scribalHandNote:
      'Deliberately archaic pre-exilic Paleo-Hebrew script with word-divider dots used by Qumran scribes for select Torah scrolls.',
    focusBox: { x: 18, y: 18, width: 54, height: 42 },
  },
  '11qps-a': {
    manuscriptId: '11qps-a',
    scriptStyleLabel: 'Herodian Square Hebrew with Paleo-Hebrew YHWH (1st c. CE)',
    scribalHandNote:
      'Spacious Herodian Hebrew parchment hand preserving archaic Paleo-Hebrew letters for the divine name YHWH.',
    focusBox: { x: 24, y: 8, width: 52, height: 40 },
  },
  '4qqoh-a': {
    manuscriptId: '4qqoh-a',
    scriptStyleLabel: 'Late Hasmonean Square Hebrew (c. 175–150 BCE)',
    scribalHandNote:
      'Fluid, semi-formal 2nd-century BCE Hebrew hand—the oldest surviving copy of Ecclesiastes.',
    focusBox: { x: 26, y: 18, width: 48, height: 18 },
  },
  'p-rylands-458': {
    manuscriptId: 'p-rylands-458',
    scriptStyleLabel: 'Ptolemaic Greek Septuagint Bookhand (2nd c. BCE)',
    scribalHandNote:
      'Pre-Christian Alexandrian Greek uncial on papyrus, written in scriptio continua with occasional word-spacing pauses.',
    focusBox: { x: 34, y: 18, width: 22, height: 26 },
  },
  '4qlxxlev-b': {
    manuscriptId: '4qlxxlev-b',
    scriptStyleLabel: 'Hasmonean Greek Bookhand from Qumran (1st c. BCE)',
    scribalHandNote:
      'Greek Septuagint papyrus found inside Cave 4 at Qumran, rendering the divine name phonetically as ΙΑΩ.',
    focusBox: { x: 22, y: 20, width: 56, height: 42 },
  },
  'p-fouad-266': {
    manuscriptId: 'p-fouad-266',
    scriptStyleLabel: 'Ptolemaic Greek + Hebrew Tetragrammaton (c. 50 BCE)',
    scribalHandNote:
      'Rounded pre-Christian Greek uncials that leave a gap for a second scribe to insert the Hebrew divine name יהוה.',
    focusBox: { x: 37, y: 22, width: 24, height: 38 },
  },
  'chester-beatty-4-5': {
    manuscriptId: 'chester-beatty-4-5',
    scriptStyleLabel: 'Greek Biblical Majuscule on Papyrus (3rd–4th c. CE)',
    scribalHandNote:
      'Large, readable Septuagint codex script on papyrus with slight rightward slope and Christian nomina sacra abbreviations.',
    focusBox: { x: 24, y: 24, width: 52, height: 34 },
  },
  'chester-beatty-6': {
    manuscriptId: 'chester-beatty-6',
    scriptStyleLabel: 'Early Christian Septuagint Codex Hand (2nd–3rd c. CE)',
    scribalHandNote:
      'Two-column Greek uncial on papyrus—one of the oldest surviving Christian codices of the Old Testament.',
    focusBox: { x: 32, y: 14, width: 28, height: 32 },
  },
  'chester-beatty-9-10': {
    manuscriptId: 'chester-beatty-9-10',
    scriptStyleLabel: 'Early 3rd-Century Greek Septuagint Hand',
    scribalHandNote:
      'Clear, slightly informal Greek papyrus codex hand preserving the pre-Hexaplaric Septuagint of Ezekiel, Daniel, and Esther.',
    focusBox: { x: 16, y: 14, width: 60, height: 36 },
  },
  'abisha-scroll': {
    manuscriptId: 'abisha-scroll',
    scriptStyleLabel: 'Samaritan Paleo-Hebrew Script',
    scribalHandNote:
      'Monumental Samaritan alphabet—a direct living descendant of First-Temple Paleo-Hebrew script—inscribed on parchment.',
    focusBox: { x: 64, y: 30, width: 26, height: 40 },
  },
  'peshitta-5b1': {
    manuscriptId: 'peshitta-5b1',
    scriptStyleLabel: '5th-Century Estrangelo Syriac (464 CE)',
    scribalHandNote:
      'Formal, angular Estrangelo Syriac script written right-to-left on vellum; oldest dated biblical manuscript in any language.',
    focusBox: { x: 20, y: 16, width: 60, height: 44 },
  },
  'codex-amiatinus': {
    manuscriptId: 'codex-amiatinus',
    scriptStyleLabel: 'Insular Latin Uncial Inscription (c. 716 CE)',
    scribalHandNote:
      'Dignified rounded Latin uncials above the famous Northumbrian miniature of Ezra copying the Scriptures.',
    focusBox: { x: 16, y: 2, width: 50, height: 10 },
  },
  'cairo-codex-prophets': {
    manuscriptId: 'cairo-codex-prophets',
    scriptStyleLabel: 'Tiberian Masoretic Hebrew & Masorah Apparatus (895 CE)',
    scribalHandNote:
      'Square Tiberian Hebrew with vowel/cantillation marks alongside intricate Masoretic verse-count tables.',
    focusBox: { x: 66, y: 20, width: 24, height: 50 },
  },
  'aleppo-codex': {
    manuscriptId: 'aleppo-codex',
    scriptStyleLabel: 'Master Tiberian Masoretic Hebrew (c. 930 CE)',
    scribalHandNote:
      'Three-column vellum calligraphy by Shlomo ben Buyaʿa and vocalized by Aaron ben Asher—the gold standard of Masoretic pointing.',
    focusBox: { x: 64, y: 28, width: 22, height: 30 },
  },
  'leningrad-codex': {
    manuscriptId: 'leningrad-codex',
    scriptStyleLabel: 'Tiberian Masoretic Hebrew (1008 CE)',
    scribalHandNote:
      'Three-column vellum codex written in Cairo by Samuel ben Jacob with complete Ben Asher vowels, accents, and marginal notes.',
    focusBox: { x: 40, y: 48, width: 18, height: 22 },
  },
  'damascus-pentateuch': {
    manuscriptId: 'damascus-pentateuch',
    scriptStyleLabel: 'Tiberian Square Hebrew Codex (c. 1000 CE)',
    scribalHandNote:
      'Monumental Oriental parchment hand featuring bold square consonants, delicate Tiberian niqqud, and marginal Masorah.',
    focusBox: { x: 36, y: 22, width: 28, height: 34 },
  },
  p52: {
    manuscriptId: 'p52',
    scriptStyleLabel: 'Early 2nd-Century Roman Literary Greek (c. 125 CE)',
    scribalHandNote:
      'Wide, unhurried Greek capitals written without spaces on papyrus—a classic early Roman-era documentary/literary hybrid.',
    focusBox: { x: 32, y: 30, width: 58, height: 38 },
  },
  p98: {
    manuscriptId: 'p98',
    scriptStyleLabel: '2nd-Century Documentary-Style Greek Papyrus',
    scribalHandNote:
      'Informal rounded Greek hand penned on the reused back of a documentary roll in Egypt.',
    focusBox: { x: 48, y: 28, width: 42, height: 36 },
  },
  p137: {
    manuscriptId: 'p137',
    scriptStyleLabel: 'Early Roman Literary Majuscule (2nd–3rd c. CE)',
    scribalHandNote:
      'Compact, upright Greek capitals on Oxyrhynchus papyrus with clear nomina sacra overbars.',
    focusBox: { x: 52, y: 22, width: 44, height: 42 },
  },
  p46: {
    manuscriptId: 'p46',
    scriptStyleLabel: 'Reformed Literary Majuscule (c. 200 CE)',
    scribalHandNote:
      'Elegant, slightly forward-leaning Greek bookhand with occasional sense-pause marks and standard Christian nomina sacra.',
    focusBox: { x: 10, y: 24, width: 38, height: 32 },
  },
  p66: {
    manuscriptId: 'p66',
    scriptStyleLabel: 'Reformed Literary Majuscule (c. 200 CE)',
    scribalHandNote:
      'Professional Greek codex calligraphy on papyrus, showing clean scriptio continua and frequent scribe self-corrections.',
    focusBox: { x: 52, y: 38, width: 36, height: 32 },
  },
  p75: {
    manuscriptId: 'p75',
    scriptStyleLabel: 'Strict Vertical Alexandrian Bookhand (c. 175–225 CE)',
    scribalHandNote:
      'Tall, disciplined upright uncials with remarkable textual fidelity—almost identical in style to Codex Vaticanus a century later.',
    focusBox: { x: 18, y: 22, width: 65, height: 36 },
  },
  'p64-p67': {
    manuscriptId: 'p64-p67',
    scriptStyleLabel: 'Early Biblical Majuscule (c. 200 CE)',
    scribalHandNote:
      'Wide, geometric square capitals with deliberate contrast between thick vertical and thin horizontal strokes.',
    focusBox: { x: 6, y: 14, width: 44, height: 22 },
  },
  p32: {
    manuscriptId: 'p32',
    scriptStyleLabel: 'Early 3rd-Century Greek Literary Hand',
    scribalHandNote:
      'Broad, rounded Greek uncials on papyrus preserving Titus with standard Christian abbreviations.',
    focusBox: { x: 16, y: 24, width: 52, height: 44 },
  },
  p23: {
    manuscriptId: 'p23',
    scriptStyleLabel: '3rd-Century Greek Literary Hand (P.Oxy. 1229)',
    scribalHandNote:
      'Clean, rounded Oxyrhynchus codex hand preserving James 1 in continuous uppercase letters.',
    focusBox: { x: 14, y: 22, width: 68, height: 42 },
  },
  p87: {
    manuscriptId: 'p87',
    scriptStyleLabel: '3rd-Century Semi-Literary Greek Hand',
    scribalHandNote:
      'Clear, practical Greek papyrus hand—earliest surviving witness to the Letter to Philemon.',
    focusBox: { x: 18, y: 24, width: 60, height: 46 },
  },
  p45: {
    manuscriptId: 'p45',
    scriptStyleLabel: 'Sloping Oval Majuscule (c. 250 CE)',
    scribalHandNote:
      'Small, lively, rightward-sloping Greek letters on wide papyrus pages—characteristic of 3rd-century Christian scribes.',
    focusBox: { x: 10, y: 26, width: 32, height: 38 },
  },
  p1: {
    manuscriptId: 'p1',
    scriptStyleLabel: '3rd-Century Greek Literary Hand (c. 250 CE)',
    scribalHandNote:
      'Rounded, legible uncials with clear horizontal bars over nomina sacra (ΙΥ ΧΥ ΥΥ) on Oxyrhynchus papyrus.',
    focusBox: { x: 22, y: 8, width: 54, height: 18 },
  },
  p13: {
    manuscriptId: 'p13',
    scriptStyleLabel: '3rd-Century Semi-Cursive Bookhand (c. 225–250 CE)',
    scribalHandNote:
      'Fast, slightly ligatured Greek bookhand written across multiple columns on the back of a reused Latin scroll.',
    focusBox: { x: 10, y: 20, width: 64, height: 34 },
  },
  p30: {
    manuscriptId: 'p30',
    scriptStyleLabel: '3rd-Century Greek Literary Majuscule',
    scribalHandNote:
      'Medium-sized, upright Greek capitals on papyrus preserving 1–2 Thessalonians.',
    focusBox: { x: 10, y: 18, width: 32, height: 40 },
  },
  p9: {
    manuscriptId: 'p9',
    scriptStyleLabel: 'Rough 3rd-Century Greek Uncial (c. 250 CE)',
    scribalHandNote:
      'Irregular, thick-inked Greek capitals—an inexpensive personal or local church copy of 1 John.',
    focusBox: { x: 16, y: 24, width: 68, height: 42 },
  },
  p47: {
    manuscriptId: 'p47',
    scriptStyleLabel: 'Rough 3rd-Century Greek Codex Hand (c. 250–300 CE)',
    scribalHandNote:
      'Rapid, bold, slightly uneven capitals on papyrus—preserving nearly a third of the Book of Revelation.',
    focusBox: { x: 22, y: 20, width: 58, height: 36 },
  },
  p115: {
    manuscriptId: 'p115',
    scriptStyleLabel: 'Late 3rd-Century Alexandrian Literary Majuscule',
    scribalHandNote:
      'Compact, disciplined Oxyrhynchus Greek capitals preserving early Alexandrian readings of Revelation.',
    focusBox: { x: 10, y: 24, width: 20, height: 42 },
  },
  p72: {
    manuscriptId: 'p72',
    scriptStyleLabel: 'c. 300 CE Semi-Literary Greek Papyrus Hand',
    scribalHandNote:
      'Informal, personable Greek hand in a pocket-sized Coptic-Christian anthology codex containing 1–2 Peter and Jude.',
    focusBox: { x: 54, y: 14, width: 34, height: 46 },
  },
  'codex-vaticanus': {
    manuscriptId: 'codex-vaticanus',
    scriptStyleLabel: '4th-Century Biblical Majuscule (3-Column Vellum)',
    scribalHandNote:
      'Exquisite, unadorned square uncials written in three narrow columns per page on fine antelope- or calf-skin vellum.',
    focusBox: { x: 16, y: 16, width: 22, height: 32 },
  },
  'codex-sinaiticus': {
    manuscriptId: 'codex-sinaiticus',
    scriptStyleLabel: '4th-Century Biblical Majuscule (4-Column Vellum)',
    scribalHandNote:
      'Monumental four-column Greek capitals written in scriptio continua with occasional tiny marginal corrections by contemporary scribes.',
    focusBox: { x: 52, y: 2, width: 42, height: 24 },
  },
  'codex-alexandrinus': {
    manuscriptId: 'codex-alexandrinus',
    scriptStyleLabel: '5th-Century Biblical Majuscule (2-Column Vellum)',
    scribalHandNote:
      'Broad, stately Greek uncials in two wide columns with enlarged decorative initial letters jutting into the left margin.',
    focusBox: { x: 14, y: 24, width: 34, height: 34 },
  },
  'codex-ephraemi': {
    manuscriptId: 'codex-ephraemi',
    scriptStyleLabel: '5th-Century Uncial Under-Text (Palimpsest)',
    scribalHandNote:
      'Look beneath the dark 12th-century Greek cursive of Ephrem the Syrian to spot the large pale blue-gray 5th-century Gospel capitals.',
    focusBox: { x: 14, y: 22, width: 68, height: 38 },
  },
  'codex-bezae': {
    manuscriptId: 'codex-bezae',
    scriptStyleLabel: '5th-Century Bilingual Sense-Line Uncial',
    scribalHandNote:
      'Heavy, wide Greek capitals formatted in short meaning-based lines ("sense lines") facing a parallel Latin translation.',
    focusBox: { x: 4, y: 10, width: 82, height: 30 },
  },
  'codex-washingtonianus': {
    manuscriptId: 'codex-washingtonianus',
    scriptStyleLabel: '5th-Century Painted Cover (Greek Label: ΜΑΡΚΟΣ)',
    scribalHandNote:
      'Painted wooden binding of Codex W showing early Christian Greek uncial title letters ("ΜΑΡΚΟΣ"); Mark 16 exact-folio view displays the interior vellum uncials.',
    focusBox: { x: 84, y: 10, width: 14, height: 34 },
  },
  'codex-claromontanus': {
    manuscriptId: 'codex-claromontanus',
    scriptStyleLabel: '6th-Century Greek-Latin Sense-Line Uncial',
    scribalHandNote:
      'Tall, elegant 6th-century Greek majuscule arranged in poetic sense lines with later breathings and accents added.',
    focusBox: { x: 26, y: 16, width: 56, height: 38 },
  },
  'minuscule-33': {
    manuscriptId: 'minuscule-33',
    scriptStyleLabel: '9th-Century Early Greek Minuscule',
    scribalHandNote:
      'Flowing, connected lowercase Greek cursive on vellum with full accents and word spacing—preserving a remarkably ancient Alexandrian text.',
    focusBox: { x: 10, y: 40, width: 80, height: 36 },
  },
};

export function getExactFolioHighlightsForVerse(
  bookId: string,
  chapter: number,
  verse: number
): ExactFolioHighlight[] {
  const key = `${bookId}:${chapter}:${verse}`;
  return EXACT_FOLIO_HIGHLIGHTS.filter((h) => h.verseKeys.includes(key));
}

export function getSpecimenForManuscript(
  manuscriptId: string
): RepresentativeScriptSpecimen | null {
  return REPRESENTATIVE_SCRIPT_SPECIMENS[manuscriptId] ?? null;
}

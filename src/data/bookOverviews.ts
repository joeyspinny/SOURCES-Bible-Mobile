export interface BookReadableOverview {
  estimatedWritten: string;
  literaryType: string;
  aboutTheBook: string;
  sourceVariance: string;
  whatWeLearn: string;
}

export function formatFriendlyAssumptionLevel(level: string): {
  label: string;
  hint: string;
} {
  const normalized = level.trim().toLowerCase();
  if (normalized === 'minimal' || normalized === 'low') {
    return {
      label: 'Very Consistent',
      hint: 'Ancient copies closely match with only minor spelling or wording differences.',
    };
  }
  if (normalized === 'minor' || normalized === 'moderate') {
    return {
      label: 'Minor Variations',
      hint: 'Core text is very stable, with occasional word or phrasing differences across copies.',
    };
  }
  if (normalized === 'notable') {
    return {
      label: 'Notable Differences',
      hint: 'Several well-known passages read differently between early manuscript traditions.',
    };
  }
  return {
    label: 'Significant Edition Differences',
    hint: 'Ancient manuscript traditions preserve noticeably different editions or lengths of the book.',
  };
}

export const BOOK_READABLE_OVERVIEWS: Record<string, BookReadableOverview> = {
  genesis: {
    estimatedWritten: 'c. 1400–450 BCE (compiled from older traditions)',
    literaryType: 'Foundational narrative, family stories & ancient poetry',
    aboutTheBook:
      'Genesis opens the Bible with creation, humanity’s early beginnings, and the multi-generational stories of Abraham, Isaac, Jacob, and Joseph. It blends poetic origin accounts with vivid family sagas that explain Israel’s roots.',
    sourceVariance:
      'Across more than twenty Dead Sea Scroll fragments, the Samaritan Torah, early Greek translations, and the medieval Hebrew text, the storylines agree remarkably closely. The most noticeable differences appear in the lifespans and genealogical numbers of chapters 5 and 11, where the Hebrew, Samaritan, and Greek traditions preserve distinct chronologies.',
    whatWeLearn:
      'Comparing these witnesses shows how remarkably stable Genesis remained across a thousand years of hand-copying, while revealing how ancient Jewish and Samaritan communities preserved slightly different chronological frameworks.',
  },
  exodus: {
    estimatedWritten: 'c. 1400–450 BCE (earliest songs much older)',
    literaryType: 'Liberation epic, ancient law & sanctuary blueprints',
    aboutTheBook:
      'Exodus tells the story of Israel’s deliverance from slavery in Egypt, the covenant at Mount Sinai, the Ten Commandments, and the building of the portable sanctuary (the Tabernacle).',
    sourceVariance:
      'Most of the narrative and laws match closely across our earliest copies, though the Tabernacle building chapters (35–40) appear in a different order and slightly shorter form in the ancient Greek translation. One Dead Sea Scroll (4QpaleoExod-m) also includes harmonized expansions similar to the Samaritan Torah.',
    whatWeLearn:
      'Looking at the Dead Sea Scrolls alongside the Greek and medieval Hebrew texts reveals that more than one respected edition of Exodus circulated in ancient Judea—helping us see how scribes organized and harmonized sacred law.',
  },
  leviticus: {
    estimatedWritten: 'c. 1400–450 BCE',
    literaryType: 'Priestly ritual handbook & holiness laws',
    aboutTheBook:
      'Leviticus is a practical guide to ancient Israelite worship, sacrifices, sacred festivals, purity, and community ethics—including the well-known command to love your neighbor as yourself.',
    sourceVariance:
      'Leviticus is among the most tightly preserved books of the Old Testament. Even our oldest fragments written in ancient Paleo-Hebrew script at Qumran (dating around 200–100 BCE) match the medieval Hebrew text almost word for word, with only minor spelling and wording tweaks.',
    whatWeLearn:
      'Its extraordinary consistency across more than a millennium reflects how carefully priestly scribes copied liturgical and legal instructions where precision mattered.',
  },
  numbers: {
    estimatedWritten: 'c. 1400–450 BCE',
    literaryType: 'Wilderness travelogue, census lists & ancient blessings',
    aboutTheBook:
      'Numbers follows Israel’s forty-year journey through the wilderness from Sinai to the edge of Canaan, mixing census lists, camp rules, rebellions, and ancient poetic blessings—including the priestly blessing of chapter 6.',
    sourceVariance:
      'Our oldest surviving biblical words anywhere come from Numbers: tiny 7th-century BCE silver amulets found in Jerusalem preserve the priestly blessing (6:24–26) centuries before the Dead Sea Scrolls. Later copies show minor differences in census totals and a few harmonized lines in Qumran and Samaritan manuscripts.',
    whatWeLearn:
      'The Ketef Hinnom silver scrolls give us tangible proof that recognizable Hebrew scripture was already cherished and worn as a blessing before the Babylonian exile.',
  },
  deuteronomy: {
    estimatedWritten: 'c. 1400–600 BCE (final form c. 7th–6th c. BCE)',
    literaryType: 'Farewell covenant speeches & renewal of the law',
    aboutTheBook:
      'Deuteronomy is structured like an ancient Near Eastern treaty delivered as Moses’ final addresses to a new generation about to enter the land, centering on wholehearted devotion to God (the Shema).',
    sourceVariance:
      'Deuteronomy was one of the most popular books at Qumran, with over thirty surviving copies. Most read very close to our standard Hebrew text, though a few famous verses—such as the Song of Moses in chapter 32—preserve slightly fuller ancient lines in Qumran scrolls and the Greek Septuagint that modern translations often adopt or footnote.',
    whatWeLearn:
      'Because so many early copies survived, Deuteronomy offers one of our clearest windows into how ancient Jewish readers memorized scripture and why modern translators occasionally draw on a Dead Sea Scroll reading.',
  },
  joshua: {
    estimatedWritten: 'c. 1200–550 BCE',
    literaryType: 'Historical narrative & tribal land boundaries',
    aboutTheBook:
      'Joshua recounts Israel’s entry into Canaan under Moses’ successor, the battles and treaties that followed, and the geographic allotment of land among the twelve tribes.',
    sourceVariance:
      'The ancient Greek translation of Joshua is noticeably shorter (about 4–5% fewer words) than the medieval Hebrew text, and a Dead Sea Scroll (4QJosh-a) places the altar ceremony of chapter 8 right after crossing the Jordan. Modern translations follow the Hebrew while noting these early differences.',
    whatWeLearn:
      'Comparing the Hebrew, Greek, and Qumran copies shows how historical books were sometimes lightly edited and rearranged as Israel’s national story was compiled into a larger history.',
  },
  judges: {
    estimatedWritten: 'c. 1050–550 BCE (contains very ancient poetry)',
    literaryType: 'Heroic cycle stories & early victory poetry',
    aboutTheBook:
      'Judges portrays the turbulent era before Israel had kings, telling dramatic stories of charismatic deliverers like Deborah, Gideon, and Samson—and preserving the Song of Deborah, widely viewed as some of the oldest poetry in the Bible.',
    sourceVariance:
      'Most of Judges is steady across manuscripts, though one Dead Sea Scroll fragment (4QJudg-a) omits a short prophetic speech in chapter 6:7–10, and the ancient Greek versions exist in two distinct translation styles.',
    whatWeLearn:
      'The manuscripts highlight how Israel’s earliest tribal legends were stitched together with editorial commentary to form a cautionary tale about leadership and faithfulness.',
  },
  ruth: {
    estimatedWritten: 'c. 1000–450 BCE',
    literaryType: 'Short literary novella & family story',
    aboutTheBook:
      'Set during the turbulent days of the judges, Ruth is an intimate, artfully crafted story of loyalty, kindness, and redemption following a Moabite widow who becomes the great-grandmother of King David.',
    sourceVariance:
      'Ruth is remarkably consistent across four Dead Sea Scroll fragments, the ancient Greek translation, and medieval Hebrew codices, with only tiny spelling variations and traditional margin notes (where scribes preserved an older spelling while indicating how to read it aloud).',
    whatWeLearn:
      'Even a brief, beloved folk-style story was copied with the same precision as legal scrolls, preserving its delicate wordplay and dialogue virtually untouched.',
  },
  '1-samuel': {
    estimatedWritten: 'c. 1000–550 BCE',
    literaryType: 'Royal biography & political history',
    aboutTheBook:
      '1 Samuel traces Israel’s dramatic transition from tribal judges to monarchy, following the prophet Samuel, the rise and tragic unraveling of King Saul, and the early adventures of young David.',
    sourceVariance:
      '1 Samuel has some of the most fascinating manuscript differences in the Old Testament. The Dead Sea Scrolls (especially 4QSam-a) and the ancient Greek translation preserve a shorter David-and-Goliath story in chapter 17 and include an extra paragraph before chapter 11 explaining King Nahash’s cruelty—which several modern Bibles now restore.',
    whatWeLearn:
      'Samuel is a textbook example of how discovering the Dead Sea Scrolls solved centuries-old puzzles, showing that earlier Greek differences were not mistakes by translators but reflected a genuine ancient Hebrew text.',
  },
  '2-samuel': {
    estimatedWritten: 'c. 1000–550 BCE',
    literaryType: 'Court history, royal chronicle & poetry',
    aboutTheBook:
      '2 Samuel chronicles King David’s reign—his triumphs in uniting Israel and establishing Jerusalem alongside candid, unvarnished accounts of his moral failures and family turmoil.',
    sourceVariance:
      'Like 1 Samuel, the standard medieval Hebrew text suffered a few accidental copying slips over the centuries (such as a famously garbled number or missing phrase). Dead Sea Scroll fragments and the Greek translation frequently preserve the smoother, more complete original wording.',
    whatWeLearn:
      'Comparing our surviving copies lets translators repair ancient copying slips rather than guessing, giving us a clearer picture of Israel’s most candid royal biography.',
  },
  '1-kings': {
    estimatedWritten: 'c. 600–540 BCE (drawing on older royal annals)',
    literaryType: 'Royal annals & prophetic stories',
    aboutTheBook:
      '1 Kings opens with King Solomon’s wisdom and the building of the Jerusalem Temple, then tracks the kingdom’s split into Israel and Judah and the dramatic ministry of the prophet Elijah.',
    sourceVariance:
      'The medieval Hebrew text and the ancient Greek translation occasionally order chapters differently (such as chapters 20–21) and preserve slightly different timelines for kings’ reigns, along with extra summary notes in the Greek.',
    whatWeLearn:
      'Looking at both traditions reveals how ancient historians drew on earlier court archives and arranged Solomon’s and Elijah’s stories to teach theological lessons to exiles.',
  },
  '2-kings': {
    estimatedWritten: 'c. 560–530 BCE',
    literaryType: 'Royal chronicle & prophetic history',
    aboutTheBook:
      '2 Kings continues the parallel histories of the northern and southern kingdoms, featuring the prophet Elisha, waves of reform and decline, and the eventual falls of Samaria and Jerusalem.',
    sourceVariance:
      'Our surviving Hebrew and Greek witnesses agree closely on the main narrative, with differences mostly confined to regnal dates, spelling of foreign names, and minor phrasing variations—plus parallel accounts in Isaiah 36–39 and Jeremiah 52 that let us cross-check whole chapters.',
    whatWeLearn:
      'Because parts of 2 Kings also appear in Isaiah and Chronicles, comparing those parallel manuscripts shows how carefully scribes copied political history even during times of national upheaval.',
  },
  '1-chronicles': {
    estimatedWritten: 'c. 450–350 BCE',
    literaryType: 'Genealogical archive & priestly history',
    aboutTheBook:
      'Written for a community rebuilding after the Babylonian exile, 1 Chronicles begins with sweeping family trees from Adam onward before retelling King David’s reign with special focus on worship, music, and Temple preparation.',
    sourceVariance:
      'Very little of Chronicles survived at Qumran (only a single tiny fragment of 2 Chronicles), so modern translations rely primarily on the medieval Hebrew text alongside the ancient Greek and Syriac versions. Most differences occur in long lists of personal and place names.',
    whatWeLearn:
      'Comparing Chronicles with the older books of Samuel and Kings lets us watch an ancient biblical author actively retell familiar history to give a post-exile generation hope and identity.',
  },
  '2-chronicles': {
    estimatedWritten: 'c. 450–350 BCE',
    literaryType: 'Temple-centered history of Judah’s kings',
    aboutTheBook:
      '2 Chronicles follows Solomon’s dedication of the Temple and the story of Judah’s kings all the way to the Babylonian exile, ending on a hopeful note with Persia’s decree allowing exiles to return home.',
    sourceVariance:
      'Surviving manuscripts agree well overall, with variations mainly in large battle numbers, royal names, and occasional spelling slips where the Greek translation or parallel chapters in Kings help clarify an obscure phrase.',
    whatWeLearn:
      'Seeing where scribes copied huge numerical figures differently reminds us to read ancient Near Eastern numbers with care while appreciating how steadily the core story was preserved.',
  },
  ezra: {
    estimatedWritten: 'c. 440–350 BCE',
    literaryType: 'Historical memoir, Persian edicts & community archive',
    aboutTheBook:
      'Ezra tells how Jewish exiles returned from Babylon to rebuild the Jerusalem Temple and renew community life, quoting official Persian court documents in Aramaic alongside Hebrew narrative.',
    sourceVariance:
      'Ezra and Nehemiah were originally transmitted together as a single scroll. Aside from variations in long lists of returning families (which can be compared between Ezra 2 and Nehemiah 7), the main Hebrew and Aramaic text is stable—though an alternate Greek edition (1 Esdras) rearranges parts of the story.',
    whatWeLearn:
      'Ezra’s mix of Hebrew narrative and official Aramaic letters gives us a rare window into how biblical books preserved real imperial correspondence.',
  },
  nehemiah: {
    estimatedWritten: 'c. 430–350 BCE',
    literaryType: 'First-person governor’s memoir & civic record',
    aboutTheBook:
      'Nehemiah preserves the vivid first-person diary of a Jewish cupbearer to the Persian king who returned to rebuild Jerusalem’s shattered walls in fifty-two days and lead civic and spiritual renewal.',
    sourceVariance:
      'No Dead Sea Scroll fragments of Nehemiah have been found, so our earliest complete records come from the ancient Greek translation and the medieval Hebrew Leningrad Codex. The text is remarkably steady apart from minor differences in family lists and name spellings.',
    whatWeLearn:
      'Even without Qumran fragments, the tight agreement between the Greek translation and the medieval Hebrew codex shows how reliably Nehemiah’s memoir was carried down across centuries.',
  },
  esther: {
    estimatedWritten: 'c. 450–300 BCE',
    literaryType: 'Diaspora court drama & festival origin story',
    aboutTheBook:
      'Set in the Persian capital of Susa, Esther is a suspenseful story of courage, palace intrigue, and survival explaining the origins of the Jewish festival of Purim—notably without ever mentioning God’s name in the Hebrew text.',
    sourceVariance:
      'Esther is one of the Bible’s clearest examples of multiple ancient editions: while no copies turned up at Qumran, the ancient Greek Septuagint includes six long dramatic additions (prayers, royal decrees, and a dream) that are absent from the shorter Hebrew text used in Jewish and Protestant Bibles.',
    whatWeLearn:
      'Comparing the shorter Hebrew Esther with the expanded Greek version shows how ancient readers loved this story and sometimes added explicit prayers to draw out its hidden spiritual themes.',
  },
  job: {
    estimatedWritten: 'c. 700–400 BCE (setting evokes much older times)',
    literaryType: 'Poetic wisdom drama & philosophical dialogue',
    aboutTheBook:
      'Job wrestles honestly with innocent suffering through a prose opening and closing wrapped around soaring poetic debates between Job, his friends, and finally God speaking from a whirlwind.',
    sourceVariance:
      'Job contains more rare Hebrew words than almost any other biblical book. The ancient Greek translation is roughly one-sixth shorter than the Hebrew, often smoothing out difficult poetic lines, while Qumran yielded both Hebrew fragments and an ancient Aramaic translation (targum).',
    whatWeLearn:
      'Comparing the dense Hebrew poetry with the shorter Greek version lets us see how even ancient translators wrestled with Job’s bold, unusual vocabulary.',
  },
  psalms: {
    estimatedWritten: 'c. 1000–400 BCE (collected over centuries)',
    literaryType: 'Ancient worship songs, laments & prayers',
    aboutTheBook:
      'Psalms is Israel’s songbook—150 poems covering joy, grief, anger, trust, and awe, gathered into five books over several centuries for both personal prayer and Temple worship.',
    sourceVariance:
      'More copies of Psalms were found among the Dead Sea Scrolls than any other book (nearly 40 scrolls). The first two-thirds match our standard text closely, while the final third (Psalms 90–150) appears in different arrangements at Qumran and sometimes includes extra psalms like Psalm 151 (also in the Greek Bible).',
    whatWeLearn:
      'The Qumran Psalms scrolls show us a living hymnbook in the final stages of being compiled—and occasionally restore a missing poetic line, like the lost “nun” verse of the alphabetic Psalm 145.',
  },
  proverbs: {
    estimatedWritten: 'c. 950–500 BCE (compiled from multiple collections)',
    literaryType: 'Short wisdom sayings & poetic advice',
    aboutTheBook:
      'Proverbs gathers bite-sized insights on practical living, speech, friendship, work, and character—combining collections linked to Solomon, Hezekiah’s scribes, and other ancient sages.',
    sourceVariance:
      'The medieval Hebrew text is very clean, while the ancient Greek translation rearranges the order of the later collections (chapters 24–31) and occasionally adds extra poetic couplets or paraphrases a sharp proverb into gentler moral advice.',
    whatWeLearn:
      'Comparing the Hebrew and Greek editions shows how wisdom collections were flexibly arranged and adapted for new audiences, including Greek-speaking Jewish communities in Egypt.',
  },
  ecclesiastes: {
    estimatedWritten: 'c. 450–250 BCE (traditional link to Solomon)',
    literaryType: 'Reflective philosophical wisdom essay',
    aboutTheBook:
      'Spoken by “the Teacher” (Qoheleth), Ecclesiastes reflects candidly on the fleeting nature of life, work, wealth, and pleasure—urging readers to receive everyday joys as gifts from God.',
    sourceVariance:
      'Despite its unusual late Hebrew style, Ecclesiastes was copied with remarkable fidelity. Two Dead Sea Scroll fragments from around 175–150 BCE already match our medieval Hebrew text almost word for word.',
    whatWeLearn:
      'Finding a 2nd-century BCE scroll at Qumran confirms that Ecclesiastes was already treasured and carefully standardized not long after it was written.',
  },
  'song-of-solomon': {
    estimatedWritten: 'c. 950–300 BCE',
    literaryType: 'Lyric love poetry & wedding songs',
    aboutTheBook:
      'Song of Solomon (Song of Songs) is a lush collection of ancient love poems celebrating desire, beauty, and mutual devotion between two lovers in imagery drawn from gardens, vineyards, and spices.',
    sourceVariance:
      'Most manuscripts agree closely, though two Dead Sea Scroll fragments (4QCant-a and 4QCant-b) appear to be abbreviated editions that skip certain sections—possibly pocket-sized anthology copies made for personal reading or singing.',
    whatWeLearn:
      'The Qumran fragments give us a charming glimpse of ancient readers excerpting favorite love poems, while the complete Hebrew and Greek texts preserved the full lyrical cycle intact.',
  },
  isaiah: {
    estimatedWritten: 'c. 740–520 BCE',
    literaryType: 'Prophetic poetry, oracles & visions of renewal',
    aboutTheBook:
      'Isaiah is the crown jewel of Hebrew prophecy, moving from warnings to 8th-century BCE Jerusalem through comfort for Babylonian exiles to sweeping visions of a restored creation and a Suffering Servant.',
    sourceVariance:
      'The Great Isaiah Scroll from Qumran (c. 125 BCE) is the oldest complete manuscript of any biblical book—about 1,000 years older than our medieval Hebrew codices. Astonishingly, it agrees with the medieval text over 95% of the time; most differences are spelling habits, with a few famous restorations like the word “light” in Isaiah 53:11.',
    whatWeLearn:
      'Isaiah is the single best proof of how accurately Jewish scribes transmitted Scripture across a full millennium, while showing how one ancient scroll can still illuminate a treasured verse.',
  },
  jeremiah: {
    estimatedWritten: 'c. 626–580 BCE',
    literaryType: 'Prophetic oracles, personal laments & biographical drama',
    aboutTheBook:
      'Jeremiah captures the heartbreaking ministry of a prophet who warned Jerusalem before its destruction by Babylon—blending fiery poems, candid prayers of anguish, and eyewitness prose narratives.',
    sourceVariance:
      'Jeremiah presents the biggest edition difference in the entire Old Testament: the ancient Greek translation (and two Dead Sea Scrolls, 4QJer-b and 4QJer-d) is about one-seventh shorter than the standard Hebrew text and places the oracles against foreign nations in the middle of the book instead of the end.',
    whatWeLearn:
      'Discovering both the shorter and longer Hebrew editions side by side at Qumran confirms that Jeremiah genuinely circulated in an earlier shorter edition and a later expanded edition—much like an author’s first and second printings.',
  },
  lamentations: {
    estimatedWritten: 'c. 586–520 BCE (soon after Jerusalem’s fall)',
    literaryType: 'Acrostic funeral poetry & communal grief songs',
    aboutTheBook:
      'Lamentations is a cycle of five poignant poems mourning the destruction of Jerusalem in 586 BCE. The first four poems are structured as Hebrew alphabet acrostics—channeling overwhelming grief into disciplined artistic form.',
    sourceVariance:
      'Surviving copies agree closely on the emotional core of the poems. One early Dead Sea Scroll fragment (4Q111) rearranges a few poetic words in chapter 1 and reverses the alphabetical order of two Hebrew letters (matching the pattern already seen in chapters 2–4), while medieval scribes preserved occasional spoken-versus-written margin notes.',
    whatWeLearn:
      'Comparing these manuscripts lets us see how ancient Jewish communities memorized, recited, and carefully preserved even the subtle alphabetic craft of their grief poetry.',
  },
  ezekiel: {
    estimatedWritten: 'c. 593–571 BCE',
    literaryType: 'Visionary prophecy, symbolic street theater & temple blueprint',
    aboutTheBook:
      'Written by a priest-prophet living among exiles in Babylon, Ezekiel is packed with surreal visions—from God’s wheeled throne-chariot and the valley of dry bones to a sweeping blueprint of a renewed temple.',
    sourceVariance:
      'Our Hebrew text of Ezekiel is occasionally dense or slightly roughened from copying, while an early Greek papyrus (Papyrus 967, c. 200 CE) is about 4–5% shorter and places the dry-bones vision (chapter 37) right after chapters 38–39. Six Qumran scrolls and a Masada scroll mostly align with the standard Hebrew.',
    whatWeLearn:
      'Comparing Papyrus 967 with the Masada and medieval Hebrew manuscripts lets us glimpse an earlier stage in how Ezekiel’s dramatic visions were ordered and edited.',
  },
  daniel: {
    estimatedWritten: 'c. 530–165 BCE (debated between exilic and Hellenistic dates)',
    literaryType: 'Court tales (Hebrew & Aramaic) & apocalyptic visions',
    aboutTheBook:
      'Daniel opens with famous stories of faithful exiles in Babylon—the fiery furnace and the lions’ den—before shifting into vivid symbolic visions of rising and falling empires. Uniquely, half the book is written in Aramaic.',
    sourceVariance:
      'Eight Dead Sea Scrolls preserve Daniel, including the exact point where the text switches from Hebrew into Aramaic (2:4) and back again. Meanwhile, the ancient Greek Bible circulated in two translations and includes three extra stories (Susanna, Bel and the Dragon, and the Prayer of Azariah) included in Catholic and Orthodox Bibles.',
    whatWeLearn:
      'The Qumran scrolls confirm that Daniel’s bilingual Hebrew-Aramaic structure is original to the earliest surviving copies, while the Greek versions show how later communities expanded its beloved hero tales.',
  },
  hosea: {
    estimatedWritten: 'c. 755–715 BCE',
    literaryType: 'Passionate prophetic poetry & lived metaphor',
    aboutTheBook:
      'Hosea speaks to the northern kingdom of Israel in its final decades, using the painful metaphor of an unfaithful marriage to portray both heartbreak and God’s fierce, unyielding compassion.',
    sourceVariance:
      'Hosea’s northern Hebrew dialect is punchy and elliptical, making some lines challenging to copy. As a result, the ancient Greek translation and Dead Sea Scroll fragments sometimes help translators untangle an obscure or compressed Hebrew phrase.',
    whatWeLearn:
      'Reading Hosea across Hebrew and Greek witnesses reveals how scribes preserved regional poetic voices even when their idioms became unfamiliar to later generations.',
  },
  joel: {
    estimatedWritten: 'c. 835–400 BCE (date widely debated)',
    literaryType: 'Liturgical prophecy & poetic call to renewal',
    aboutTheBook:
      'Triggered by a devastating locust plague, Joel moves from an urgent call to community repentance to a sweeping promise that God’s Spirit will be poured out on all people—later quoted at Pentecost in Acts 2.',
    sourceVariance:
      'Joel is transmitted as part of the single “Book of the Twelve” minor prophets scroll. Surviving Qumran fragments, the Murabba‘at scroll (c. 132 CE), and medieval Hebrew codices match remarkably closely with very few textual variants.',
    whatWeLearn:
      'Joel’s steady preservation shows that even short prophetic books were bundled together on one scroll so none of them would be lost over the centuries.',
  },
  amos: {
    estimatedWritten: 'c. 760–750 BCE',
    literaryType: 'Prophetic poetry & social-justice indictment',
    aboutTheBook:
      'Spoken by a Judean shepherd and fig-tree tender sent north to Israel, Amos delivers thunderous poetry calling out wealth inequality, corrupt courts, and empty religious ritual.',
    sourceVariance:
      'Amos is very stable across Hebrew manuscripts, though one famous verse (9:12) reads “remnant of Edom” in Hebrew and “remnant of humanity” (Edom vs. Adam—a one-letter Hebrew shift) in the Greek Septuagint, which is the version quoted in Acts 15.',
    whatWeLearn:
      'That single-letter difference in Amos 9:12 is a memorable example of how early Christian writers often read and quoted the Old Testament in its Greek translation.',
  },
  obadiah: {
    estimatedWritten: 'c. 586–500 BCE (or c. 845 BCE)',
    literaryType: 'Brief prophetic oracle of judgment & hope',
    aboutTheBook:
      'At just 21 verses, Obadiah is the shortest book in the Old Testament—a sharp poetic protest against neighboring Edom for gloating and looting during Jerusalem’s fall.',
    sourceVariance:
      'Obadiah’s Hebrew text is remarkably consistent from the Judean Desert scroll at Wadi Murabba‘at (c. 132 CE) to the medieval codices, and its opening verses closely parallel Jeremiah 49, letting scholars compare shared prophetic traditions.',
    whatWeLearn:
      'Because Obadiah was copied alongside the other eleven Minor Prophets on a single scroll, even a 21-verse poem survived intact across two millennia.',
  },
  jonah: {
    estimatedWritten: 'c. 750–400 BCE',
    literaryType: 'Satirical prophetic short story & psalm of rescue',
    aboutTheBook:
      'Unlike other prophetic books, Jonah is a brisk, ironic story about a reluctant prophet who runs the opposite way from God’s call—raising big questions about mercy toward outsiders and enemies.',
    sourceVariance:
      'Jonah is exceptionally well preserved across Qumran fragments, the Wadi Murabba‘at scroll, and the medieval Hebrew text. One entertaining difference appears in 3:4: the Hebrew announces Nineveh will be overthrown in “forty days,” while the Greek Septuagint reads “three days.”',
    whatWeLearn:
      'Seeing how faithfully Jonah’s tightly crafted narrative was copied highlights how much ancient audiences valued both its humor and its message of compassion.',
  },
  micah: {
    estimatedWritten: 'c. 735–700 BCE',
    literaryType: 'Prophetic poetry alternating warning & hope',
    aboutTheBook:
      'A countryside contemporary of Isaiah, Micah confronts corrupt urban elites, promises a humble ruler from Bethlehem, and distills true faith into a famous line: act justly, love mercy, and walk humbly.',
    sourceVariance:
      'Micah was copied carefully across Judean Desert scrolls (including a Qumran commentary scroll and the Naḥal Ḥever Greek scroll). A few wordplay-heavy lines in chapter 1 show minor differences between Hebrew and Greek where translators struggled to carry punning town names into another language.',
    whatWeLearn:
      'Micah’s manuscripts show both the strength of Hebrew preservation and the challenge of translating vivid local wordplay across languages.',
  },
  nahum: {
    estimatedWritten: 'c. 663–612 BCE',
    literaryType: 'Vivid poetic oracle on empire’s fall',
    aboutTheBook:
      'Nahum is a dramatic, cinematic poem celebrating the impending collapse of Nineveh, the brutal capital of the Assyrian Empire—opening with a partial alphabetic hymn on God’s justice.',
    sourceVariance:
      'The Hebrew text is quite steady from the Wadi Murabba‘at scroll and a famous Qumran commentary (Pesher Nahum) down to medieval codices, with only a few minor poetic spelling differences.',
    whatWeLearn:
      'The Qumran commentary on Nahum shows us how ancient Jewish readers applied classic prophetic poems directly to the political crises of their own century.',
  },
  habakkuk: {
    estimatedWritten: 'c. 610–600 BCE',
    literaryType: 'Prophetic dialogue, lament & worship hymn',
    aboutTheBook:
      'Habakkuk dares to question God directly about why injustice goes unpunished—and why an even more ruthless empire (Babylon) would be used to judge Judah—concluding with a fierce hymn of trust.',
    sourceVariance:
      'Habakkuk chapters 1–2 survive in one of the best-preserved Dead Sea Scrolls (the Habakkuk Pesher, c. 50 BCE). It matches our medieval Hebrew text closely, with a handful of minor phrasing variants—and the famous line “the righteous shall live by faith” (2:4) shows subtle pronoun nuances across Hebrew and Greek.',
    whatWeLearn:
      'The Habakkuk scroll lets us look directly at real 1st-century BCE ink for a verse that later shaped Paul’s letters and the Protestant Reformation.',
  },
  zephaniah: {
    estimatedWritten: 'c. 640–622 BCE',
    literaryType: 'Prophetic warning & joyful restoration poem',
    aboutTheBook:
      'Delivering his message during King Josiah’s reign, Zephaniah warns of a sweeping “Day of the LORD” against complacency and idolatry, before closing with a tender portrait of God singing with joy over a restored people.',
    sourceVariance:
      'Zephaniah survives in Judean Desert fragments (Wadi Murabba‘at and Qumran) that align tightly with the medieval Hebrew codices, with only minor wording variations compared to the Greek Septuagint.',
    whatWeLearn:
      'The tight match between 1st–2nd century CE desert scrolls and medieval manuscripts demonstrates the steady hand of generations of scribes.',
  },
  haggai: {
    estimatedWritten: '520 BCE (precisely dated to four speeches)',
    literaryType: 'Dated prophetic sermons',
    aboutTheBook:
      'Haggai records four crisp, calendar-dated speeches delivered over four months in 520 BCE, rallying discouraged returnees in Jerusalem to pick up their tools and rebuild the ruined Temple.',
    sourceVariance:
      'Haggai is one of the cleanest, least varied texts in the Old Testament. The Wadi Murabba‘at scroll and medieval Hebrew manuscripts match almost identically, with the Greek Septuagint adding only a couple of brief clarifying phrases.',
    whatWeLearn:
      'Haggai shows how tightly prose prophetic sermons anchored to specific dates were preserved right from the Persian period.',
  },
  zechariah: {
    estimatedWritten: 'c. 520–480 BCE (chapters 9–14 possibly later)',
    literaryType: 'Night visions, symbolic prophecy & poetic oracles',
    aboutTheBook:
      'A partner to Haggai, Zechariah opens with eight colorful night visions encouraging Jerusalem’s rebuilders, then shifts in chapters 9–14 to vivid poetic promises of a humble king riding on a donkey and a renewed Jerusalem.',
    sourceVariance:
      'The Naḥal Ḥever Greek scroll (c. 50 BCE–50 CE) and Qumran fragments closely match the medieval Hebrew text. One small poetic detail in 12:10 (“look on me / him whom they pierced”) reflects a classic manuscript nuance noted in most modern Bibles.',
    whatWeLearn:
      'The Naḥal Ḥever scroll shows ancient Jewish scribes actively revising the Greek Bible back toward the Hebrew text even before the time of Jesus.',
  },
  malachi: {
    estimatedWritten: 'c. 460–430 BCE',
    literaryType: 'Prophetic courtroom dialogues',
    aboutTheBook:
      'Closing the Old Testament, Malachi uses crisp back-and-forth debates (“You ask… yet I say…”) to challenge half-hearted worship and broken covenants, ending with the promise of Elijah’s return.',
    sourceVariance:
      'Malachi’s Hebrew text is remarkably clean from a 2nd-century BCE Qumran scroll (4QXII-a) through medieval codices. One famously tricky verse on marriage and divorce (2:15–16) has slight wording differences between Hebrew and Greek that explain why English translations vary there.',
    whatWeLearn:
      'Comparing how translators handle Malachi 2:16 reminds us that even when manuscripts agree closely, compressed ancient poetry can still invite thoughtful translation choices.',
  },
  matthew: {
    estimatedWritten: 'c. 70–85 CE (some date c. 55–65 CE)',
    literaryType: 'Ancient biography & teaching Gospel',
    aboutTheBook:
      'Matthew presents Jesus as the promised Messiah and new Moses who fulfills Israel’s scriptures, organizing his ministry around five major teaching blocks—beginning with the Sermon on the Mount.',
    sourceVariance:
      'Matthew is our most widely copied Gospel, attested from 3rd-century papyri (like Papyrus 1 and Papyrus 45) to the great 4th-century parchment codices. Most of the text is remarkably steady; the best-known differences involve later devotional expansions, such as the closing doxology added to the Lord’s Prayer in 6:13.',
    whatWeLearn:
      'Comparing 3rd- and 4th-century manuscripts with later medieval copies lets us see how early worship practices occasionally slipped into the margins and then into the text.',
  },
  mark: {
    estimatedWritten: 'c. 65–70 CE (widely viewed as the earliest Gospel)',
    literaryType: 'Fast-paced ancient biography (Gospel)',
    aboutTheBook:
      'Mark is the shortest, briskest Gospel—moving urgently from Jesus’ baptism through his miracles and confrontations to the cross, emphasizing wonder, mystery, and costly discipleship.',
    sourceVariance:
      'Mark contains one of the two most famous manuscript differences in the New Testament: our two oldest complete Bibles (Codex Vaticanus and Codex Sinaiticus, c. 325–350 CE) end abruptly at 16:8, whereas most later manuscripts include the longer resurrection ending (16:9–20)—which modern Bibles clearly bracket and explain.',
    whatWeLearn:
      'Seeing Codex Vaticanus’s unusual blank column after Mark 16:8 lets you witness with your own eyes how early Christians noticed and wrestled with Mark’s startling original ending.',
  },
  luke: {
    estimatedWritten: 'c. 75–90 CE (some date c. 60–62 CE)',
    literaryType: 'Carefully researched ancient history & Gospel',
    aboutTheBook:
      'Written as volume one of a two-part history (paired with Acts), Luke highlights Jesus’ compassion for the poor, women, and outsiders—preserving beloved parables like the Good Samaritan and the Prodigal Son.',
    sourceVariance:
      'Early Egyptian papyri like Papyrus 75 (c. 175–225 CE) match 4th-century Codex Vaticanus with astonishing precision. A few deeply loved verses—such as Jesus’ prayer from the cross (“Father, forgive them,” 23:34) and the angel strengthening him in Gethsemane (22:43–44)—are absent in some early manuscripts and present in others.',
    whatWeLearn:
      'Papyrus 75 proves that the careful text found in 4th-century codices was not invented in the 300s—it was already being copied faithfully in Egypt a full century earlier.',
  },
  john: {
    estimatedWritten: 'c. 85–95 CE',
    literaryType: 'Reflective theological Gospel',
    aboutTheBook:
      'John opens with a poetic meditation on Jesus as the eternal Word made flesh and unfolds around seven miraculous “signs” and intimate conversations exploring life, light, and belief.',
    sourceVariance:
      'John has the earliest surviving New Testament fragment of all—Papyrus 52 (c. 125 CE), just decades after the Gospel was written—alongside nearly complete c. 200 CE copies (Papyrus 66 and 75). The most famous difference is the story of the woman caught in adultery (7:53–8:11), which is absent from all our earliest Greek manuscripts before c. 400 CE.',
    whatWeLearn:
      'Because John’s manuscripts reach almost back to the first century, comparing them gives us unmatched clarity on both the stability of the core Gospel and how a beloved oral story later entered the text.',
  },
  acts: {
    estimatedWritten: 'c. 75–90 CE (some date c. 62 CE)',
    literaryType: 'Early church history & travel narrative',
    aboutTheBook:
      'Luke’s sequel follows the explosive first thirty years of the Jesus movement—from Pentecost in Jerusalem through Peter’s ministry and Paul’s Mediterranean journeys all the way to Rome.',
    sourceVariance:
      'Acts is famous for circulating in two noticeably different ancient text forms: the concise Alexandrian edition (in our earliest papyri and 4th-century codices) and a lively “Western” edition (seen in Codex Bezae, c. 400 CE) that is about 8–10% longer with extra geographic details and vivid dialogue.',
    whatWeLearn:
      'Comparing Codex Bezae with Papyrus 45 and Vaticanus lets us see how early storytellers and scribes occasionally fleshed out narrative details while keeping the core events intact.',
  },
  romans: {
    estimatedWritten: 'c. 57 CE (from Corinth)',
    literaryType: 'Extended theological & pastoral letter',
    aboutTheBook:
      'Paul’s longest, most carefully argued letter introduces his understanding of the gospel to a diverse Roman church of Jewish and Gentile believers, exploring grace, faith, Israel’s story, and everyday love.',
    sourceVariance:
      'Romans is superbly preserved from c. 200 CE (Papyrus 46) onward. The main structural variation is where the closing blessing (16:25–27) appears—some manuscripts place it at the end of chapter 14, others at chapter 15, and most at chapter 16—suggesting shorter circular copies may have been shared with other churches.',
    whatWeLearn:
      'Tracking where that closing blessing moves across manuscripts gives us a real historical clue about how Paul’s letter to one city quickly became a shared classic for churches everywhere.',
  },
  '1-corinthians': {
    estimatedWritten: 'c. 53–55 CE (from Ephesus)',
    literaryType: 'Practical pastoral letter',
    aboutTheBook:
      'Written to a lively, fractious young church in Greece, 1 Corinthians tackles real-world divisions, ethics, spiritual gifts, and resurrection hope—including the famous chapter 13 hymn to love.',
    sourceVariance:
      'Attracted by its practical wisdom, churches copied 1 Corinthians constantly. Papyrus 46 (c. 200 CE) and the 4th-century codices agree very closely; minor well-known questions include a single-letter difference in 13:3 (“burn my body” vs. “boast”) and the placement of 14:34–35 in a handful of Western manuscripts.',
    whatWeLearn:
      'Seeing how scribes handled a single-letter difference in 13:3 shows how carefully modern editors weigh both manuscript age and how ancient Greek letters sounded aloud.',
  },
  '2-corinthians': {
    estimatedWritten: 'c. 55–56 CE (from Macedonia)',
    literaryType: 'Deeply personal pastoral & defense letter',
    aboutTheBook:
      '2 Corinthians is Paul’s most emotionally raw letter, defending his fragile, suffering-shaped ministry against flashy critics and arguing that divine strength shines brightest through human weakness.',
    sourceVariance:
      'All surviving manuscripts—starting with Papyrus 46 (c. 200 CE)—preserve all thirteen chapters together as a single unified letter, with only minor wording and grammatical smoothing variants across later copies.',
    whatWeLearn:
      'Even though scholars often debate whether Paul originally sent chapters 10–13 as a separate note, every surviving ancient copy shows the church cherished and circulated the whole letter together from very early on.',
  },
  galatians: {
    estimatedWritten: 'c. 48–55 CE',
    literaryType: 'Passionate open letter & debate',
    aboutTheBook:
      'Written in white-hot urgency, Galatians argues that Gentile believers are welcomed fully into God’s family by faith rather than through Mosaic boundary markers, culminating in the famous “fruit of the Spirit.”',
    sourceVariance:
      'Galatians is preserved cleanly from Papyrus 46 (c. 200 CE) through the great 4th-century codices. Variations are small and rarely affect the argument—such as a single word in 2:5 about whether Paul yielded “for a moment” or “not even for a moment.”',
    whatWeLearn:
      'The tight agreement of our earliest copies lets us hear Paul’s unfiltered voice and rapid-fire rhetoric almost exactly as the Galatian churches first heard it read aloud.',
  },
  ephesians: {
    estimatedWritten: 'c. 60–90 CE (debated between Paul’s imprisonment and later school)',
    literaryType: 'Meditative circular letter & prayer',
    aboutTheBook:
      'Ephesians soars with grand cosmic prayers about unity across ethnic divides, followed by grounded advice for households and the vivid image of putting on the “armor of God.”',
    sourceVariance:
      'One fascinating detail stands out in 1:1: our very oldest manuscripts (Papyrus 46, Vaticanus, and Sinaiticus) omit the words “in Ephesus,” leaving a blank or general greeting—strong physical evidence that it was written as a circular letter meant to travel from church to church.',
    whatWeLearn:
      'That tiny two-word omission in 1:1 is a classic case where looking directly at early manuscripts uncovers how the book was actually used in the first century.',
  },
  philippians: {
    estimatedWritten: 'c. 54–62 CE (written from prison)',
    literaryType: 'Warm friendship & thank-you letter',
    aboutTheBook:
      'Sent from prison to Paul’s closest partner church in Greece, Philippians overflows with gratitude, joy, and one of the earliest Christian hymns celebrating Christ’s humility (2:6–11).',
    sourceVariance:
      'Philippians is extraordinarily steady from Papyrus 46 (c. 200 CE) onward, with only tiny spelling, word-order, or pronoun variants that never obscure its warmth or meaning.',
    whatWeLearn:
      'Its clean manuscript trail lets us read one of the earliest worship hymns of the Jesus movement virtually unchanged from the second century.',
  },
  colossians: {
    estimatedWritten: 'c. 60–80 CE',
    literaryType: 'Pastoral letter & cosmic Christ hymn',
    aboutTheBook:
      'Written to a small Anatolian town Paul had never visited, Colossians opens with a majestic poem praising Christ as the image of the invisible God and urges believers not to be intimidated by rival spiritual rules.',
    sourceVariance:
      'Preserved in Papyrus 46 (c. 200 CE) and the great 4th-century codices, Colossians has very few notable variants—mostly small preposition or pronoun choices (such as “our” vs. “your” in 1:7 and a phrase about visionary pride in 2:18).',
    whatWeLearn:
      'Comparing early papyri with later copies shows how steadily the letter’s lofty poetic language was maintained even across unfamiliar philosophical vocabulary.',
  },
  '1-thessalonians': {
    estimatedWritten: 'c. 50–51 CE (widely viewed as the oldest NT book)',
    literaryType: 'Warm pastoral encouragement letter',
    aboutTheBook:
      'Likely the very earliest surviving document in the New Testament, 1 Thessalonians is a heartfelt check-in with a brand-new church facing social pressure and grieving loved ones who died before Christ’s return.',
    sourceVariance:
      'Preserved in early papyri (Papyrus 46 and 65) and 4th-century codices, the letter is remarkably clean. Its most charming variant is a single letter in 2:7—did Paul say we were “gentle” (ēpioi) or “like little children” (nēpioi) among you?',
    whatWeLearn:
      'That one-letter difference in 2:7 shows how easily a doubled consonant could slip in continuous uppercase Greek writing—and why comparing multiple early copies is so illuminating.',
  },
  '2-thessalonians': {
    estimatedWritten: 'c. 51–90 CE',
    literaryType: 'Follow-up pastoral letter with apocalyptic warning',
    aboutTheBook:
      'Addressing rumors that the end of the age had already arrived, 2 Thessalonians urges calm steadiness, outlines signs still to come, and encourages everyone to keep working productively.',
    sourceVariance:
      'Attested from c. 300 CE (Papyrus 92) and the major 4th-century codices, 2 Thessalonians has very few differences across manuscripts—only minor pronoun or article tweaks (such as “firstfruits” vs. “from the beginning” in 2:13).',
    whatWeLearn:
      'The stability of this brief letter shows how quickly Paul’s correspondence was gathered and copied together as a unified collection.',
  },
  '1-timothy': {
    estimatedWritten: 'c. 62–100 CE',
    literaryType: 'Pastoral leadership letter',
    aboutTheBook:
      'Addressed to Paul’s younger co-worker in Ephesus, 1 Timothy offers practical guidance on healthy community teaching, selecting trustworthy leaders, caring for widows, and living generously.',
    sourceVariance:
      'While absent from the damaged ending of Papyrus 46, 1 Timothy survives in Codex Sinaiticus (c. 350 CE) and Codex Alexandrinus (c. 425 CE). Its best-known variant is in 3:16: did the early hymn say “He who [ΟΣ] was revealed in flesh” or “God [ΘΣ] was revealed in flesh”—a difference of one horizontal ink stroke in ancient shorthand!',
    whatWeLearn:
      '1 Timothy 3:16 is one of the most visual lessons in paleography: a tiny horizontal stroke inside an uppercase Greek O turns “who” into the sacred abbreviation for “God.”',
  },
  '2-timothy': {
    estimatedWritten: 'c. 64–100 CE',
    literaryType: 'Farewell testament & personal charge',
    aboutTheBook:
      'Written as a poignant final farewell from a cold Roman prison, 2 Timothy urges courage, endurance, and passing faithful teaching on to the next generation—even asking Timothy to bring a warm cloak and parchment scrolls.',
    sourceVariance:
      'Well attested in 4th- and 5th-century uncial codices (Sinaiticus, Alexandrinus) and early Latin and Syriac translations, 2 Timothy shows very low textual variation across its four chapters.',
    whatWeLearn:
      'Paul’s request in 4:13 to “bring the books, and above all the parchments” actually gives us a first-century peek at the very physical scrolls and notebooks behind this app.',
  },
  titus: {
    estimatedWritten: 'c. 62–100 CE',
    literaryType: 'Brief church-leadership letter',
    aboutTheBook:
      'Sent to a trusted colleague organizing new congregations on the island of Crete, Titus connects sound character and everyday neighborliness directly to the grace of God.',
    sourceVariance:
      'Despite its brevity, Titus enjoys one of the earliest papyrus witnesses among the Pastoral Letters—Papyrus 32 (c. 200 CE)—which matches Codex Sinaiticus and later manuscripts very closely.',
    whatWeLearn:
      'Papyrus 32 shows that even short, three-chapter personal instructions were already being copied into codices in Egypt by the year 200.',
  },
  philemon: {
    estimatedWritten: 'c. 54–62 CE (from prison)',
    literaryType: 'Personal appeal letter',
    aboutTheBook:
      'At just 25 verses, Philemon is a masterclass in gentle persuasion: Paul writes to a wealthy house-church host appealing for him to welcome back his runaway enslaved worker Onesimus “no longer as a slave, but as a beloved brother.”',
    sourceVariance:
      'Preserved in early papyri (Papyrus 87, c. 225 CE) and 4th-century codices, Philemon is virtually spotless across manuscripts—with only one tiny spelling puzzle in verse 9 (“old man” vs. “ambassador,” differing by one Greek letter).',
    whatWeLearn:
      'That a 25-verse private appeal survived intact from the 200s onward shows how deeply the early church treasured its radical message of human equality.',
  },
  hebrews: {
    estimatedWritten: 'c. 60–90 CE (anonymous author)',
    literaryType: 'Polished sermon & theological essay',
    aboutTheBook:
      'Written in some of the finest classical Greek in the New Testament, Hebrews encourages weary believers not to drift away, explaining Jesus’ priesthood through the symbols of Israel’s ancient sanctuary and a celebrated “hall of faith.”',
    sourceVariance:
      'Preserved almost completely in Papyrus 46 (c. 200 CE) and the 4th-century codices, Hebrews is very stable. Its most thought-provoking variant sits in 2:9: did Jesus taste death “by the grace of God” or “apart from God” (two visually similar Greek words)?',
    whatWeLearn:
      'Noticing where manuscripts place Hebrews—right after Romans in Papyrus 46, or after Paul’s letters in later Bibles—shows how early Christians debated who wrote this brilliant anonymous sermon.',
  },
  james: {
    estimatedWritten: 'c. 45–90 CE',
    literaryType: 'Wisdom sermon & practical letter',
    aboutTheBook:
      'Echoing both the Proverbs and Jesus’ Sermon on the Mount, James is brisk, punchy, and practical—insisting that genuine faith shows up in how we tame our tongues, treat the poor, and act with mercy.',
    sourceVariance:
      'James survives in several 3rd-century papyri (including Papyrus 20, 23, and 100) and all major 4th-century codices. The text is remarkably consistent, with only minor wording variations like “faith” vs. “works” nuances in chapter 2 and “humility” phrasing in chapter 4.',
    whatWeLearn:
      'Early papyrus fragments from Oxyrhynchus confirm that James circulated widely in Egypt well before the great 4th-century Bibles were compiled.',
  },
  '1-peter': {
    estimatedWritten: 'c. 60–90 CE',
    literaryType: 'Circular encouragement letter',
    aboutTheBook:
      'Addressed to scattered, marginalized believers across Asia Minor, 1 Peter offers dignified resilience—calling them “living stones” and urging honorable, peaceful conduct even when misunderstood.',
    sourceVariance:
      'Preserved completely in the remarkable c. 300 CE Bodmer codex (Papyrus 72) alongside Vaticanus and Sinaiticus, 1 Peter has very few meaningful variants—mostly small spelling and grammatical adjustments.',
    whatWeLearn:
      'Papyrus 72 lets us see a genuine early Christian personal study booklet where 1–2 Peter and Jude were bound together with other favorite devotional writings.',
  },
  '2-peter': {
    estimatedWritten: 'c. 65–125 CE',
    literaryType: 'Farewell warning & reminder letter',
    aboutTheBook:
      'Written as a parting reminder to stay anchored in eyewitness testimony and patient hope, 2 Peter counters skeptics who scoff at Christ’s return—and famously notes that some things in Paul’s letters are “hard to understand.”',
    sourceVariance:
      'Attested in Papyrus 72 (c. 300 CE) and the 4th-century codices, 2 Peter has one very intriguing variant in 3:10: will the earth and its works be “burned up” (later copies) or “found / laid bare” (our earliest manuscripts, now followed by many modern translations)?',
    whatWeLearn:
      'Comparing Papyrus 72 and Vaticanus on 3:10 shows how a surprising original metaphor (“laid bare” before God) was smoothed by later scribes into the more expected phrase “burned up.”',
  },
  '1-john': {
    estimatedWritten: 'c. 85–100 CE',
    literaryType: 'Intimate pastoral sermon & reassurance',
    aboutTheBook:
      'Written in simple, rhythmic language of light, truth, and love, 1 John reassures a community shaken by a painful church split—giving us the memorable summary “God is love.”',
    sourceVariance:
      '1 John is famously linked to the clearest late addition in the New Testament: the Trinitarian phrase in 5:7–8 (the “Three Heavenly Witnesses” in the KJV), which does not appear in any Greek manuscript before the 14th century and originated as a Latin margin note.',
    whatWeLearn:
      'Tracing how a Latin sermon comment on 1 John 5:7–8 entered medieval Bibles—and why modern translations remove it—gives a crystal-clear demonstration of how textual scholarship works.',
  },
  '2-john': {
    estimatedWritten: 'c. 85–100 CE',
    literaryType: 'Brief postcard-sized pastoral note',
    aboutTheBook:
      'At just 13 verses—sized to fit on a single standard sheet of papyrus—2 John urges a sister church (“the elect lady”) to hold together warm hospitality and discerning truth.',
    sourceVariance:
      'Preserved cleanly from the 4th-century codices Vaticanus and Sinaiticus onward, 2 John has virtually no significant differences, aside from minor pronoun swaps (“our” vs. “your” joy in verse 12).',
    whatWeLearn:
      'Its exact length matches a single sheet of ancient papyrus, helping us visualize the physical size of everyday early Christian correspondence.',
  },
  '3-john': {
    estimatedWritten: 'c. 85–100 CE',
    literaryType: 'Personal postcard-sized letter',
    aboutTheBook:
      'The shortest book in the Bible by word count, 3 John is a vivid personal note praising a generous host named Gaius while calling out a turf-protective local leader named Diotrephes.',
    sourceVariance:
      'Like 2 John, 3 John is remarkably uniform across Codex Vaticanus, Codex Sinaiticus, and later Greek manuscripts, with only tiny spelling differences in names or pronouns.',
    whatWeLearn:
      'Even a brief, candid note about local church personalities was faithfully preserved—reminding us how human and real early Christian communities were.',
  },
  jude: {
    estimatedWritten: 'c. 65–100 CE',
    literaryType: 'Energetic one-chapter warning & doxology',
    aboutTheBook:
      'Packed with dramatic Old Testament examples and allusions to Jewish traditions like 1 Enoch, Jude urges believers to contend for faithful living and closes with one of Scripture’s most beloved blessings.',
    sourceVariance:
      'Preserved in Papyrus 72 (c. 300 CE) and the 4th-century codices, Jude has two fascinating variants: verse 5 reads “Jesus” (rather than “the Lord”) saved the people out of Egypt in several very early copies, and verses 22–23 show whether mercy is shown to two groups or three.',
    whatWeLearn:
      'Jude verse 5 is a great example of how scribes sometimes softened a bold, startling early reading (“Jesus saved Israel out of Egypt”) into the more conventional title “the Lord.”',
  },
  revelation: {
    estimatedWritten: 'c. 95 CE (some date c. 68–70 CE)',
    literaryType: 'Apocalyptic vision, political critique & circular letter',
    aboutTheBook:
      'Sent to seven churches in Roman Asia, Revelation uses rich Old Testament imagery—beasts, trumpets, worship choirs, and a radiant new Jerusalem—to pull back the curtain on empire and anchor hope in God’s renewal of all things.',
    sourceVariance:
      'Revelation survived in fewer medieval copies than the Gospels, making our earliest papyri (like Papyrus 47, c. 250–300 CE, and Papyrus 115, c. 300 CE) extraordinarily valuable. Its most famous textual detail is in 13:18: while most manuscripts give the number of the beast as 666, the very early Papyrus 115 reads 616 (matching the Latin spelling of “Nero Caesar”).',
    whatWeLearn:
      'Discovering “616” in Papyrus 115—just as the 2nd-century writer Irenaeus reported—shows how ancient manuscript discoveries directly confirm clues left by the earliest historians.',
  },
};

export function getBookReadableOverview(bookId: string): BookReadableOverview | null {
  return BOOK_READABLE_OVERVIEWS[bookId] ?? null;
}

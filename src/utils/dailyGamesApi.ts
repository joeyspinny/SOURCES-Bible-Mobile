import type {
  ChallengeContext,
  DailyGameId,
  DailyPuzzleBundle,
  DailyPuzzleManifest,
  GameVoteChoice,
  GameVotePayload,
  GameVoteTallies,
  NormalizedBox,
  PlaytestModeId,
  PlaytestModeMeta,
  PlaytestProgress,
  UnifiedDailyRun,
  WitnessConsensusPayload,
  WitnessConsensusResponse,
  WitnessSubmissionPayload,
  WitnessSubmissionResult,
} from '../types/dailyGames';
import unifiedRunsFallback from '../data/unifiedDailyRunsFallback.json';
import { assetUrl } from './assetUrl';
import {
  DEFAULT_OPS_CACHE_TTL_MS,
  OPS_CACHE_PREFIXES,
  getOrFetchCached,
  invalidateOpsCache,
} from './opsCache';

const DAILY_GAMES_STORAGE_KEY = 'sources_daily_games_v1';
const WITNESS_STORAGE_KEY = 'sources_witness_submissions_v1';
const PLAYTEST_MODES_STORAGE_KEY = 'sources_playtest_modes_v1';
const PLAYTEST_VOTER_UID_KEY = 'sources_playtest_voter_uid_v1';
const PLAYTEST_LOCAL_VOTES_KEY = 'sources_playtest_local_votes_v1';
const PLAYTEST_LOCAL_WITNESS_KEY = 'sources_playtest_local_witness_v1';

export const OPS_WORKER_URL =
  (import.meta.env?.VITE_OPS_ENDPOINT as string | undefined)?.replace(/\/+$/, '') ||
  'https://sources-bible-ops.sources-bible.workers.dev';

export interface ScrollSeekDailySummary {
  completed: boolean;
  score: number | null;
  maxScore: number;
  accuracyPts: number | null;
  speedPts: number | null;
  bonusStatus: 'unplayed' | 'verified' | 'flagged';
}

export interface RootBranchDailySummary {
  completedToday: boolean;
  completedDaysCount: number;
  totalDays: number;
  streak: number;
  accurateCount: number;
}

export interface UnifiedDailyRunSummary {
  completedCount: number;
  totalRuns: number;
  bestScore: number | null;
  latestScore: number | null;
  streak: number;
  todayWord: string;
  todayPhonetic: string;
  todayTitle: string;
}

export interface ExpeditionDailySummary {
  completed: boolean;
  score: number | null;
  bestScore: number | null;
  rank: string | null;
  pioneerXp: number | null;
}

export interface DailyGamesSummary {
  day: string;
  scrollSeek: ScrollSeekDailySummary;
  rootAndBranch: RootBranchDailySummary;
  dailyRun: UnifiedDailyRunSummary;
  expedition: ExpeditionDailySummary;
  playtestCompletedCount: number;
  playtestModes: PlaytestProgress['modes'];
  votedChoice: GameVoteChoice | null;
}

interface StoredDailyState {
  scrollSeekByDay: Record<
    string,
    {
      completed: boolean;
      score: number;
      accuracyPts: number;
      speedPts: number;
      bonusStatus: 'unplayed' | 'verified' | 'flagged';
      updatedAt: string;
    }
  >;
  rootBranchByDay: Record<
    string,
    {
      completed: boolean;
      accurate: boolean;
      puzzleId: number;
      updatedAt: string;
    }
  >;
  unifiedRunByDay?: Record<
    string,
    {
      completedRunIds: string[];
      scoresByRunId: Record<string, number>;
      latestScore: number;
      bestScore: number;
      updatedAt: string;
    }
  >;
  expedition?: {
    completed: boolean;
    latestScore: number;
    bestScore: number;
    rank: string;
    pioneerXp: number;
    updatedAt: string;
  };
  unifiedRunStreak?: number;
  rootBranchStreak: number;
  rootBranchCompletedDays: number;
  rootBranchAccurateCount: number;
}

interface StoredWitnessEntry {
  status: 'placed' | 'flagged';
  box: { cx: number; cy: number; w: number; h: number } | null;
  accuracyPts: number;
  consensusCount: number;
  persisted: 'kv' | 'd1' | 'stateless' | 'local';
  submittedAt: string;
}

const bundleCache = new Map<string, DailyPuzzleBundle>();

export const FALLBACK_UNIFIED_RUNS: UnifiedDailyRun[] =
  (unifiedRunsFallback as { runs: UnifiedDailyRun[] }).runs ?? [];

// Hardcoded Day 1 emergency fallback so the app remains 100% playable offline even if all fetches fail.
const EMERGENCY_DAY1_BUNDLE: DailyPuzzleBundle = {"schemaVersion":"3.0","date":"2026-12-10","generatedAt":"2026-12-10T23:47:21.358Z","validation":{"geminiChecked":true,"method":"gemini","checksPassed":true,"notes":"gemini-3-flash-preview multimodal Vision + anti-synonym verified: The word 'נרפא' (healed) is correctly identified in the second line of the provided Great Isaiah Scroll fragment within the specified bounding box. The linguistic check confirms that 'נָשָׂא' (to lift/carry) and 'טָהַר' (to be clean/pure) are distinct Hebrew roots with no synonym overlap."},"scrollSeek":{"id":"scroll-seek-2026-12-10","dayLabel":"Day 1 · 2026-12-10","items":[{"id":"dss-isaiah53-nirpa","order":1,"isBonus":false,"corpus":"Dead Sea Scrolls","manuscriptTitle":"Great Isaiah Scroll (1QIsaᵃ), Col. XLIV","dateLabel":"c. 125 BCE","provenance":"Dead Sea Scrolls Digital Library, Israel Museum, Jerusalem (Shrine of the Book); Google Art Project high-resolution scan","license":"Public domain","wikimediaUrl":"https://commons.wikimedia.org/wiki/File:The_Great_Isaiah_Scroll_MS_A_(1QIsa)_-_Google_Art_Project-x0-y0.jpg","reference":"Isaiah 53:5","language":"Hebrew","testament":"OT","strongs":"H7495","fullVerseEn":"But he was pierced for our transgressions; he was crushed for our iniquities; upon him was the chastisement that brought us peace, and with his wounds we are healed.","highlightTargetEn":"healed","targetOriginal":"נרפא","targetDisplay":"נרפא","targetLexical":"נִרְפָּא","transliteration":"nir-PA","gloss":"we are healed","imageUrl":"/data/daily-puzzles/assets/scroll-seek/dss_isaiah53_nirpa.webp","imageWidth":600,"imageHeight":473,"bbox":{"x":0.4533,"y":0.2304,"w":0.1767,"h":0.1247},"targetBoxSize":{"w":0.2085,"h":0.1559},"hintBand":{"yMin":0.1633,"yMax":0.4223},"scholarlyNote":"Written in bold Herodian-era square script on stitched sheepskin around 125 BCE—over a millennium older than the Masoretic codices—1QIsaᵃ preserves Isaiah 53 almost word-for-word with the later Hebrew tradition."},{"id":"dss-isaiah53-niggas","order":2,"isBonus":false,"corpus":"Dead Sea Scrolls","manuscriptTitle":"Great Isaiah Scroll (1QIsaᵃ), Col. XLIV","dateLabel":"c. 125 BCE","provenance":"Dead Sea Scrolls Digital Library, Israel Museum, Jerusalem (Shrine of the Book); Google Art Project high-resolution scan","license":"Public domain","wikimediaUrl":"https://commons.wikimedia.org/wiki/File:The_Great_Isaiah_Scroll_MS_A_(1QIsa)_-_Google_Art_Project-x0-y0.jpg","reference":"Isaiah 53:7","language":"Hebrew","testament":"OT","strongs":"H5065","fullVerseEn":"He was oppressed, and he was afflicted, yet he opened not his mouth; like a lamb that is led to the slaughter, and like a sheep that before its shearers is silent, so he opened not his mouth.","highlightTargetEn":"oppressed","targetOriginal":"נגש","targetDisplay":"נגש","targetLexical":"נִגַּשׂ","transliteration":"nig-GAS","gloss":"was oppressed","imageUrl":"/data/daily-puzzles/assets/scroll-seek/dss_isaiah53_niggas.webp","imageWidth":600,"imageHeight":473,"bbox":{"x":0.1817,"y":0.666,"w":0.1617,"h":0.1121},"targetBoxSize":{"w":0.1908,"h":0.1401},"hintBand":{"yMin":0.5925,"yMax":0.8515},"scholarlyNote":"Notice the unvocalized consonantal orthography typical of Qumran scrolls: no vowel points appear under נגש, leaving trained scribes to supply the Niphal passive reading from living liturgical tradition."},{"id":"vaticanus-matt1-parthenos","order":3,"isBonus":false,"corpus":"4th-Century Greek Codex","manuscriptTitle":"Codex Vaticanus (Vat.gr.1209), p. 1236","dateLabel":"c. 325–350 CE","provenance":"Biblioteca Apostolica Vaticana (Vat.gr.1209, p. 1236); 19th-century facsimile archive scan","license":"Public domain","wikimediaUrl":"https://commons.wikimedia.org/wiki/File:Codex_Vaticanus_Matthew_1,22-2,18.jpg","reference":"Matthew 1:23","language":"Greek","testament":"NT","strongs":"G3933","fullVerseEn":"Behold, the virgin shall conceive and bear a son, and they shall call his name Immanuel (which means, God with us).","highlightTargetEn":"virgin","targetOriginal":"ΠΑΡΘΕΝΟC","targetDisplay":"ΠΑΡΘΕΝΟC","targetLexical":"παρθένος","transliteration":"par-THE-nos","gloss":"virgin","imageUrl":"/data/daily-puzzles/assets/scroll-seek/vaticanus_matt1_parthenos.webp","imageWidth":600,"imageHeight":454,"bbox":{"x":0.1967,"y":0.2797,"w":0.6333,"h":0.1498},"targetBoxSize":{"w":0.7473,"h":0.1872},"hintBand":{"yMin":0.2278,"yMax":0.4815},"scholarlyNote":"Written on fine vellum in continuous scriptio continua without word spaces, Codex Vaticanus uses the classic 4th-century lunate sigma (C) in ΠΑΡΘΕΝΟC and overbarred nomina sacra nearby (ΚΥ for Κυρίου, ΘC for Θεός)."},{"id":"vaticanus-matt2-bethleem","order":4,"isBonus":false,"corpus":"4th-Century Greek Codex","manuscriptTitle":"Codex Vaticanus (Vat.gr.1209), p. 1236","dateLabel":"c. 325–350 CE","provenance":"Biblioteca Apostolica Vaticana (Vat.gr.1209, p. 1236); 19th-century facsimile archive scan","license":"Public domain","wikimediaUrl":"https://commons.wikimedia.org/wiki/File:Codex_Vaticanus_Matthew_1,22-2,18.jpg","reference":"Matthew 2:1","language":"Greek","testament":"NT","strongs":"G0965","fullVerseEn":"Now after Jesus was born in Bethlehem of Judea in the days of Herod the king, behold, wise men from the east came to Jerusalem.","highlightTargetEn":"Bethlehem","targetOriginal":"ΒΗΘΛΕΕΜ","targetDisplay":"ΒΗΘΛΕΕΜ","targetLexical":"Βηθλεέμ","transliteration":"bayth-le-EM","gloss":"Bethlehem","imageUrl":"/data/daily-puzzles/assets/scroll-seek/vaticanus_matt2_bethleem.webp","imageWidth":600,"imageHeight":439,"bbox":{"x":0.4317,"y":0.7221,"w":0.4083,"h":0.1093},"targetBoxSize":{"w":0.4818,"h":0.1366},"hintBand":{"yMin":0.6902,"yMax":0.8633},"scholarlyNote":"Just above ΕΝ ΒΗΘΛΕΕΜ, a medieval hand added the chapter mark 'C:2' in the left margin alongside the original Alexandrian section numeral (Z) and the abbreviated nomen sacrum ΙΥ (Ἰησοῦ)."},{"id":"leningrad-gen1-bereshit","order":5,"isBonus":false,"corpus":"Leningrad Codex","manuscriptTitle":"Leningrad Codex (Firkovich B 19 A), fol. 1v","dateLabel":"1008 CE","provenance":"National Library of Russia, Saint Petersburg (Ms. Firkovich B 19 A, fol. 1v); USC West Semitic Research / Sefaria digitization","license":"Public domain","wikimediaUrl":"https://commons.wikimedia.org/wiki/File:Leningrad_Codex_Folio_001b.jpg","reference":"Genesis 1:1","language":"Hebrew","testament":"OT","strongs":"H7225","fullVerseEn":"In the beginning, God created the heavens and the earth.","highlightTargetEn":"In the beginning","targetOriginal":"בְּרֵאשִׁית","targetDisplay":"בְּרֵאשִׁית","targetLexical":"בְּרֵאשִׁית","transliteration":"be-re-SHIT","gloss":"In the beginning","imageUrl":"/data/daily-puzzles/assets/scroll-seek/leningrad_gen1_bereshit.webp","imageWidth":600,"imageHeight":470,"bbox":{"x":0.4867,"y":0.2234,"w":0.3733,"h":0.2255},"targetBoxSize":{"w":0.4405,"h":0.2819},"hintBand":{"yMin":0.1936,"yMax":0.4787},"scholarlyNote":"Copied in Cairo in 1008 CE by Samuel ben Jacob and vocalized with Tiberian Masoretic niqqud, cantillation marks, and marginal Masorah notes, the Leningrad Codex is the oldest complete manuscript of the Hebrew Bible."},{"id":"bonus-4q7-gen1-raqia","order":"bonus","isBonus":true,"corpus":"Dead Sea Scrolls","manuscriptTitle":"Qumran Cave 4 Genesis Fragment (4Q7 / 4QGenᵍ)","dateLabel":"c. 50 BCE – 50 CE","provenance":"Qumran Cave 4 (4Q7 / 4QGen-g), Israel Antiquities Authority; Wikimedia Commons CC0 archival image","license":"CC0 1.0 (Public Domain Dedication)","wikimediaUrl":"https://commons.wikimedia.org/wiki/File:Genesis_1_Dead_Sea_Scroll.jpg","reference":"Genesis 1:6","language":"Hebrew","testament":"OT","strongs":"H7549","fullVerseEn":"And God said, Let there be an expanse in the midst of the waters, and let it separate the waters from the waters.","highlightTargetEn":"expanse","targetOriginal":"רקיע","targetDisplay":"רקיע","targetLexical":"רָקִיעַ","transliteration":"ra-KI-a","gloss":"expanse (firmament)","imageUrl":"/data/daily-puzzles/assets/scroll-seek/bonus_4q7_gen1_raqia.webp","imageWidth":600,"imageHeight":475,"bbox":{"x":0.2817,"y":0.5495,"w":0.22,"h":0.1411},"targetBoxSize":{"w":0.2596,"h":0.1764},"hintBand":{"yMin":0.4567,"yMax":0.7833},"scholarlyNote":"Two or Three Witnesses: Carbonized dark Cave 4 leather, a vertical parchment crease, and pale mineral salt encrustation across רקיע cause automated OCR models to hallucinate or drop the token entirely—yet human witnesses tracing 'ויאמר אלהים יהי רקיע' confirm the letters across the crack."}]},"rootAndBranch":{"featuredDayIndex":0,"puzzles":[{"id":1,"dayLabel":"Day 1","language":"Ancient Hebrew","dir":"rtl","word":"נָשָׂא","phonetic":"na-SĀ","speechText":"na-sah","strongs":"H5375","testament":"OT","totalOccurrences":654,"englishQuery":"lift up","prompt":"2 of these verses secretly share this exact ancient word. Tap the 1 impostor.","hint":"Look for the verse about washing and purifying from sin rather than lifting a weight, carrying guilt, or raising a face.","anchor":{"id":"anchor","ref":"Isaiah 53:4","textBefore":"Surely he has ","targetWord":"borne","textAfter":" our griefs and carried our sorrows.","branchMeaning":"Carrying a burden","branchNote":"Here nāśāʾ pictures lifting another person's heavy load onto one's own shoulders.","manuscript":"Great Isaiah Scroll (1QIsaᵃ)","manuscriptDate":"c. 125 BCE","provenance":"Dead Sea Scrolls · Isaiah 53:4","centerpiece":{"imageUrl":"/data/daily-puzzles/assets/rb/p1_centerpiece.webp","width":640,"height":210,"box":{"x":0.8076,"y":0.3913,"w":0.1581,"h":0.2754},"manuscript":"Great Isaiah Scroll (1QIsaᵃ)","date":"c. 125 BCE","verseRef":"Isaiah 53:4"},"proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p1_anchor_proof.webp","width":560,"height":190,"box":{"x":0.7804,"y":0.4167,"w":0.1804,"h":0.3045},"originalForm":"נשא","translit":"nāśāʾ"}},"choices":[{"id":"c1","ref":"Exodus 34:7","textBefore":"...keeping steadfast love for thousands, ","targetWord":"forgiving","textAfter":" iniquity and transgression and sin...","isImpostor":false,"branchMeaning":"Lifting away guilt","branchNote":"In legal and covenant Hebrew, lifting a burden off someone's shoulders became the standard idiom for forgiving sin.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Exodus 34:7","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p1_choice_c1_proof.webp","width":560,"height":190,"box":{"x":0.678,"y":0.36,"w":0.1785,"h":0.3133},"originalForm":"נֹשֵׂא","translit":"nōśēʾ"}},{"id":"c2","ref":"Psalm 51:2","textBefore":"Wash me thoroughly from my iniquity, and ","targetWord":"cleanse","textAfter":" me from my sin!","isImpostor":true,"impostorWord":"טָהַר","impostorTranslit":"ṭāhar (purify/cleanse)","impostorExplain":"Impostor spotted! Psalm 51:2 uses `טַהֲרֵנִי` (from `טָהַר`, *ṭāhar*, 'purify/cleanse') — a completely different verb from `נָשָׂא`.","provenance":"Masoretic Text · Psalm 51:2"},{"id":"c3","ref":"Numbers 6:26","textBefore":"The LORD ","targetWord":"lift up","textAfter":" his countenance upon you and give you peace.","isImpostor":false,"branchMeaning":"Raising one's gaze","branchNote":"To lift one's face toward someone is a warm Hebrew gesture of turning toward them with welcome and favor.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Numbers 6:26","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p1_choice_c3_proof.webp","width":560,"height":190,"box":{"x":0.4475,"y":0.4,"w":0.1514,"h":0.2833},"originalForm":"יִשָּׂא","translit":"yiśśāʾ"}}],"step2":{"prompt":"All 3 verses share this ancient word. Which physical image connects them?","options":[{"id":"a","label":"Pouring oil into a bronze lamp","isCorrect":false},{"id":"b","label":"Lifting up and carrying a weight","isCorrect":true},{"id":"c","label":"Scribing letters onto clay","isCorrect":false}]},"reveal":{"rootLabel":"Lift up / carry","insight":"In Biblical Hebrew, nāśāʾ describes physically lifting or carrying something upward—whether hoisting a heavy load in Isaiah 53:4, raising one's face in welcome in Numbers 6:26, or lifting guilt off a person's shoulders in Exodus 34:7. Even though these senses share one verb, each sentence settles its own specific meaning: 'forgive' in Exodus does not secretly mean 'raise your eyes,' just as 'lift up' in Numbers is a greeting rather than a pardon."},"concordance":{"strongs":"H5375","testament":"OT","totalOccurrences":654,"buckets":[{"id":"lift_up","label":"lift up","count":184},{"id":"bear_carry","label":"bear / carry","count":142},{"id":"forgive","label":"forgive","count":28},{"id":"take","label":"take","count":19}],"entries":[{"ref":"Isaiah 53:4","bucketId":"bear_carry","textBefore":"Surely he has ","targetWord":"borne","textAfter":" our griefs and carried our sorrows.","manuscriptForm":"נָשָׂא","translit":"nāśāʾ","manuscriptTag":"1QIsaᵃ · Dead Sea Scrolls","senseTag":"carry a burden"},{"ref":"Genesis 4:13","bucketId":"bear_carry","textBefore":"Cain said to the LORD, 'My punishment is greater than I can ","targetWord":"bear","textAfter":".'","manuscriptForm":"נְשֹׂא","translit":"nəśōʾ","manuscriptTag":"Leningrad Codex · OT","senseTag":"endure / carry weight"},{"ref":"Exodus 34:7","bucketId":"forgive","textBefore":"...keeping steadfast love for thousands, ","targetWord":"forgiving","textAfter":" iniquity and transgression and sin.","manuscriptForm":"נֹשֵׂא","translit":"nōśēʾ","manuscriptTag":"Leningrad Codex · OT","senseTag":"lift away guilt"},{"ref":"Psalm 32:5","bucketId":"forgive","textBefore":"I said, 'I will confess my transgressions to the LORD,' and you ","targetWord":"forgave","textAfter":" the iniquity of my sin.","manuscriptForm":"נָשָׂאתָ","translit":"nāśāʾtā","manuscriptTag":"Leningrad Codex · OT","senseTag":"pardon / lift off"},{"ref":"Numbers 6:26","bucketId":"lift_up","textBefore":"The LORD ","targetWord":"lift up","textAfter":" his countenance upon you and give you peace.","manuscriptForm":"יִשָּׂא","translit":"yiśśāʾ","manuscriptTag":"Leningrad Codex · OT","senseTag":"turn face in favor"},{"ref":"Psalm 121:1","bucketId":"lift_up","textBefore":"I ","targetWord":"lift up","textAfter":" my eyes to the hills. From where does my help come?","manuscriptForm":"אֶשָּׂא","translit":"ʾeśśāʾ","manuscriptTag":"Leningrad Codex · OT","senseTag":"raise one's gaze"},{"ref":"Exodus 20:7","bucketId":"take","textBefore":"You shall not ","targetWord":"take","textAfter":" the name of the LORD your God in vain.","manuscriptForm":"תִשָּׂא","translit":"ṯiśśāʾ","manuscriptTag":"Leningrad Codex · OT","senseTag":"take up upon lips"}]}},{"id":2,"dayLabel":"Day 2","language":"Ancient Hebrew","dir":"rtl","word":"פָּנִים","phonetic":"pa-NĪM","speechText":"pa-neem","strongs":"H6440","testament":"OT","totalOccurrences":2126,"englishQuery":"face","prompt":"2 of these verses secretly share this exact ancient word. Tap the 1 impostor.","hint":"One verse asks to behold radiant majesty or splendor rather than a face, surface, or personal presence.","anchor":{"id":"anchor","ref":"Genesis 1:2","textBefore":"The earth was without form and void, and darkness was over the ","targetWord":"surface","textAfter":" of the deep.","branchMeaning":"Outer surface","branchNote":"Hebrew calls the upward-facing top of water or earth its pānîm—the 'face' turned toward the sky.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Genesis 1:2","centerpiece":{"imageUrl":"/data/daily-puzzles/assets/rb/p2_centerpiece.webp","width":640,"height":210,"box":{"x":0.4831,"y":0.3333,"w":0.1093,"h":0.3},"manuscript":"Leningrad Codex","date":"1008 CE","verseRef":"Genesis 1:2"},"proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p2_anchor_proof.webp","width":560,"height":190,"box":{"x":0.4388,"y":0.3214,"w":0.1212,"h":0.3214},"originalForm":"פְּנֵי","translit":"pənê"}},"choices":[{"id":"c1","ref":"Exodus 33:18","textBefore":"Moses said, 'Please show me your ","targetWord":"glory","textAfter":".'","isImpostor":true,"impostorWord":"כָּבוֹד","impostorTranslit":"kāḇōḏ (weight/glory)","impostorExplain":"Impostor spotted! Exodus 33:18 uses `כְּבֹדֶךָ` (from `כָּבוֹד`, *kāḇōḏ*, 'weight/glory') — a completely different noun from `פָּנִים`.","provenance":"Masoretic Text · Exodus 33:18"},{"id":"c2","ref":"Psalm 34:5","textBefore":"Those who look to him are radiant, and their ","targetWord":"faces","textAfter":" shall never be ashamed.","isImpostor":false,"branchMeaning":"Human faces","branchNote":"Always plural in form (pānîm), the word literally names the human face where joy, radiance, or shame shows.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Psalm 34:5","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p2_choice_c2_proof.webp","width":560,"height":190,"box":{"x":0.4158,"y":0.32,"w":0.1729,"h":0.3067},"originalForm":"וּפְנֵיהֶם","translit":"ûp̄ənêhem"}},{"id":"c3","ref":"Exodus 33:14","textBefore":"And he said, 'My ","targetWord":"presence","textAfter":" will go with you, and I will give you rest.'","isImpostor":false,"branchMeaning":"Personal presence","branchNote":"To have someone's 'face' turned toward you means having them personally present alongside you.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Exodus 33:14","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p2_choice_c3_proof.webp","width":560,"height":190,"box":{"x":0.4468,"y":0.3172,"w":0.0842,"h":0.2966},"originalForm":"פָּנַי","translit":"pānay"}}],"step2":{"prompt":"All 3 verses share this ancient word. Which physical image connects them?","options":[{"id":"a","label":"Folding linen inside a cedar chest","isCorrect":false},{"id":"b","label":"Sounding a silver trumpet at dawn","isCorrect":false},{"id":"c","label":"A face turned outward to meet you","isCorrect":true}]},"reveal":{"rootLabel":"Turned face / front","insight":"Always plural in grammar, pānîm begins with the human face and extends to whatever front or surface meets the eye—such as the top of ocean waters in Genesis 1:2 or God's personal presence in Exodus 33:14. Context keeps each sense distinct: Genesis refers strictly to the physical expanse of the deep, while Exodus uses 'my face' as an idiom for personal accompaniment."},"concordance":{"strongs":"H6440","testament":"OT","totalOccurrences":2126,"buckets":[{"id":"before","label":"before","count":1137},{"id":"face","label":"face / faces","count":390},{"id":"presence","label":"presence","count":76},{"id":"surface","label":"surface","count":42}],"entries":[{"ref":"Genesis 1:2","bucketId":"surface","textBefore":"Darkness was over the ","targetWord":"surface","textAfter":" of the deep.","manuscriptForm":"פְּנֵי","translit":"pənê","manuscriptTag":"Leningrad Codex · OT","senseTag":"outer surface"},{"ref":"Genesis 11:8","bucketId":"surface","textBefore":"So the LORD dispersed them from there over the ","targetWord":"face","textAfter":" of all the earth.","manuscriptForm":"פְּנֵי","translit":"pənê","manuscriptTag":"Leningrad Codex · OT","senseTag":"expanse / surface"},{"ref":"Psalm 34:5","bucketId":"face","textBefore":"Those who look to him are radiant, and their ","targetWord":"faces","textAfter":" shall never be ashamed.","manuscriptForm":"וּפְנֵיהֶם","translit":"ûp̄ənêhem","manuscriptTag":"Leningrad Codex · OT","senseTag":"human countenance"},{"ref":"Numbers 6:25","bucketId":"face","textBefore":"The LORD make his ","targetWord":"face","textAfter":" to shine upon you and be gracious to you.","manuscriptForm":"פָּנָיו","translit":"pānāw","manuscriptTag":"Leningrad Codex · OT","senseTag":"shining favor"},{"ref":"Exodus 33:14","bucketId":"presence","textBefore":"And he said, 'My ","targetWord":"presence","textAfter":" will go with you, and I will give you rest.'","manuscriptForm":"פָּנַי","translit":"pānay","manuscriptTag":"Leningrad Codex · OT","senseTag":"personal accompaniment"},{"ref":"Genesis 3:8","bucketId":"presence","textBefore":"And the man and his wife hid themselves from the ","targetWord":"presence","textAfter":" of the LORD God.","manuscriptForm":"מִפְּנֵי","translit":"mippənê","manuscriptTag":"Leningrad Codex · OT","senseTag":"away from the face of"},{"ref":"Genesis 23:12","bucketId":"before","textBefore":"Then Abraham bowed down ","targetWord":"before","textAfter":" the people of the land.","manuscriptForm":"לִפְנֵי","translit":"lip̄nê","manuscriptTag":"Leningrad Codex · OT","senseTag":"in front of"}]}},{"id":3,"dayLabel":"Day 3","language":"Ancient Hebrew","dir":"rtl","word":"שָׁלוֹם","phonetic":"sha-LŌM","speechText":"sha-lohm","strongs":"H7965","testament":"OT","totalOccurrences":237,"englishQuery":"peace","prompt":"2 of these verses secretly share this exact ancient word. Tap the 1 impostor.","hint":"One verse contrasts a soft, tender reply against a harsh word—check the adjective used in Proverbs 15:1.","anchor":{"id":"anchor","ref":"Psalm 34:14","textBefore":"Turn away from evil and do good; seek ","targetWord":"peace","textAfter":" and pursue it.","branchMeaning":"Social peace","branchNote":"In relationships and communities, šālôm describes unbroken harmony where nothing is fractured by hostility.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Psalm 34:14","centerpiece":{"imageUrl":"/data/daily-puzzles/assets/rb/p3_centerpiece.webp","width":560,"height":190,"box":{"x":0.3073,"y":0.3267,"w":0.1605,"h":0.3067},"manuscript":"Leningrad Codex","date":"1008 CE","verseRef":"Psalm 34:14"},"proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p3_anchor_proof.webp","width":560,"height":190,"box":{"x":0.3073,"y":0.3267,"w":0.1605,"h":0.3067},"originalForm":"שָׁלוֹם","translit":"šālôm"}},"choices":[{"id":"c1","ref":"Jeremiah 29:11","textBefore":"For I know the plans I have for you, declares the LORD, plans for ","targetWord":"welfare","textAfter":" and not for evil, to give you a future and a hope.","isImpostor":false,"branchMeaning":"Civic well-being","branchNote":"For exiles in Babylon, šālôm means thriving stability, safety, and flourishing life—not merely the absence of war.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Jeremiah 29:11","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p3_choice_c1_proof.webp","width":560,"height":190,"box":{"x":0.7209,"y":0.34,"w":0.1763,"h":0.32},"originalForm":"שָׁלוֹם","translit":"šālôm"}},{"id":"c2","ref":"Psalm 38:3","textBefore":"There is no soundness in my flesh because of your indignation; there is no ","targetWord":"health","textAfter":" in my bones because of my sin.","isImpostor":false,"branchMeaning":"Bodily soundness","branchNote":"Applied to the human body, šālôm means intact physical health—bones that are whole and uninjured.","manuscript":"Leningrad Codex","manuscriptDate":"1008 CE","provenance":"Leningrad Codex · Psalm 38:3","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p3_choice_c2_proof.webp","width":560,"height":190,"box":{"x":0.1778,"y":0.3345,"w":0.1942,"h":0.3241},"originalForm":"שָׁלוֹם","translit":"šālôm"}},{"id":"c3","ref":"Proverbs 15:1","textBefore":"A ","targetWord":"gentle","textAfter":" answer turns away wrath, but a harsh word stirs up anger.","isImpostor":true,"impostorWord":"רַךְ","impostorTranslit":"raḵ (tender/soft)","impostorExplain":"Impostor spotted! Proverbs 15:1 uses `רַךְ` (*raḵ*, 'tender/soft/gentle') — a completely different adjective from `שָׁלוֹם`.","provenance":"Masoretic Text · Proverbs 15:1"}],"step2":{"prompt":"All 3 verses share this ancient word. Which physical image connects them?","options":[{"id":"a","label":"Making whole, intact, and unbroken","isCorrect":true},{"id":"b","label":"Dividing grain loaves at a city gate","isCorrect":false},{"id":"c","label":"Sharpening an iron plow on stone","isCorrect":false}]},"reveal":{"rootLabel":"Wholeness / intactness","insight":"Biblical šālôm centers on the state of being intact and unfractured—spanning peaceful relations in Psalm 34:14, civic well-being in Jeremiah 29:11, and healthy bones in Psalm 38:3. Translators rightly choose 'peace', 'welfare', or 'health' depending on the sentence rather than forcing every verse to carry all three ideas at once."},"concordance":{"strongs":"H7965","testament":"OT","totalOccurrences":237,"buckets":[{"id":"peace","label":"peace","count":170},{"id":"welfare","label":"well / welfare","count":33},{"id":"safe","label":"safe / prosperity","count":22},{"id":"health","label":"health","count":12}],"entries":[{"ref":"Psalm 34:14","bucketId":"peace","textBefore":"Turn away from evil and do good; seek ","targetWord":"peace","textAfter":" and pursue it.","manuscriptForm":"שָׁלוֹם","translit":"šālôm","manuscriptTag":"Leningrad Codex · OT","senseTag":"communal harmony"},{"ref":"Isaiah 9:6","bucketId":"peace","textBefore":"...Everlasting Father, Prince of ","targetWord":"Peace","textAfter":".","manuscriptForm":"שָׁלוֹם","translit":"šālôm","manuscriptTag":"1QIsaᵃ · Dead Sea Scrolls","senseTag":"royal order & peace"},{"ref":"Psalm 122:6","bucketId":"peace","textBefore":"Pray for the ","targetWord":"peace","textAfter":" of Jerusalem! 'May they be secure who love you!'","manuscriptForm":"שְׁלוֹם","translit":"šəlôm","manuscriptTag":"Leningrad Codex · OT","senseTag":"civic security"},{"ref":"Jeremiah 29:11","bucketId":"welfare","textBefore":"For I know the plans I have for you, declares the LORD, plans for ","targetWord":"welfare","textAfter":" and not for evil.","manuscriptForm":"שָׁלוֹם","translit":"šālôm","manuscriptTag":"Leningrad Codex · OT","senseTag":"flourishing well-being"},{"ref":"Genesis 43:27","bucketId":"welfare","textBefore":"And he inquired about their ","targetWord":"welfare","textAfter":" and said, 'Is your father well?'","manuscriptForm":"לְשָׁלוֹם","translit":"ləšālôm","manuscriptTag":"Leningrad Codex · OT","senseTag":"asking how someone fares"},{"ref":"Psalm 38:3","bucketId":"health","textBefore":"There is no soundness in my flesh... there is no ","targetWord":"health","textAfter":" in my bones because of my sin.","manuscriptForm":"שָׁלוֹם","translit":"šālôm","manuscriptTag":"Leningrad Codex · OT","senseTag":"bodily soundness"},{"ref":"Psalm 73:3","bucketId":"safe","textBefore":"For I was envious of the arrogant when I saw the ","targetWord":"prosperity","textAfter":" of the wicked.","manuscriptForm":"שְׁלוֹם","translit":"šəlôm","manuscriptTag":"Leningrad Codex · OT","senseTag":"ease & prosperity"}]}},{"id":4,"dayLabel":"Day 4","language":"Koine Greek","dir":"ltr","word":"ἀρχή","phonetic":"ar-KHĒ","speechText":"ar-kay","strongs":"G746","testament":"NT","totalOccurrences":55,"englishQuery":"beginning","prompt":"2 of these verses secretly share this exact ancient word. Tap the 1 impostor.","hint":"One verse speaks of God's saving strength or might (from the root of 'dynamite') rather than first place in time, civic rulers, or a domain.","anchor":{"id":"anchor","ref":"Philippians 4:15","textBefore":"And you Philippians yourselves know that in the ","targetWord":"beginning","textAfter":" of the gospel, when I left Macedonia, no church entered into partnership with me...","branchMeaning":"First moment","branchNote":"In time and narrative, archē marks the earliest opening moment when something gets underway.","manuscript":"Papyrus 46","manuscriptDate":"c. 200 CE","provenance":"Papyrus 46 · Philippians 4:15","centerpiece":{"imageUrl":"/data/daily-puzzles/assets/rb/p4_centerpiece.webp","width":560,"height":190,"box":{"x":0.3661,"y":0.2632,"w":0.1473,"h":0.1579},"manuscript":"Papyrus 46","date":"c. 200 CE","verseRef":"Philippians 4:15"},"proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p4_anchor_proof.webp","width":560,"height":190,"box":{"x":0.3661,"y":0.2632,"w":0.1473,"h":0.1579},"originalForm":"ΑΡΧΗ","translit":"archē"}},"choices":[{"id":"c1","ref":"Luke 12:11","textBefore":"And when they bring you before the synagogues and the ","targetWord":"rulers","textAfter":" and the authorities, do not be anxious about how you should defend yourself...","isImpostor":false,"branchMeaning":"Civic rulers","branchNote":"In the plural, archai refers to magistrates and officials who stand at the head of civic government.","manuscript":"Papyrus 45","manuscriptDate":"c. 225 CE","provenance":"Papyrus 45 · Luke 12:11","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p4_choice_c1_proof.webp","width":560,"height":190,"box":{"x":0.4532,"y":0.4552,"w":0.2025,"h":0.2463},"originalForm":"ΑΡΧΑΣ","translit":"archas"}},{"id":"c2","ref":"Romans 1:16","textBefore":"For I am not ashamed of the gospel, for it is the ","targetWord":"power","textAfter":" of God for salvation.","isImpostor":true,"impostorWord":"δύναμις","impostorTranslit":"dynamis (strength/might)","impostorExplain":"Impostor spotted! Romans 1:16 uses `δύναμις` (*dynamis*, 'strength/might/power') — a completely different Greek noun from `ἀρχή`.","provenance":"Koine Greek NT · Romans 1:16"},{"id":"c3","ref":"Jude 1:6","textBefore":"And the angels who did not stay within their own ","targetWord":"domain","textAfter":", but left their proper dwelling...","isImpostor":false,"branchMeaning":"Assigned domain","branchNote":"Here archē names an official sphere of rule or appointed post—the realm assigned to a governing rank.","manuscript":"Codex Sinaiticus","manuscriptDate":"4th century CE","provenance":"Codex Sinaiticus · Jude 1:6","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p4_choice_c3_proof.webp","width":560,"height":190,"box":{"x":0.7312,"y":0.3981,"w":0.1875,"h":0.25},"originalForm":"ΑΡΧΗΝ","translit":"archēn"}}],"step2":{"prompt":"All 3 verses share this ancient word. Which physical image connects them?","options":[{"id":"a","label":"Anchoring a wooden ship in a harbor","isCorrect":false},{"id":"b","label":"Weaving linen threads on a loom","isCorrect":false},{"id":"c","label":"Standing first at the head of a line","isCorrect":true}]},"reveal":{"rootLabel":"First place / head","insight":"Greek archē denotes what stands first—either first in time (a 'beginning' in Philippians 4:15) or first in rank (human 'rulers' in Luke 12:11 and an angelic 'domain' in Jude 1:6). Lexicons keep these chronological and political senses distinct so readers do not confuse 'a temporal start' with 'a magistrate' in the same sentence."},"concordance":{"strongs":"G746","testament":"NT","totalOccurrences":55,"buckets":[{"id":"beginning","label":"beginning","count":40},{"id":"rulers","label":"rulers / powers","count":11},{"id":"domain","label":"domain / estate","count":2},{"id":"corners","label":"corners","count":2}],"entries":[{"ref":"John 1:1","bucketId":"beginning","textBefore":"In the ","targetWord":"beginning","textAfter":" was the Word, and the Word was with God, and the Word was God.","manuscriptForm":"ἀρχῇ","translit":"archē","manuscriptTag":"Codex Sinaiticus · NT","senseTag":"first moment / origin"},{"ref":"Philippians 4:15","bucketId":"beginning","textBefore":"And you Philippians yourselves know that in the ","targetWord":"beginning","textAfter":" of the gospel, when I left Macedonia...","manuscriptForm":"ἀρχῇ","translit":"archē","manuscriptTag":"Papyrus 46 · c. 200 CE","senseTag":"earliest phase"},{"ref":"Colossians 1:18","bucketId":"beginning","textBefore":"He is the ","targetWord":"beginning","textAfter":", the firstborn from the dead, that in everything he might be preeminent.","manuscriptForm":"ἀρχή","translit":"archē","manuscriptTag":"Papyrus 46 · c. 200 CE","senseTag":"first in rank & origin"},{"ref":"Luke 12:11","bucketId":"rulers","textBefore":"And when they bring you before the synagogues and the ","targetWord":"rulers","textAfter":" and the authorities...","manuscriptForm":"ἀρχὰς","translit":"archas","manuscriptTag":"Papyrus 45 · c. 225 CE","senseTag":"civic magistrates"},{"ref":"Romans 8:38","bucketId":"rulers","textBefore":"For I am sure that neither death nor life, nor angels nor ","targetWord":"rulers","textAfter":", nor things present nor things to come...","manuscriptForm":"ἀρχαὶ","translit":"archai","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"governing powers"},{"ref":"Jude 1:6","bucketId":"domain","textBefore":"And the angels who did not stay within their own ","targetWord":"domain","textAfter":", but left their proper dwelling...","manuscriptForm":"ἀρχὴν","translit":"archēn","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"appointed sphere of rule"},{"ref":"Acts 10:11","bucketId":"corners","textBefore":"...something like a great sheet descending, being let down by its four ","targetWord":"corners","textAfter":" upon the earth.","manuscriptForm":"ἀρχαῖς","translit":"archais","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"outermost ends / tips"}]}},{"id":5,"dayLabel":"Day 5","language":"Koine Greek","dir":"ltr","word":"λόγος","phonetic":"LO-gos","speechText":"lo-gos","strongs":"G3056","testament":"NT","totalOccurrences":330,"englishQuery":"word","prompt":"2 of these verses secretly share this exact ancient word. Tap the 1 impostor.","hint":"One verse pairs 'the way' and 'the life' with reality or truthfulness rather than a spoken saying, message, or ledger account.","anchor":{"id":"anchor","ref":"John 1:1","textBefore":"In the beginning was the ","targetWord":"Word","textAfter":", and the Word was with God, and the Word was God.","branchMeaning":"Divine Word","branchNote":"In John's prologue, logos titles the eternal self-expression and creative wisdom of God.","manuscript":"Codex Bezae","manuscriptDate":"5th century CE","provenance":"Codex Bezae · John 1:1","centerpiece":{"imageUrl":"/data/daily-puzzles/assets/rb/p5_centerpiece.webp","width":560,"height":190,"box":{"x":0.3571,"y":0.3579,"w":0.1589,"h":0.1526},"manuscript":"Codex Bezae","date":"5th century CE","verseRef":"John 1:1"},"proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p5_anchor_proof.webp","width":560,"height":190,"box":{"x":0.3571,"y":0.3579,"w":0.1589,"h":0.1526},"originalForm":"ΛΟΓΟΣ","translit":"logos"}},"choices":[{"id":"c1","ref":"John 14:6","textBefore":"Jesus said to him, 'I am the way, and the ","targetWord":"truth","textAfter":", and the life.'","isImpostor":true,"impostorWord":"ἀλήθεια","impostorTranslit":"alētheia (truth)","impostorExplain":"Impostor spotted! John 14:6 uses `ἀλήθεια` (*alētheia*, 'truth') — a completely different Greek noun from `λόγος`.","provenance":"Koine Greek NT · John 14:6"},{"id":"c2","ref":"Philippians 4:15","textBefore":"...no church shared with me in the ","targetWord":"matter","textAfter":" of giving and receiving, except you alone.","isImpostor":false,"branchMeaning":"Financial account","branchNote":"Borrowed from ancient bookkeeping, eis logon literally means 'in the ledger account' of financial giving and receiving.","manuscript":"Papyrus 46","manuscriptDate":"c. 200 CE","provenance":"Papyrus 46 · Philippians 4:15","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p5_choice_c2_proof.webp","width":560,"height":190,"box":{"x":0.3542,"y":0.28,"w":0.1627,"h":0.165},"originalForm":"ΛΟΓΟΝ","translit":"logon"}},{"id":"c3","ref":"1 Timothy 1:15","textBefore":"The ","targetWord":"saying","textAfter":" is trustworthy and deserving of full acceptance, that Christ Jesus came into the world to save sinners.","isImpostor":false,"branchMeaning":"Trusted maxim","branchNote":"In Paul's pastoral letters, pistos ho logos introduces a compact, memorable statement shared across early churches.","manuscript":"Codex Sinaiticus","manuscriptDate":"4th century CE","provenance":"Codex Sinaiticus · 1 Timothy 1:15","proofCrop":{"imageUrl":"/data/daily-puzzles/assets/rb/p5_choice_c3_proof.webp","width":560,"height":190,"box":{"x":0.5317,"y":0.4824,"w":0.3333,"h":0.2},"originalForm":"ΛΟΓΟΣ","translit":"logos"}}],"step2":{"prompt":"All 3 verses share this ancient word. Which physical image connects them?","options":[{"id":"a","label":"Pouring wine into a clay jar","isCorrect":false},{"id":"b","label":"Gathering and counting items in order","isCorrect":true},{"id":"c","label":"Carving an altar out of limestone","isCorrect":false}]},"reveal":{"rootLabel":"Ordered gathering / reckoning","insight":"Related to the Greek verb legō ('to gather, pick out, or count'), logos spans an ordered financial account in Philippians 4:15, a concise church saying in 1 Timothy 1:15, and the cosmic divine Word in John 1:1. Yet Paul's bookkeeping idiom ('matter/account') and John's theological title carry distinct meanings shaped entirely by their own contexts."},"concordance":{"strongs":"G3056","testament":"NT","totalOccurrences":330,"buckets":[{"id":"word","label":"word / message","count":218},{"id":"saying","label":"saying / speech","count":50},{"id":"account","label":"account / matter","count":16},{"id":"reason","label":"reason / report","count":14}],"entries":[{"ref":"John 1:1","bucketId":"word","textBefore":"In the beginning was the ","targetWord":"Word","textAfter":", and the Word was with God, and the Word was God.","manuscriptForm":"λόγος","translit":"logos","manuscriptTag":"Codex Bezae · 5th c. CE","senseTag":"divine self-expression"},{"ref":"Hebrews 4:12","bucketId":"word","textBefore":"For the ","targetWord":"word","textAfter":" of God is living and active, sharper than any two-edged sword.","manuscriptForm":"λόγος","translit":"logos","manuscriptTag":"Papyrus 46 · c. 200 CE","senseTag":"living divine message"},{"ref":"1 Timothy 1:15","bucketId":"saying","textBefore":"The ","targetWord":"saying","textAfter":" is trustworthy and deserving of full acceptance...","manuscriptForm":"λόγος","translit":"logos","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"trusted church maxim"},{"ref":"Matthew 7:24","bucketId":"saying","textBefore":"Everyone then who hears these ","targetWord":"words","textAfter":" of mine and does them will be like a wise man.","manuscriptForm":"λόγους","translit":"logous","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"spoken teachings"},{"ref":"Philippians 4:15","bucketId":"account","textBefore":"...no church shared with me in the ","targetWord":"matter","textAfter":" of giving and receiving, except you alone.","manuscriptForm":"λόγον","translit":"logon","manuscriptTag":"Papyrus 46 · c. 200 CE","senseTag":"financial ledger / account"},{"ref":"Luke 16:2","bucketId":"account","textBefore":"Turn in the ","targetWord":"account","textAfter":" of your management, for you can no longer be manager.","manuscriptForm":"λόγον","translit":"logon","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"stewardship reckoning"},{"ref":"Acts 10:29","bucketId":"reason","textBefore":"May I ask for what ","targetWord":"reason","textAfter":" you sent for me?","manuscriptForm":"λόγῳ","translit":"logō","manuscriptTag":"Codex Sinaiticus · 4th c. CE","senseTag":"ordered rationale"}]}}]},unifiedRuns:FALLBACK_UNIFIED_RUNS} as DailyPuzzleBundle;

function isValidDateStr(value: string | null | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  return Number.isFinite(Date.parse(`${trimmed}T00:00:00Z`));
}

function dayNumberUTC(dateStr: string): number {
  return Math.floor(Date.parse(`${dateStr}T00:00:00Z`) / 86400000);
}

function normalizeBundle(bundle: DailyPuzzleBundle): DailyPuzzleBundle {
  if (Array.isArray(bundle.unifiedRuns) && bundle.unifiedRuns.length >= 3) {
    return bundle;
  }
  return {
    ...bundle,
    unifiedRuns: FALLBACK_UNIFIED_RUNS,
  };
}

function isValidBundle(data: unknown): data is DailyPuzzleBundle {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<DailyPuzzleBundle>;
  return Boolean(
    typeof candidate.date === 'string' &&
      candidate.scrollSeek &&
      Array.isArray(candidate.scrollSeek.items) &&
      candidate.scrollSeek.items.length === 6 &&
      candidate.rootAndBranch &&
      Array.isArray(candidate.rootAndBranch.puzzles) &&
      candidate.rootAndBranch.puzzles.length >= 1,
  );
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType && !contentType.includes('application/json') && !contentType.includes('text/json')) {
      // Static hosts can return text/html 404 fallback pages with 200 OK
      const text = await res.text();
      if (text.trim().startsWith('<')) return null;
      return JSON.parse(text) as T;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function apiUrl(path: string): string {
  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const clean = path.replace(/^\/+/, '');
  return `${normalizedBase}${clean}`;
}

/**
 * Returns today's UTC date (YYYY-MM-DD), honoring ?day=YYYY-MM-DD (or ?date=YYYY-MM-DD) override if present.
 */
export function getTodayDateStr(): string {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const override = params.get('day') || params.get('date');
      if (isValidDateStr(override)) {
        return override.trim();
      }
    } catch {
      // ignore URL parsing issues
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function canUseEdgeFunctions(): boolean {
  if (typeof window === 'undefined' || !window.location) return false;
  const { protocol, hostname, port } = window.location;
  if (protocol === 'file:' || protocol === 'capacitor:' || protocol === 'ionic:') {
    return false;
  }
  if (hostname.endsWith('.github.io')) {
    return false;
  }
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    // Allow local Wrangler Pages Dev (default port 8788), skip on Vite dev/preview static servers
    return port === '8788';
  }
  return true;
}

/**
 * Fetches the daily puzzle bundle using a resilient multi-tier fallback chain:
 * 1) /data/daily-puzzles/<date>.json (zero-404 static CDN / Pages / Capacitor path)
 * 2) /api/daily-puzzle?date=... (Cloudflare Pages Function for Day 8+ or dynamic overrides)
 * 3) /data/daily-puzzles/manifest.json deterministic modulo selection
 * 4) Hardcoded Day 1 emergency fallback
 */
export async function fetchDailyPuzzle(date?: string): Promise<DailyPuzzleBundle> {
  const targetDate = isValidDateStr(date) ? date.trim() : getTodayDateStr();
  const cached = bundleCache.get(targetDate);
  if (cached) return cached;

  // 1. Direct static JSON file for the requested date
  const directStatic = await fetchJsonWithTimeout<DailyPuzzleBundle>(
    assetUrl(`/data/daily-puzzles/${targetDate}.json`),
    4000,
  );
  if (isValidBundle(directStatic)) {
    const normalized = normalizeBundle(directStatic);
    bundleCache.set(targetDate, normalized);
    return normalized;
  }

  // 2. Cloudflare Pages Function endpoint (skipped on static-only hosts to avoid 404 console noise)
  if (canUseEdgeFunctions()) {
    const apiCandidates = [apiUrl(`api/daily-puzzle?date=${encodeURIComponent(targetDate)}`)];
    if (apiCandidates[0] !== `/api/daily-puzzle?date=${encodeURIComponent(targetDate)}`) {
      apiCandidates.push(`/api/daily-puzzle?date=${encodeURIComponent(targetDate)}`);
    }

    for (const endpoint of apiCandidates) {
      const fromApi = await fetchJsonWithTimeout<DailyPuzzleBundle>(endpoint, 4000);
      if (isValidBundle(fromApi)) {
        const normalized = normalizeBundle(fromApi);
        bundleCache.set(targetDate, normalized);
        return normalized;
      }
    }
  }

  // 3. Static manifest deterministic modulo fallback
  const manifest = await fetchJsonWithTimeout<DailyPuzzleManifest>(
    assetUrl('/data/daily-puzzles/manifest.json'),
    3500,
  );
  if (manifest && Array.isArray(manifest.dates) && manifest.dates.length > 0) {
    const dayNum = dayNumberUTC(targetDate);
    const idx = ((dayNum % manifest.dates.length) + manifest.dates.length) % manifest.dates.length;
    const fallbackDate = manifest.dates[idx];
    const fromManifest = await fetchJsonWithTimeout<DailyPuzzleBundle>(
      assetUrl(`/data/daily-puzzles/${fallbackDate}.json`),
      4000,
    );
    if (isValidBundle(fromManifest)) {
      const normalized = normalizeBundle({
        ...fromManifest,
        date: targetDate,
      });
      bundleCache.set(targetDate, normalized);
      return normalized;
    }
  }

  // 4. Hardcoded Day 1 emergency fallback
  const diff = dayNumberUTC(targetDate) - dayNumberUTC('2026-12-10');
  const emergency = normalizeBundle({
    ...EMERGENCY_DAY1_BUNDLE,
    date: targetDate,
    rootAndBranch: {
      ...EMERGENCY_DAY1_BUNDLE.rootAndBranch,
      featuredDayIndex: ((diff % 5) + 5) % 5,
    },
  });
  bundleCache.set(targetDate, emergency);
  return emergency;
}

function deterministicLocalBaseline(day: string, itemId: string): number {
  const key = `${day}:${itemId}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 14 + ((h >>> 0) % 34);
}

function readWitnessStore(): Record<string, StoredWitnessEntry> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(WITNESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeWitnessStore(store: Record<string, StoredWitnessEntry>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WITNESS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function getLocalWitnessState(day: string, itemId: string): StoredWitnessEntry | null {
  const store = readWitnessStore();
  return store[`${day}:${itemId}`] ?? null;
}

/**
 * Submits a "Two or Three Witnesses" anonymous box or flag to /api/witness
 * and merges with localStorage state so it works seamlessly online & offline.
 */
export async function submitWitnessBox(
  payload: WitnessSubmissionPayload,
): Promise<WitnessSubmissionResult> {
  const key = `${payload.day}:${payload.itemId}`;
  const store = readWitnessStore();
  const prev = store[key];
  const localBaseline = deterministicLocalBaseline(payload.day, payload.itemId);
  const localCount = prev ? Math.max(prev.consensusCount, localBaseline + 1) : localBaseline + 1;

  let serverResult: WitnessSubmissionResult | null = null;
  if (canUseEdgeFunctions()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(apiUrl('api/witness'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as Partial<WitnessSubmissionResult>;
        if (json && typeof json.consensusCount === 'number') {
          serverResult = {
            ok: Boolean(json.ok ?? true),
            consensusCount: Math.max(json.consensusCount, localCount),
            persisted: json.persisted || 'stateless',
            message:
              json.message ||
              `Witness ${payload.status} recorded (${Math.max(json.consensusCount, localCount)} witnesses).`,
          };
        }
      }
    } catch {
      serverResult = null;
    } finally {
      clearTimeout(timer);
    }
  }

  const finalResult: WitnessSubmissionResult = serverResult ?? {
    ok: true,
    consensusCount: localCount,
    persisted: 'local',
    message: `Witness ${payload.status} saved locally (${localCount} consensus witnesses).`,
  };

  store[key] = {
    status: payload.status,
    box: payload.box,
    accuracyPts: payload.accuracyPts,
    consensusCount: finalResult.consensusCount,
    persisted: finalResult.persisted,
    submittedAt: new Date().toISOString(),
  };
  writeWitnessStore(store);

  return finalResult;
}

/**
 * Parses ?game=campaign&campaign=<slug>, ?campaign=<slug>, ?game=expedition,
 * ?game=scroll-seek&day=YYYY-MM-DD&challengeScore=920, or
 * ?game=root-and-branch&day=YYYY-MM-DD&challengeStreak=4 from a URL search string.
 */
export function parseChallengeFromUrl(search?: string): ChallengeContext | null {
  const rawSearch =
    typeof search === 'string'
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!rawSearch) return null;

  try {
    const clean = rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch;
    const params = new URLSearchParams(clean);
    const bookParam = params.get('book')?.trim() || '';
    const verseParam = params.get('verse') || params.get('v') || '';
    if (bookParam && verseParam) {
      return null;
    }

    const gameParam = params.get('game')?.trim().toLowerCase() || '';
    const campaignParam = params.get('campaign')?.trim() || '';
    const expeditionFlag = params.get('expedition') === '1';

    let resolvedGame: DailyGameId | null = null;
    if (gameParam === 'campaign' || Boolean(campaignParam)) {
      resolvedGame = 'campaign';
    } else if (
      gameParam === 'expedition' ||
      gameParam === 'daily-run' ||
      gameParam === 'scroll-seek' ||
      gameParam === 'witness' ||
      gameParam === 'vote' ||
      gameParam === 'root-and-branch'
    ) {
      resolvedGame = gameParam;
    } else if (expeditionFlag) {
      resolvedGame = 'expedition';
    }

    if (!resolvedGame) {
      return null;
    }

    const game: DailyGameId = resolvedGame;
    const dayParam = params.get('day') || params.get('date');
    const day = isValidDateStr(dayParam) ? dayParam.trim() : getTodayDateStr();

    const ctx: ChallengeContext = { game, day };

    if (game === 'campaign') {
      const normalizedCampaign =
        campaignParam &&
        campaignParam !== '1' &&
        campaignParam !== 'true' &&
        campaignParam !== 'advent-nativity'
          ? campaignParam
          : 'community-second-witness';
      ctx.campaignSlug = normalizedCampaign;
    }

    const runRaw = params.get('run');
    if (runRaw !== null && runRaw.trim() !== '') {
      const parsed = Number.parseInt(runRaw, 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 3) {
        ctx.runNumber = parsed;
      }
    }

    const scoreRaw = params.get('challengeScore');
    if (scoreRaw !== null && scoreRaw.trim() !== '') {
      const parsed = Number.parseInt(scoreRaw, 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        ctx.challengeScore = parsed;
      }
    }

    const streakRaw = params.get('challengeStreak');
    if (streakRaw !== null && streakRaw.trim() !== '') {
      const parsed = Number.parseInt(streakRaw, 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        ctx.challengeStreak = parsed;
      }
    }

    return ctx;
  } catch {
    return null;
  }
}

/**
 * Builds a clean shareable challenge URL preserving current origin and Vite BASE_URL subpath.
 */
export function buildChallengeShareUrl(params: ChallengeContext): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://sources-bible-mobile.pages.dev';

  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
  const baseWithSlash = normalizedBase.endsWith('/') ? normalizedBase : `${normalizedBase}/`;

  const search = new URLSearchParams();
  search.set('game', params.game);
  if (params.campaignSlug) {
    search.set('campaign', params.campaignSlug);
  }
  search.set('day', isValidDateStr(params.day) ? params.day : getTodayDateStr());

  if (typeof params.runNumber === 'number' && Number.isFinite(params.runNumber)) {
    search.set('run', String(Math.round(params.runNumber)));
  }
  if (typeof params.challengeScore === 'number' && Number.isFinite(params.challengeScore)) {
    search.set('challengeScore', String(Math.round(params.challengeScore)));
  }
  if (typeof params.challengeStreak === 'number' && Number.isFinite(params.challengeStreak)) {
    search.set('challengeStreak', String(Math.round(params.challengeStreak)));
  }

  return `${origin}${baseWithSlash}?${search.toString()}`;
}

function readDailyState(): StoredDailyState {
  const empty: StoredDailyState = {
    scrollSeekByDay: {},
    rootBranchByDay: {},
    unifiedRunByDay: {},
    unifiedRunStreak: 0,
    rootBranchStreak: 0,
    rootBranchCompletedDays: 0,
    rootBranchAccurateCount: 0,
  };
  if (typeof window === 'undefined' || !window.localStorage) return empty;
  try {
    const raw = window.localStorage.getItem(DAILY_GAMES_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StoredDailyState>;
    return {
      scrollSeekByDay: parsed.scrollSeekByDay ?? {},
      rootBranchByDay: parsed.rootBranchByDay ?? {},
      unifiedRunByDay: parsed.unifiedRunByDay ?? {},
      expedition: parsed.expedition,
      unifiedRunStreak: typeof parsed.unifiedRunStreak === 'number' ? parsed.unifiedRunStreak : 0,
      rootBranchStreak: typeof parsed.rootBranchStreak === 'number' ? parsed.rootBranchStreak : 0,
      rootBranchCompletedDays:
        typeof parsed.rootBranchCompletedDays === 'number' ? parsed.rootBranchCompletedDays : 0,
      rootBranchAccurateCount:
        typeof parsed.rootBranchAccurateCount === 'number' ? parsed.rootBranchAccurateCount : 0,
    };
  } catch {
    return empty;
  }
}

function writeDailyState(state: StoredDailyState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(DAILY_GAMES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Returns daily completion & streak summary for Home Screen cards and progress badges.
 */
export function getDailyGamesSummary(day?: string): DailyGamesSummary {
  const targetDay = isValidDateStr(day) ? day.trim() : getTodayDateStr();
  const state = readDailyState();
  const ss = state.scrollSeekByDay[targetDay];
  const rb = state.rootBranchByDay[targetDay];
  const ur = state.unifiedRunByDay?.[targetDay];
  const exp = state.expedition;
  const firstRun = FALLBACK_UNIFIED_RUNS[0];

  const completedDaysCount = Math.max(
    state.rootBranchCompletedDays,
    Object.values(state.rootBranchByDay).filter((entry) => entry.completed).length,
  );
  const accurateCount = Math.max(
    state.rootBranchAccurateCount,
    Object.values(state.rootBranchByDay).filter((entry) => entry.accurate).length,
  );

  const playtest = getPlaytestProgress();

  return {
    day: targetDay,
    scrollSeek: {
      completed: Boolean(ss?.completed),
      score: typeof ss?.score === 'number' ? ss.score : null,
      maxScore: 1000,
      accuracyPts: typeof ss?.accuracyPts === 'number' ? ss.accuracyPts : null,
      speedPts: typeof ss?.speedPts === 'number' ? ss.speedPts : null,
      bonusStatus: ss?.bonusStatus ?? 'unplayed',
    },
    rootAndBranch: {
      completedToday: Boolean(rb?.completed),
      completedDaysCount,
      totalDays: 5,
      streak: state.rootBranchStreak,
      accurateCount,
    },
    dailyRun: {
      completedCount: ur?.completedRunIds?.length ?? 0,
      totalRuns: FALLBACK_UNIFIED_RUNS.length || 3,
      bestScore: typeof ur?.bestScore === 'number' ? ur.bestScore : null,
      latestScore: typeof ur?.latestScore === 'number' ? ur.latestScore : null,
      streak: state.unifiedRunStreak ?? 0,
      todayWord: firstRun?.word ?? 'נָשָׂא',
      todayPhonetic: firstRun?.phonetic ?? 'na-SĀ',
      todayTitle: firstRun?.title ?? 'The Weight Lifter',
    },
    expedition: {
      completed: Boolean(exp?.completed),
      score: typeof exp?.latestScore === 'number' ? exp.latestScore : null,
      bestScore: typeof exp?.bestScore === 'number' ? exp.bestScore : null,
      rank: typeof exp?.rank === 'string' ? exp.rank : null,
      pioneerXp: typeof exp?.pioneerXp === 'number' ? exp.pioneerXp : null,
    },
    playtestCompletedCount: playtest.completedCount,
    playtestModes: playtest.modes,
    votedChoice: playtest.votedChoice,
  };
}

export function saveExpeditionResult(
  score: number,
  rank: string,
  pioneerXp: number,
): DailyGamesSummary {
  const state = readDailyState();
  const prevBest = state.expedition?.bestScore ?? 0;
  const cleanScore = Math.max(0, Math.round(score));
  state.expedition = {
    completed: true,
    latestScore: cleanScore,
    bestScore: Math.max(prevBest, cleanScore),
    rank: rank || 'Apprentice Scribe',
    pioneerXp: Math.max(0, Math.round(pioneerXp)),
    updatedAt: new Date().toISOString(),
  };
  writeDailyState(state);
  return getDailyGamesSummary();
}

export function saveUnifiedDailyRunResult(
  day: string,
  result: {
    runId: string;
    score: number;
    streak: number;
    completedRunIds: string[];
  },
): DailyGamesSummary {
  const targetDay = isValidDateStr(day) ? day.trim() : getTodayDateStr();
  const state = readDailyState();
  const prevMap = state.unifiedRunByDay ?? {};
  const prev = prevMap[targetDay];
  const scoresByRunId = {
    ...(prev?.scoresByRunId ?? {}),
    [result.runId]: result.score,
  };
  const allScores = Object.values(scoresByRunId).filter((s) => typeof s === 'number');
  const bestScore = allScores.length > 0 ? Math.max(...allScores) : result.score;

  state.unifiedRunByDay = {
    ...prevMap,
    [targetDay]: {
      completedRunIds: result.completedRunIds,
      scoresByRunId,
      latestScore: result.score,
      bestScore,
      updatedAt: new Date().toISOString(),
    },
  };
  state.unifiedRunStreak = result.streak;
  writeDailyState(state);
  return getDailyGamesSummary(targetDay);
}

export function saveScrollSeekDailyResult(
  day: string,
  result: {
    score: number;
    accuracyPts?: number;
    speedPts?: number;
    bonusStatus?: 'unplayed' | 'verified' | 'flagged';
    completed?: boolean;
  },
): DailyGamesSummary {
  const targetDay = isValidDateStr(day) ? day.trim() : getTodayDateStr();
  const state = readDailyState();
  const prev = state.scrollSeekByDay[targetDay];
  state.scrollSeekByDay[targetDay] = {
    completed: result.completed ?? true,
    score: result.score,
    accuracyPts: result.accuracyPts ?? prev?.accuracyPts ?? result.score,
    speedPts: result.speedPts ?? prev?.speedPts ?? 0,
    bonusStatus: result.bonusStatus ?? prev?.bonusStatus ?? 'unplayed',
    updatedAt: new Date().toISOString(),
  };
  writeDailyState(state);
  return getDailyGamesSummary(targetDay);
}

export function saveRootBranchDailyResult(
  day: string,
  result: {
    puzzleId: number;
    completed?: boolean;
    accurate?: boolean;
    streak?: number;
    completedDaysCount?: number;
    accurateCount?: number;
  },
): DailyGamesSummary {
  const targetDay = isValidDateStr(day) ? day.trim() : getTodayDateStr();
  const state = readDailyState();
  const wasCompleted = Boolean(state.rootBranchByDay[targetDay]?.completed);
  const completed = result.completed ?? true;
  const accurate = result.accurate ?? false;

  state.rootBranchByDay[targetDay] = {
    completed,
    accurate,
    puzzleId: result.puzzleId,
    updatedAt: new Date().toISOString(),
  };

  if (typeof result.streak === 'number') {
    state.rootBranchStreak = result.streak;
  } else if (completed && !wasCompleted) {
    state.rootBranchStreak = Math.max(1, state.rootBranchStreak + 1);
  }

  if (typeof result.completedDaysCount === 'number') {
    state.rootBranchCompletedDays = result.completedDaysCount;
  } else {
    state.rootBranchCompletedDays = Object.values(state.rootBranchByDay).filter((e) => e.completed).length;
  }

  if (typeof result.accurateCount === 'number') {
    state.rootBranchAccurateCount = result.accurateCount;
  } else {
    state.rootBranchAccurateCount = Object.values(state.rootBranchByDay).filter((e) => e.accurate).length;
  }

  writeDailyState(state);
  return getDailyGamesSummary(targetDay);
}

// ============================================================================
// Playtest 3-Variation Progress, Game Voting & Community Witness Consensus
// ============================================================================

function getEmptyPlaytestProgress(): PlaytestProgress {
  return {
    modes: {
      'scroll-seek': { completed: false },
      'daily-run': { completed: false },
      witness: { completed: false },
    },
    completedCount: 0,
    votedChoice: null,
  };
}

export function getPlaytestVoterUid(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'voter_anon_ssr';
  }
  try {
    const existing = window.localStorage.getItem(PLAYTEST_VOTER_UID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `voter_${crypto.randomUUID()}`
        : `voter_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(PLAYTEST_VOTER_UID_KEY, generated);
    return generated;
  } catch {
    return `voter_${Date.now().toString(36)}`;
  }
}

export function getPlaytestProgress(): PlaytestProgress {
  const empty = getEmptyPlaytestProgress();
  if (typeof window === 'undefined' || !window.localStorage) return empty;
  try {
    const raw = window.localStorage.getItem(PLAYTEST_MODES_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<PlaytestProgress>;
    const modes: PlaytestProgress['modes'] = {
      'scroll-seek': {
        completed: Boolean(parsed.modes?.['scroll-seek']?.completed),
        score: parsed.modes?.['scroll-seek']?.score,
        elapsedSec: parsed.modes?.['scroll-seek']?.elapsedSec,
        completedAt: parsed.modes?.['scroll-seek']?.completedAt,
      },
      'daily-run': {
        completed: Boolean(parsed.modes?.['daily-run']?.completed),
        score: parsed.modes?.['daily-run']?.score,
        elapsedSec: parsed.modes?.['daily-run']?.elapsedSec,
        completedAt: parsed.modes?.['daily-run']?.completedAt,
      },
      witness: {
        completed: Boolean(parsed.modes?.witness?.completed),
        consensusPoints: parsed.modes?.witness?.consensusPoints,
        wordsMapped: parsed.modes?.witness?.wordsMapped,
        completedAt: parsed.modes?.witness?.completedAt,
      },
    };
    const completedCount = (['scroll-seek', 'daily-run', 'witness'] as PlaytestModeId[]).filter(
      (m) => modes[m].completed,
    ).length;
    const votedChoice =
      parsed.votedChoice === 'scroll-seek' ||
      parsed.votedChoice === 'hybrid-journey' ||
      parsed.votedChoice === 'community-witness'
        ? parsed.votedChoice
        : null;
    return { modes, completedCount, votedChoice };
  } catch {
    return empty;
  }
}

function writePlaytestProgress(progress: PlaytestProgress): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PLAYTEST_MODES_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function markPlaytestModeDone(
  mode: PlaytestModeId,
  meta?: Partial<PlaytestModeMeta>,
): PlaytestProgress {
  const prev = getPlaytestProgress();
  const prevMode = prev.modes[mode] ?? { completed: false };
  const nextModes: PlaytestProgress['modes'] = {
    ...prev.modes,
    [mode]: {
      ...prevMode,
      ...meta,
      completed: meta?.completed ?? true,
      completedAt: meta?.completedAt ?? new Date().toISOString(),
    },
  };
  const completedCount = (['scroll-seek', 'daily-run', 'witness'] as PlaytestModeId[]).filter(
    (m) => nextModes[m].completed,
  ).length;
  const next: PlaytestProgress = {
    modes: nextModes,
    completedCount,
    votedChoice: prev.votedChoice,
  };
  writePlaytestProgress(next);
  return next;
}

function saveVotedChoiceLocal(choice: GameVoteChoice): void {
  const prev = getPlaytestProgress();
  writePlaytestProgress({ ...prev, votedChoice: choice });
}

function readLocalVoteTallies(): GameVoteTallies {
  const fallback: GameVoteTallies = {
    ok: true,
    total: 0,
    counts: {
      'scroll-seek': 0,
      'hybrid-journey': 0,
      'community-witness': 0,
    },
    persisted: 'local',
  };
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(PLAYTEST_LOCAL_VOTES_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GameVoteTallies>;
    const counts = {
      'scroll-seek': Number(parsed.counts?.['scroll-seek'] ?? 0) || 0,
      'hybrid-journey': Number(parsed.counts?.['hybrid-journey'] ?? 0) || 0,
      'community-witness': Number(parsed.counts?.['community-witness'] ?? 0) || 0,
    };
    return {
      ok: true,
      total: counts['scroll-seek'] + counts['hybrid-journey'] + counts['community-witness'],
      counts,
      persisted: 'local',
    };
  } catch {
    return fallback;
  }
}

function writeLocalVoteTallies(tallies: GameVoteTallies): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PLAYTEST_LOCAL_VOTES_KEY, JSON.stringify(tallies));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchGameVoteTallies(): Promise<GameVoteTallies> {
  const cacheKey = `${OPS_CACHE_PREFIXES.GAME_VOTES}${OPS_WORKER_URL}`;
  try {
    return await getOrFetchCached<GameVoteTallies>(
      cacheKey,
      async () => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? globalThis.setTimeout(() => controller.abort(), 5000) : null;
        try {
          const res = await fetch(`${OPS_WORKER_URL}/api/game-votes`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller?.signal,
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const json = (await res.json()) as Partial<GameVoteTallies>;
          if (!json || !json.counts) {
            throw new Error('Unexpected response from game-votes server');
          }
          const tallies: GameVoteTallies = {
            ok: true,
            total: Number(json.total ?? 0),
            counts: {
              'scroll-seek': Number(json.counts['scroll-seek'] ?? 0),
              'hybrid-journey': Number(json.counts['hybrid-journey'] ?? 0),
              'community-witness': Number(json.counts['community-witness'] ?? 0),
            },
            recent: Array.isArray(json.recent) ? json.recent : undefined,
            persisted: 'd1',
          };
          writeLocalVoteTallies(tallies);
          return tallies;
        } finally {
          if (timer !== null) {
            globalThis.clearTimeout(timer);
          }
        }
      },
      { ttlMs: DEFAULT_OPS_CACHE_TTL_MS, persistSession: true },
    );
  } catch {
    // Fall back to cached local tallies without poisoning opsCache
    return readLocalVoteTallies();
  }
}

export async function submitGameVote(payload: GameVotePayload): Promise<GameVoteTallies> {
  const voterUid = payload.voterUid || getPlaytestVoterUid();
  const progress = getPlaytestProgress();
  const body: GameVotePayload = {
    ...payload,
    voterUid,
    modesCompleted: payload.modesCompleted ?? {
      'scroll-seek': progress.modes['scroll-seek'].completed,
      'daily-run': progress.modes['daily-run'].completed,
      witness: progress.modes.witness.completed,
    },
    metrics: payload.metrics ?? {
      scrollSeekScore: progress.modes['scroll-seek'].score ?? null,
      hybridJourneyScore: progress.modes['daily-run'].score ?? null,
      witnessConsensusPoints: progress.modes.witness.consensusPoints ?? null,
      witnessWordsMapped: progress.modes.witness.wordsMapped ?? null,
    },
    pageUrl:
      payload.pageUrl ?? (typeof window !== 'undefined' ? window.location.href : undefined),
  };

  if (!payload.dryRun) {
    saveVotedChoiceLocal(payload.choice);
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? globalThis.setTimeout(() => controller.abort(), 7000) : null;
  try {
    const res = await fetch(`${OPS_WORKER_URL}/api/game-votes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    if (res.ok) {
      invalidateOpsCache(OPS_CACHE_PREFIXES.GAME_VOTES);
      const json = (await res.json()) as Partial<GameVoteTallies>;
      if (json && json.counts) {
        const tallies: GameVoteTallies = {
          ok: Boolean(json.ok ?? true),
          total: Number(json.total ?? 0),
          counts: {
            'scroll-seek': Number(json.counts['scroll-seek'] ?? 0),
            'hybrid-journey': Number(json.counts['hybrid-journey'] ?? 0),
            'community-witness': Number(json.counts['community-witness'] ?? 0),
          },
          voteId: json.voteId,
          choice: json.choice ?? payload.choice,
          updated: json.updated,
          emailSent: json.emailSent,
          persisted: 'd1',
        };
        writeLocalVoteTallies(tallies);
        return tallies;
      }
    }
  } catch {
    // Fall back gracefully offline
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }

  const localPrev = readLocalVoteTallies();
  const nextCounts = { ...localPrev.counts };
  const prevVoted = progress.votedChoice;
  if (!payload.dryRun) {
    if (!prevVoted || localPrev.total === 0) {
      nextCounts[payload.choice] = (nextCounts[payload.choice] || 0) + 1;
    } else if (prevVoted !== payload.choice) {
      nextCounts[prevVoted] = Math.max(0, (nextCounts[prevVoted] || 0) - 1);
      nextCounts[payload.choice] = (nextCounts[payload.choice] || 0) + 1;
    }
  }
  const fallbackResult: GameVoteTallies = {
    ok: true,
    total:
      nextCounts['scroll-seek'] + nextCounts['hybrid-journey'] + nextCounts['community-witness'],
    counts: nextCounts,
    choice: payload.choice,
    emailSent: false,
    persisted: 'local',
  };
  writeLocalVoteTallies(fallbackResult);
  return fallbackResult;
}

const SEEDED_WITNESS_CLUSTERS: Record<string, NormalizedBox[]> = {
  'witness-4q7-raqia': [
    { x: 0.278, y: 0.546, w: 0.224, h: 0.144 },
    { x: 0.287, y: 0.554, w: 0.216, h: 0.138 },
  ],
  'witness-1qisa-niggas': [
    { x: 0.178, y: 0.662, w: 0.166, h: 0.116 },
    { x: 0.186, y: 0.67, w: 0.158, h: 0.11 },
  ],
  'witness-p46-logon': [
    { x: 0.517, y: 0.399, w: 0.168, h: 0.082 },
    { x: 0.525, y: 0.406, w: 0.161, h: 0.078 },
  ],
};

function toPercentBox(b: NormalizedBox): NormalizedBox {
  const scale = b.x <= 1 && b.y <= 1 && b.w <= 1 && b.h <= 1 ? 100 : 1;
  return {
    x: Number((b.x * scale).toFixed(2)),
    y: Number((b.y * scale).toFixed(2)),
    w: Number((b.w * scale).toFixed(2)),
    h: Number((b.h * scale).toFixed(2)),
  };
}

function boxIoU(a: NormalizedBox, b: NormalizedBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function normalizeServerBox(raw: unknown): NormalizedBox | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const inner =
    obj.box && typeof obj.box === 'object' ? (obj.box as Record<string, unknown>) : obj;
  const x = Number(inner.x);
  const y = Number(inner.y);
  const w = Number(inner.w);
  const h = Number(inner.h);
  if (![x, y, w, h].every((v) => Number.isFinite(v)) || w <= 0 || h <= 0) return null;
  const scale = x > 1 || y > 1 || w > 1 || h > 1 ? 100 : 1;
  return {
    x: x / scale,
    y: y / scale,
    w: w / scale,
    h: h / scale,
  };
}

export async function submitWitnessConsensus(
  payload: WitnessConsensusPayload,
): Promise<WitnessConsensusResponse> {
  const voterUid = payload.voterUid || getPlaytestVoterUid();
  const defaultSeeds =
    SEEDED_WITNESS_CLUSTERS[payload.itemId] ??
    (payload.truthBox
      ? [
          payload.truthBox,
          {
            x: Math.max(0, payload.truthBox.x + 0.006),
            y: Math.max(0, payload.truthBox.y + 0.005),
            w: payload.truthBox.w,
            h: payload.truthBox.h,
          },
        ]
      : []);

  let serverPriorBoxes: NormalizedBox[] | null = null;
  let serverTotalWitnesses: number | null = null;
  let persisted: 'd1' | 'local' = 'local';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${OPS_WORKER_URL}/api/witness-consensus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        itemId: payload.itemId,
        voterUid,
        status: payload.status,
        box: payload.status === 'placed' && payload.box ? toPercentBox(payload.box) : null,
        seedBoxes: defaultSeeds.map((b) => ({ status: 'placed', box: toPercentBox(b) })),
      }),
      signal: controller.signal,
    });
    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean;
        priorBoxes?: unknown[];
        totalWitnesses?: number;
      };
      if (json?.ok && Array.isArray(json.priorBoxes)) {
        const parsed = json.priorBoxes
          .map((entry) => normalizeServerBox(entry))
          .filter((b): b is NormalizedBox => Boolean(b));
        serverPriorBoxes = parsed.length > 0 ? parsed : defaultSeeds;
        serverTotalWitnesses =
          typeof json.totalWitnesses === 'number'
            ? json.totalWitnesses
            : serverPriorBoxes.length + 1;
        persisted = 'd1';
      }
    }
  } catch {
    // Offline fallback handled below
  } finally {
    clearTimeout(timer);
  }

  const priorBoxes = serverPriorBoxes ?? defaultSeeds;
  const totalWitnesses = serverTotalWitnesses ?? priorBoxes.length + 1;

  // Save local witness mark cache for offline resilience
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(PLAYTEST_LOCAL_WITNESS_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      map[payload.itemId] = {
        status: payload.status,
        box: payload.box,
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(PLAYTEST_LOCAL_WITNESS_KEY, JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  }

  if (payload.status === 'illegible' || !payload.box) {
    return {
      ok: true,
      itemId: payload.itemId,
      status: 'illegible',
      consensusReached: false,
      agreedCount: 1,
      totalWitnesses,
      consensusPoints: 25,
      iouWithCluster: 0,
      priorBoxes,
      persisted,
    };
  }

  let bestIoU = 0;
  let agreedPrior = 0;
  for (const prior of priorBoxes) {
    const iou = boxIoU(payload.box, prior);
    if (iou > bestIoU) bestIoU = iou;
    if (iou >= 0.45) agreedPrior += 1;
  }

  const consensusReached = bestIoU >= 0.45;
  const agreedCount = consensusReached ? Math.max(2, agreedPrior + 1) : 1;
  const consensusPoints = consensusReached ? 100 : 0;

  return {
    ok: true,
    itemId: payload.itemId,
    status: 'placed',
    consensusReached,
    agreedCount,
    totalWitnesses: Math.max(totalWitnesses, agreedCount),
    consensusPoints,
    iouWithCluster: Number(bestIoU.toFixed(3)),
    priorBoxes,
    persisted,
  };
}


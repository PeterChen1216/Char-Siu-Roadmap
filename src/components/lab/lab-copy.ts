/**
 * Recipe Lab · Table 13 (十三號枱落單): every user-facing string of the game.
 *
 * Source: the team's design doc ("叉烧地图 · 互动游戏与餐牌墙设计", 2026-11-30), sections
 * 互动游戏脚本, 游戏交互方式 and 三语关键文案, adapted to the site's nine stops; the Figma
 * kit "N · Game — cha chaan teng table" (58:5685) for the printed menu, slip and bill text;
 * the back-kitchen spec (2026-12-01, section F) for KITCHEN: the five lines are played in the
 * back kitchen (後廚), the plate goes out through the pass (出餐口), read-back and bill stay
 * at Table 13.
 *
 * Conventions (read before using a string):
 * - The page is English. Every `en` string is page-language text.
 * - `yue` is a Cantonese flavour line. Render it with lang="zh-HK" (the YUE constant). On a
 *   control it is small text inside an aria-hidden span; the control's accessible name is
 *   `label` (English only), as the doc's 键盘与读屏 says.
 * - `Rich` text is an array of runs: a plain string inherits the surrounding language, an
 *   object run carries its own `lang` (Cantonese terms inside English sentences, the
 *   Vietnamese "xá xíu" inside a Cantonese line, and so on). Render each object run as
 *   <span lang={run.lang}>. plain() flattens Rich text for share text and aria strings.
 * - A spoken run ({ text, sr }) is a printed mark that a screen reader must not read as is
 *   (× would be read "times"): render `text` in an aria-hidden span and `sr` in a visually
 *   hidden span next to it (doc 键盘与读屏).
 * - Jyutping is written with no lang (a "zh-HK-Latn" tag would match :lang(zh-HK) and set it
 *   in the CJK font). Only the four readings the doc documents are used: 搭枱 daap3 toi2,
 *   埋單 maai4 daan1, 斬料 zaam2 liu2, 燶 nung1. 伙記 / 例牌 / 落單 readings are 待查: none.
 * - "13" is only the table number. Stop counts come from the data (countWord(n)), and stop
 *   numbers ("NO. 02") are computed from route order by the caller (LabStop.no).
 * - No string here shows a score, a percentage, stars or a price. BANNED / assertNoBanned()
 *   at the bottom enforce the doc's 禁用字串 list.
 * - Waiter and kitchen lines are our own writing and carry no evidence tag. Every "Why?"
 *   (點解？) fact carries its evidence level and source from the doc.
 * - All Cantonese lines must be checked by a native speaker before they are final (doc:
 *   三语关键文案). YUE_REVIEWED records that this has not happened yet.
 *
 * Internal links (`internal: true`) are root-relative; wrap them in withBase().
 * Pure module: no JSX, no Astro imports, safe in the island, in .astro files and in node tests
 * (the only import is type-only and is erased).
 */
import type { CompleteLabAnswers, LabField, LabValue } from './lab-data.ts';

// ---------------------------------------------------------------------------
// Types and small helpers
// ---------------------------------------------------------------------------

/** lang of every Cantonese line and term. */
export const YUE = 'zh-HK';

/** Set to true once a native Cantonese speaker has checked every `yue` line (doc: 三语关键文案). */
export const YUE_REVIEWED = false;

/**
 * A run of text. A plain string inherits the surrounding lang; a lang run sets its own; a
 * spoken run is printed as `text` (aria-hidden) and read as `sr` (visually hidden).
 */
export type Run =
  | string
  | { readonly text: string; readonly lang: string; readonly sr?: undefined }
  | { readonly text: string; readonly sr: string; readonly lang?: undefined };
/** Text made of runs (see the file header). */
export type Rich = readonly Run[];

/** A fixed beat: English line plus an optional Cantonese flavour line (lang zh-HK). */
export interface Say {
  en: string;
  yue?: string;
}

/** A beat whose text depends on the result (it can contain foreign-language runs). */
export interface SayRich {
  en: Rich;
  /** Cantonese line, or null where the doc and the data give no Cantonese for it. */
  yue: Rich | null;
}

/** A control (button, link, summary). `label` is the English accessible name. */
export interface Control {
  label: string;
  /** Cantonese small text shown next to the label inside an aria-hidden span. */
  yue?: string;
}

/** Evidence levels, as in src/components/ui/EvidenceStamp.astro. */
export type Evidence = 'documented' | 'reported' | 'story';

/** A source link for a fact. `internal` links are site paths (wrap in withBase()). */
export interface SourceRef {
  title: Rich;
  url: string;
  internal?: boolean;
}

/** One fact on a "Why?" card or in a details panel. */
export interface Fact {
  text: Rich;
  /** Evidence level from the doc. null = a statement about our own map, linked to the recipes. */
  evidence: Evidence | null;
  /** Sources: the first is the one the evidence level refers to; the rest are "see also". */
  sources: readonly SourceRef[];
  /** Who the source itself cites (shown after the source title, e.g. "citing 魯金 (1991)"). */
  cites?: Rich;
  /** Extra caution printed with the source, e.g. "Single source." */
  caveat?: string;
}

/** A Cantonese run. */
const yue = (text: string): Run => ({ text, lang: YUE });

/** A printed mark with the words a screen reader says instead (see the file header). */
const spokenAs = (text: string, sr: string): Run => ({ text, sr });

/**
 * Flatten Rich text to a plain string (share text, aria strings, tests). A spoken run gives
 * its `sr` words, since a flat string has nowhere to hide the printed mark.
 */
export function plain(text: Rich | string): string {
  if (typeof text === 'string') return text;
  return text.map((run) => (typeof run === 'string' ? run : (run.sr ?? run.text))).join('');
}

/**
 * Label in Name (WCAG 2.5.3; the marinating pills and the slip's "0 h" row): an English name
 * that contains the English words a control shows. `label` as it is when it already contains
 * `visible` (any case: "1 hour" contains "1 h"), else `visible` first and then `label` with a
 * lower-case first letter: ("0 h", "No marinating, cook right away") →
 * "0 h, no marinating, cook right away". An empty `visible` (only Cantonese shown) keeps `label`.
 */
export function labelInName(visible: string, label: string): string {
  const shown = visible.trim();
  if (!shown || label.toLowerCase().includes(shown.toLowerCase())) return label;
  return `${shown}, ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** "nine" for 9, digits from 13 up (same rule as numberWord() in stop/stops.ts). */
export function countWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

const YUE_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/**
 * A count in Chinese numerals for a Cantonese line ("九" for 9, "兩" for 2 before a measure
 * word, "十三" for 13). Digits outside 0–99.
 */
export function yueCount(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  if (n === 2) return '兩';
  if (n < 10) return YUE_DIGITS[n] ?? String(n);
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens === 1 ? '' : YUE_DIGITS[tens]}十${ones ? YUE_DIGITS[ones] : ''}`;
}

/** "Malaysia", "Malaysia and Japan", "Malaysia, Japan and Taiwan". */
export function listJoin(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Drop a leading "The " so a region reads after "the": "the Philippines recipe". */
export function regionAfterThe(region: string): string {
  return region.replace(/^The\s+/, '');
}

/**
 * A region in the middle of a sentence: "The Philippines" → "the Philippines". A printed
 * label that starts with its stop number ("06 The Philippines") is left as it is.
 */
export function regionInSentence(region: string): string {
  return region.replace(/^The(?=\s)/, 'the');
}

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

/** The table number. The only "13" in the game. */
export const TABLE_NO = '13';
/** Number of lines on the order slip (the five fields). */
export const LINE_COUNT = 5;

/**
 * The café's name on the menu, slip and bill. Doc 待定问题: check Hong Kong business names
 * before launch; if 叉燒地圖茶餐廳 clashes with a real shop, change `yue` to 叉燒地圖 here.
 */
export const CAFE: Say = { en: 'CHAR SIU ATLAS CAFÉ', yue: '叉燒地圖茶餐廳' };

/** Speaker tags on waiter-line slips (Figma Game/Waiter line 64:1215; the doc writes 伙記). */
export const SPEAKERS = {
  waiter: { en: 'WAITER', yue: '伙記' },
  you: { en: 'YOU', yue: '你' },
  kitchen: { en: 'KITCHEN', yue: '廚房' },
} as const satisfies Record<string, Say>;

// ---------------------------------------------------------------------------
// Sources (titles and URLs from the doc's source list)
// ---------------------------------------------------------------------------

export const SOURCES = {
  eduhkFood01: {
    title: ['EdUHK ', yue('《香港文化》飲食'), ' food01 (PDF)'],
    url: 'https://eduhk.hk/chineseculture/content/hkculture/tm/food/food01.pdf',
  },
  eduhkFood03: {
    title: ['EdUHK ', yue('《香港文化》飲食'), ' food03 (PDF)'],
    url: 'https://www.eduhk.hk/chineseculture/content/hkculture/tm/food/food03.pdf',
  },
  michelin2020: {
    title: ['MICHELIN Guide: ', yue('哪一個部位的叉燒最美味？'), ' (2020)'],
    url: 'https://guide.michelin.com/mo/zh_HK/article/dining-out/cantonese-bbq-pork-char-siu',
  },
  michelin2025: {
    title: ['MICHELIN Guide: ', yue('經典到創新：探索香港茶餐廳的必吃美食與文化'), ' (2025)'],
    url: 'https://guide.michelin.com/hk/zh_HK/article/features/evolution-of-cha-chaan-teng-hong-kong-s-iconic-dishes-and-local-dining-culture',
  },
  hk01: {
    title: ['HK01: ', yue('叉燒推介13間2026'), ' (Dec 2025)'],
    url: 'https://www.hk01.com/%E9%A3%9F%E7%8E%A9%E8%B2%B7/60304081',
  },
  hongkonguide: {
    title: ['HONGKONGUIDE: 6+ Tiny Things to define a Classic Cha Chaan Tang (2020)'],
    url: 'https://www.hongkonguide.com/single-post/6-tiny-things-to-define-a-classic-cha-chaan-tang',
  },
  wikipediaChaChaanTeng: {
    title: ['Cha chaan teng — Wikipedia'],
    url: 'https://en.wikipedia.org/wiki/Cha_chaan_teng',
  },
  wordsHkMaaiDaan: { title: ['words.hk: ', yue('埋單')], url: 'https://words.hk/zidin/埋單' },
  wordsHkDaapToi: { title: ['words.hk: ', yue('搭枱')], url: 'https://words.hk/zidin/搭枱' },
  wordsHkZaamLiu: { title: ['words.hk: ', yue('斬料')], url: 'https://words.hk/zidin/斬料' },
  wordsHkNung: { title: ['words.hk: ', yue('燶')], url: 'https://words.hk/zidin/燶' },
  /** Our own recipe pages: the basis for "Not every stop on the map uses red / roasting". */
  ourRecipes: { title: ['The recipes on this site'], url: '/recipes/', internal: true },
} as const satisfies Record<string, SourceRef>;

/** Labels for evidence stamps inside React islands (same text as EvidenceStamp.astro). */
export const EVIDENCE_LABELS: Record<Evidence, { label: string; meaning: string }> = {
  documented: { label: 'Documented', meaning: 'A primary source or scholarship we opened ourselves' },
  reported: { label: 'Reported', meaning: 'Journalism or a secondary source, without primary evidence' },
  story: { label: 'Story people tell', meaning: 'Widely repeated, but we found no source' },
};

/** Text before a fact's source link, and before what that source cites. */
export const SOURCE_COPY = {
  source: 'Source:',
  seeAlso: 'See also:',
  citing: 'citing',
  /** For facts with evidence null: they describe our own map (shown as "Checked against: The recipes on this site"). */
  ourMap: 'Checked against',
} as const;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export const PAGE = {
  /** <title> */
  title: 'Recipe Lab · Table 13',
  /** Meta description. */
  description:
    'Order char siu at our cha chaan teng: the back kitchen cooks your five choices, then the bill names the stop on the map whose char siu you made.',
  /** Game title (doc: 游戏标题). */
  gameTitle: { en: 'Recipe Lab', yue: '配方實驗台' },
  /** Subtitle under the title. */
  subtitle: { en: 'Table 13', yue: '十三號枱落單' },
  /** Shown when the island cannot run. `count` = number of recipes. */
  noJs: (count: number) =>
    `The Recipe Lab needs JavaScript to take your order. You can still read all ${countWord(count)} recipes.`,
  noJsLink: (count: number): Control => ({ label: `See all ${countWord(count)} recipes` }),
  /** Second link of the no-JS notice. `count` = number of stops. */
  noJsStopsLink: (count: number): Control => ({ label: `Read the stories of all ${countWord(count)} stops` }),
  /** Doc 动效与减少动效 / 三语关键文案: shown when prefers-reduced-motion is on. */
  reducedMotion: {
    en: 'Motion is reduced to match your device setting.',
    yue: '已經跟返你部機嘅設定，減少咗動畫。',
  },
} as const;

// ---------------------------------------------------------------------------
// Door · 是日午餐
// ---------------------------------------------------------------------------

export const DOOR = {
  /** The neon sign's text (lights once, never flickers). */
  neon: { text: '叉燒', lang: YUE },
  /** The handwritten board by the door. */
  boardTitle: { en: "Today's lunch", yue: '是日午餐' },
  /** Doc: "Today's lunch: 13 char siu, one table", with the count from the data. */
  boardLine: (count: number): Say => ({
    en: `Today's lunch: ${countWord(count)} char siu, one table`,
    yue: `是日午餐：${yueCount(count)}款叉燒，一張枱`,
  }),
  /** Stamp next to the board (doc: 我们的设计，不是真实店铺). */
  designStamp: 'Our design, not a real shop',
  /** Doc 开场说明. */
  intro: {
    en: '5 questions · about 90 seconds · no score · your answers are kept only in the link',
    yue: '五條問題 · 大約九十秒 · 唔計分 · 答案淨係存喺條連結度',
  },
  enter: { label: 'Come in and sit down', yue: '入嚟坐' },
  /** Doc: 跳过游戏，直接看 13 个食谱 (a link to /recipes/). */
  skip: (count: number): Control => ({ label: `Skip the game and see all ${countWord(count)} recipes` }),
  /** Why the board is outside (doc: EdUHK food03 · Documented). */
  fact: {
    text: ["Cha chaan tengs often post the day's lunch (", yue('是日午餐'), ') outside the door.'],
    evidence: 'documented',
    sources: [SOURCES.eduhkFood03],
  } satisfies Fact,
} as const;

// ---------------------------------------------------------------------------
// Table 13 · 入座
// ---------------------------------------------------------------------------

export const SEAT = {
  /** Doc 入座（伙记）. */
  waiter: {
    en: 'Table 13, have a seat. Today the kitchen cooks to your recipe.',
    yue: '十三號枱，坐啦。今日廚房跟你個配方整。',
  },
  /** Doc: 按「落單」开始. */
  start: { label: 'Start the order', yue: '落單' },
  /** The table's info button and its fact (doc 入座 · 依据). */
  infoButton: { label: 'Why is the menu under the glass?' },
  fact: {
    text: ['In cha chaan tengs the menu often sits under the glass on the table.'],
    evidence: 'documented',
    sources: [SOURCES.eduhkFood03, SOURCES.wikipediaChaChaanTeng, SOURCES.michelin2025],
    cites: [yue('張展鴻《公路上的廚師》'), ' (2009)'],
  } satisfies Fact,
} as const;

// ---------------------------------------------------------------------------
// 搭枱 · sharing a table (only from a shared link with five valid answers)
// ---------------------------------------------------------------------------

export const SHARE_TABLE = {
  /** Doc 搭枱入口. */
  waiter: { en: 'Mind sharing a table?', yue: '搭枱得唔得呀？' },
  lead: "A friend's bill is already on the table.",
  /** Doc: 「自己落單」开一张新单. */
  orderMine: { label: 'Order for myself', yue: '自己落單' },
  /** Doc: 「斬料：睇佢哋嗰站」, to the friend's stop's recipe. `region` = LabStop.region. */
  seeTheirs: (region: string): Control => ({ label: `Get their recipe: ${region}`, yue: '斬料：睇佢哋嗰站' }),
  /** Doc: 搭枱 daap3 toi2 (words.hk · Documented). */
  fact: {
    text: [yue('搭枱'), ' (daap3 toi2) means sharing a table with strangers.'],
    evidence: 'documented',
    sources: [SOURCES.wordsHkDaapToi],
  } satisfies Fact,
  /** Summary of the 搭枱 fact card. */
  factSummary: { label: 'What does sharing a table mean?', yue: '搭枱？' } satisfies Control,
  /** Accessible name of the friend's bill on the share table. */
  billLabel: "Your friend's bill",
} as const;

// ---------------------------------------------------------------------------
// The five lines
// ---------------------------------------------------------------------------

/**
 * Per-field words for sentences and for the printed slip / bill.
 * - noun: lowercase, for "Change cut (now: belly)". It contains the field's `slip.en` word, so
 *   a slip row's name holds the word printed on it (WCAG 2.5.3): RED → "where the red comes
 *   from", MARINATE → "how long to marinate".
 * - slip: the printed row label on Figma Game/Order slip and Game/Bill (部位 CUT …).
 * Short display names are LAB_FIELD_LABELS in lab-data.ts.
 */
export const FIELD_COPY: Record<LabField, { noun: string; slip: Say }> = {
  cut: { noun: 'cut', slip: { en: 'CUT', yue: '部位' } },
  red: { noun: 'where the red comes from', slip: { en: 'RED', yue: '紅色' } },
  marinate: { noun: 'how long to marinate', slip: { en: 'MARINATE', yue: '醃' } },
  method: { noun: 'cooking method', slip: { en: 'METHOD', yue: '煮法' } },
  glaze: { noun: 'glaze', slip: { en: 'GLAZE', yue: '上蜜' } },
};

/** "Line 2 of 5". */
export function lineLabel(line: number): string {
  return `Line ${line} of ${LINE_COUNT}`;
}

/** Circled line numbers on the printed slip (①–⑤), decorative: keep them aria-hidden. */
export const SLIP_LINE_MARKS = ['①', '②', '③', '④', '⑤'] as const;

/**
 * Question prompts (doc 三语关键文案). `en` is the prompt without its line prefix (the
 * legend puts lineLabel() before it: "Line 2 of 5: Where does the red come from?"). `yue`
 * already contains its own 第N行.
 */
export const QUESTIONS: Record<LabField, { line: number; en: string; yue: string }> = {
  cut: { line: 1, en: 'Which cut?', yue: '第一行：要邊個部位？' },
  red: { line: 2, en: 'Where does the red come from?', yue: '第二行：啲紅色由邊度嚟？' },
  marinate: { line: 3, en: 'How long does it marinate?', yue: '第三行：醃幾耐？' },
  method: { line: 4, en: 'How is it cooked?', yue: '第四行：用咩方法整？' },
  glaze: { line: 5, en: 'Glaze it? Tap to brush one coat.', yue: '第五行：掃唔掃麥芽糖？撳一下掃一層。' },
};

/**
 * Visually hidden start of the next legend after a line is written (doc 键盘与读屏:
 * 「第 2 行，共 5 行。已写：五花腩」), so no separate live announcement is needed.
 * `answer` = the English label of what was just written.
 */
export function writtenNote(field: LabField, answer: string): string {
  return `Line ${QUESTIONS[field].line} written: ${answer}.`;
}

export const QUESTION_CONTROLS = {
  /** Doc 提交按钮. */
  writeDown: { label: 'Write it down', yue: '寫低' },
  /** Doc 手机流程: bottom bar. */
  previous: { label: 'Previous line', yue: '上一行' },
  /**
   * The same button while one line is open from the read-back, the bill or the slip: it
   * cancels the change and goes back. English only (no checked Cantonese term).
   */
  cancelEdit: { label: "Don't change" },
  /** Doc 每一步的状态 · 出错: shown with aria-describedby when nothing is picked. */
  error: { en: 'Pick one first.', yue: '揀咗先' },
  /** The "Why?" (點解？) disclosure on each question. */
  why: { label: 'Why?', yue: '點解？' },
  /** Shown while the Why? card is locked (doc: 选完才能展开). */
  whyLocked: 'Pick an answer to open this.',
} as const satisfies Record<string, unknown>;

/**
 * "Why?" (點解？) cards, one per line, only from facts the doc states. `null` = the doc gives
 * no fact for that line, so there is no card. 1–3 short sentences each.
 */
export const WHY: Record<LabField, readonly Fact[] | null> = {
  cut: [
    {
      // Kitchen spec decision 0.19: HK01 names these four kinds for
      // one shop only (新桂香燒臘), so the fact says no more than that. This replaces the doc's
      // sentence about roast-meat shops in general; Peter's team has been told. The four words
      // are the kinds; the shop's house names for them (三粒叉, 第一刀, 一天片, 柴皮叉) are not
      // printed, only that each kind has one.
      text: [
        'One Hong Kong roast-meat shop sells four kinds of char siu, ',
        yue('半肥瘦'),
        ' (half fat, half lean), ',
        yue('爽叉'),
        ', ',
        yue('肥叉'),
        ' (fatty) and ',
        yue('瘦叉'),
        ' (lean), and gives each one a house name of its own.',
      ],
      evidence: 'reported',
      sources: [SOURCES.hk01],
    },
    {
      text: [
        'Almost every Hong Kong roast-meat chef uses pork collar (',
        yue('梅頭'),
        ', also written ',
        yue('脢頭'),
        '). In Singapore and Malaysia, Cantonese roast-meat shops also sell a leaner cut called ',
        yue('不見天'),
        '.',
      ],
      evidence: 'reported',
      sources: [SOURCES.michelin2020],
    },
  ],
  red: [{ text: ['Not every stop on the map uses red.'], evidence: null, sources: [SOURCES.ourRecipes] }],
  marinate: null,
  method: [{ text: ['Not every stop on the map uses roasting.'], evidence: null, sources: [SOURCES.ourRecipes] }],
  glaze: [
    {
      text: [
        'Brushing on maltose and putting the pork back in the oven gives char siu its shine and its charred edges (',
        yue('燶邊'),
        ').',
      ],
      evidence: 'reported',
      sources: [SOURCES.michelin2020],
    },
    { text: [yue('燶'), ' (nung1) means burnt.'], evidence: 'documented', sources: [SOURCES.wordsHkNung] },
  ],
};

// ---------------------------------------------------------------------------
// The back kitchen · 後廚 (lines 1–5) and the pass · 出餐口 (kitchen spec F.1)
// ---------------------------------------------------------------------------

/**
 * Kitchen copy. Our own writing, so no evidence tags; every Cantonese line here is new and
 * unreviewed (YUE_REVIEWED). Voice lines are 8 English words or fewer (kitchen spec B.5).
 * The kitchen art is decorative (alt="", aria-hidden), so there is no alt text here, and the
 * pass has no button. Also used in the kitchen: SERVE.chop (the pass card's first line),
 * SPEAKERS.kitchen (the voice line's kicker).
 */
export const KITCHEN = {
  /** The hero's h2 on the sign plate. The Cantonese goes in an aria-hidden span. */
  heading: { en: 'Back kitchen', yue: '後廚' },
  /** The kitchen's voice line on each line (wide: under the sign plate; compact: the caption). */
  voice: {
    // "set", not "clear": the pork is on the board on line 1.
    cut: { en: "Table 13's order is in. Board's set.", yue: '十三號枱有單。砧板執好咗。' },
    red: { en: "Pork's on the board. Now the colour.", yue: '肉上咗砧板，跟住上色。' },
    // Does not presume marinating: 0 h is a valid answer.
    marinate: { en: "Marinade's mixed. How long does it sit?", yue: '醃料整好咗，醃幾耐？' },
    method: { en: 'Stove, oven or roast shop? Your call.', yue: '爐頭、焗爐定買燒味？你話事。' },
    glaze: { en: 'Maltose is warm. Brush it on, or not.', yue: '麥芽糖熱咗，掃唔掃隨你。' },
  } satisfies Record<LabField, Say>,
  /** The voice line instead of voice[field] while a line is open from the read-back, the bill or the slip. */
  editing: { en: 'Changing a line. Write it down when right.', yue: '改一行，啱就寫低。' },
  /** The pass card's second line, after SERVE.chop. */
  passReady: { en: "Table 13's char siu is ready.", yue: '十三號枱，叉燒好喇！' },
  /**
   * The pass card's visible kicker at every width (Cantonese aria-hidden, lang zh-HK); the
   * wall sign (≥ 1280) and the narrow hatch's sign (< 1280), both aria-hidden.
   */
  passSign: { en: 'THE PASS', yue: '出餐口' },
} as const satisfies Record<string, unknown>;

// ---------------------------------------------------------------------------
// Line 5 · glaze
// ---------------------------------------------------------------------------

export const GLAZE = {
  /** Doc: 「掃」 brush button. */
  brush: { label: 'Brush on one coat', yue: '掃' },
  /** Hint under the brush (pointer). */
  brushHint: 'Tap to brush one coat. Hold to keep brushing.',
  /** Hint for keyboard users (aria-describedby on the brush). */
  brushKeys: 'Enter brushes one coat. Hold Space to keep brushing.',
  /** Doc: 「抹走」 resets to no glaze. */
  wipe: { label: 'Wipe it off', yue: '抹走' },
  /** Accessible name of the role="slider" meter. Its aria-valuetext is the option label. */
  meter: { label: 'Glaze' },
  meterKeys: 'Arrow keys change the glaze. Home: no glaze. End: charred edges.',
  /**
   * The status region's message after each brush or wipe (doc: it announces the brush's
   * coats). There is no failure state: at charred edges the brush simply stops.
   */
  status: {
    none: 'No glaze.',
    light: 'One thin coat.',
    glossy: 'Two coats.',
    charred: 'Charred edges. The brush stops here.',
  } satisfies Record<LabValue<'glaze'>, string>,
  wiped: 'Wiped off. No glaze.',
} as const;

// ---------------------------------------------------------------------------
// The order slip and the phone's slip strip
// ---------------------------------------------------------------------------

export const SLIP = {
  /** Printed header (Figma Game/Order slip 60:2991). */
  header: { en: 'ORDER SLIP', yue: '叉燒地圖茶餐廳 落單' },
  table: { en: 'TABLE', yue: '枱號' },
  /** Printed on the read-back slip's table row (doc 读返张单:「枱 13 · 堂食」; 堂食, EdUHK food03). */
  dineIn: { en: 'DINE IN', yue: '堂食' },
  /** Accessible name of the slip's <ol>. */
  listLabel: 'Your order, Table 13',
  /** Phone: accessible name of the fixed five-cell strip. */
  stripLabel: 'Order slip',
  /** A cell or row not written yet. */
  empty: (field: LabField): string => `${lineLabel(QUESTIONS[field].line)}, ${FIELD_COPY[field].noun}: not written yet`,
  /** Printed footer, decorative (Figma: 人數 PAX ___ · 伙計 WAITER ___; the doc writes 伙記). */
  pax: { en: 'PAX', yue: '人數' },
  waiter: { en: 'WAITER', yue: '伙記' },
} as const satisfies Record<string, unknown>;

// ---------------------------------------------------------------------------
// Read-back · 读返张单
// ---------------------------------------------------------------------------

/** A spoken answer: English, and Cantonese where the doc gives a term (null where it is 待查). */
export interface Spoken {
  en: string;
  yue: string | null;
}

/**
 * How the waiter says each answer when reading the slip back. Card labels live in
 * lab-data.ts (LAB_OPTIONS); these are the spoken forms of the doc's example
 * ("belly, fermented red bean curd, overnight, oven-roasted, charred edges" /
 * 「五花腩、南乳、醃過夜、焗爐燒、掃到燶邊」). Cantonese is null where the doc marks the term
 * 待查 (豬肩, 豬柳, 掛爐燒), and for the marinating hours: the doc gives 1 h · 4 h · 24 h ·
 * 48 h only as pill labels, and 「醃 1 h」 is not how a waiter says it.
 * A native-checked spoken form can replace a null later.
 */
export const READBACK_WORDS: { [F in LabField]: Record<LabValue<F>, Spoken> } = {
  cut: {
    collar: { en: 'pork collar', yue: '梅頭' },
    belly: { en: 'belly', yue: '五花腩' },
    shoulder: { en: 'shoulder', yue: null },
    tenderloin: { en: 'tenderloin', yue: null },
  },
  red: {
    nanru: { en: 'fermented red bean curd', yue: '南乳' },
    hongqu: { en: 'red yeast rice', yue: '紅麴' },
    colouring: { en: 'red colouring', yue: '色素' },
    annatto: { en: 'annatto oil', yue: '胭脂樹籽油' },
    // Spoken inside a comma list, so not the card label "No red, just soy sauce".
    soy: { en: 'soy sauce only', yue: '淨豉油' },
  },
  marinate: {
    '0h': { en: 'no marinade', yue: '即做' },
    '1h': { en: 'one hour', yue: null },
    '4h': { en: 'four hours', yue: null },
    overnight: { en: 'overnight', yue: '醃過夜' },
    '24h': { en: '24 hours', yue: null },
    '48h': { en: '48 hours', yue: null },
  },
  method: {
    'hang-roast': { en: 'hang-roasted', yue: null },
    'oven-roast': { en: 'oven-roasted', yue: '焗爐燒' },
    simmer: { en: 'simmered in soy', yue: '豉油煮' },
    braise: { en: 'braised', yue: '炆' },
    'pan-fry': { en: 'pan-fried', yue: '煎' },
    bake: { en: 'baked into buns', yue: '焗包' },
    assemble: { en: 'roast meat bought in and put on rice', yue: '買燒味砌飯' },
  },
  glaze: {
    none: { en: 'no glaze', yue: '唔掃' },
    light: { en: 'one thin coat', yue: '薄薄一層' },
    glossy: { en: 'two coats', yue: '掃兩層' },
    charred: { en: 'charred edges', yue: '掃到燶邊' },
  },
};

/** The spoken words for one answer. */
export function spoken<F extends LabField>(field: F, value: LabValue<F>): Spoken {
  return (READBACK_WORDS[field] as Record<string, Spoken>)[value] ?? { en: String(value), yue: null };
}

/**
 * The pencilled "× 例牌" heading of the slip and bill. × is the multiplication-sign cross
 * (U+00D7), never the letter X. Render `mark` + `word` aria-hidden and `sr` visually hidden.
 */
export const REGULAR_MARK = {
  mark: '×',
  word: '例牌',
  sr: 'Char siu, regular portion',
} as const;

export const READBACK = {
  /** Heading of the enlarged slip (visually hidden if the slip art carries it). */
  heading: 'Your order',
  /**
   * The waiter reads the slip back (our writing, no evidence tag). The Cantonese line is
   * null when any answer has no Cantonese term (see READBACK_WORDS).
   */
  waiter: (answers: CompleteLabAnswers): { en: string; yue: string | null } => {
    const words = [
      spoken('cut', answers.cut),
      spoken('red', answers.red),
      spoken('marinate', answers.marinate),
      spoken('method', answers.method),
      spoken('glaze', answers.glaze),
    ];
    const zh = words.map((w) => w.yue);
    return {
      en: `Table 13! One regular plate of char siu: ${words.map((w) => w.en).join(', ')}!`,
      yue: zh.every((w) => w !== null) ? `十三號枱！例牌叉燒一碟：${zh.join('、')}！` : null,
    };
  },
  /**
   * Each slip row is a button (doc: 「改：部位（现在：五花腩）」). `answer` = the option's English
   * label. `shown` = the English word the pen wrote on that row (OrderSlip's slipWords().en),
   * passed wherever the row shows the slip word instead of the label (the rail and read-back
   * slip, the strip), so the name contains it (WCAG 2.5.3): "Change how long to marinate (now:
   * 0 h, no marinating, cook right away)". Without `shown` (the bill's Change list, whose
   * visible text is this label) the answer is the label as it is.
   */
  editRow: (field: LabField, answer: string, shown?: string): Control => ({
    label: `Change ${FIELD_COPY[field].noun} (now: ${shown === undefined ? answer : labelInName(shown, answer)})`,
    yue: '改',
  }),
  /** Doc: 「啱晒」, the slip slides under the glass. */
  confirm: { label: "That's right", yue: '啱晒' },
  /** Why the slip goes under the glass (doc: HONGKONGUIDE 2020 · Reported, single source). */
  fact: {
    text: ['Some cha chaan tengs tuck the handwritten order slip under the table glass.'],
    evidence: 'reported',
    sources: [SOURCES.hongkonguide],
    caveat: 'Single source.',
  } satisfies Fact,
} as const;

// ---------------------------------------------------------------------------
// Serve · 斩件上碟 (one generic scene for every result). The chop happens in the kitchen at
// the pass; the plate is set down on the glass at Table 13 with 「叉燒到！」.
// ---------------------------------------------------------------------------

export const SERVE = {
  /** The pass card's first line, and the end of the read-back's hidden note on arrival from the pass. */
  chop: { en: 'Chop! Chop! Chop!', yue: '斬！斬！斬！' },
  /** ServeBeat's focus target, said as the plate is set down on the glass. */
  arrive: { en: "Char siu's here!", yue: '叉燒到！' },
  /** Doc 结账按钮. */
  checkPlease: { label: 'Check, please!', yue: '伙記，埋單！' },
  /** Doc: words.hk example sentence · Documented. */
  fact: {
    text: [yue('伙記，埋單！'), ' is how you ask for the bill; the words.hk dictionary gives it as an example of ', yue('埋單'), ' (maai4 daan1).'],
    evidence: 'documented',
    sources: [SOURCES.wordsHkMaaiDaan],
  } satisfies Fact,
} as const;

// ---------------------------------------------------------------------------
// Dishes and stop names
// ---------------------------------------------------------------------------

/** What lab-copy needs from a stop. LabStop (lab-data.ts) fits. */
export interface StopLike {
  id: string;
  region: string;
  localName?: { script: string; latin?: string };
}

/** A dish name: English (page language) and Cantonese, each as runs. */
export interface Dish {
  en: Rich;
  /** Cantonese name, or null where the doc and the stop data give no Chinese region name. */
  yue: Rich | null;
}

/**
 * Region names in Chinese, only where the doc gives them (traditional forms of the doc's
 * 广东 / 香港 / 夏威夷 / 马来西亚 / 日本 / 菲律宾 / 越南 / 台湾). North America has none: the doc
 * only names 美国 and 温哥华与列治文, which are narrower than the stop, so it gets no
 * Cantonese region and no Cantonese dish line.
 */
const REGION_YUE: Record<string, string> = {
  guangdong: '廣東',
  malaysia: '馬來西亞',
  vietnam: '越南',
  hawaii: '夏威夷',
  japan: '日本',
  philippines: '菲律賓',
  taiwan: '台灣',
  'hong-kong': '香港',
};

/**
 * The dish on the bill's TOTAL line: the stop's region plus its own local name (stop YAML
 * localName; Taiwan also uses its recipe's 港式叉燒). Where the local name is not written in
 * Chinese, the Cantonese line keeps that name in its own script and lang.
 */
const DISHES: Record<string, Dish> = {
  guangdong: { en: ['Guangdong char siu'], yue: ['廣東叉燒'] },
  'north-america': { en: ['North American BBQ pork'], yue: null },
  malaysia: { en: ['Malaysian char siew'], yue: ['馬來西亞叉燒'] },
  vietnam: { en: ['Vietnamese ', { text: 'xá xíu', lang: 'vi' }], yue: ['越南 ', { text: 'xá xíu', lang: 'vi' }] },
  hawaii: { en: ['Hawaiʻi manapua'], yue: ['夏威夷 ', { text: 'manapua', lang: 'en' }] },
  japan: { en: ['Japanese chāshū'], yue: ['日本', { text: 'チャーシュー', lang: 'ja' }] },
  philippines: { en: ['Filipino ', { text: 'siopao', lang: 'fil' }], yue: ['菲律賓 ', { text: 'siopao', lang: 'fil' }] },
  taiwan: { en: ["Taiwan's Hong Kong-style char siu"], yue: ['台灣港式叉燒'] },
  'hong-kong': { en: ['Hong Kong char siu'], yue: ['香港叉燒'] },
};

/** The dish a stop's recipe makes, for the TOTAL and next-table lines and the share text. */
export function dish(stop: StopLike): Dish {
  const known = DISHES[stop.id];
  if (known) return known;
  // A stop added later: region plus its local name from the YAML, no Cantonese line.
  const local = stop.localName?.latin ?? stop.localName?.script;
  return { en: [local ? `${stop.region} ${local}` : stop.region], yue: null };
}

/** The stop's place as one run, Chinese where known (the bill's printed TOTAL: "02 馬來西亞"). */
export function stopPlace(stop: StopLike): Run {
  const zh = REGION_YUE[stop.id];
  return zh ? yue(zh) : stop.region;
}

// ---------------------------------------------------------------------------
// The bill · 埋单
// ---------------------------------------------------------------------------

/** "01/12/2026": day/month/year, as a Hong Kong bill prints it (the printed, aria-hidden line). */
export function billDate(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * "1 December 2026": the same date in words, for the English line a screen reader reads,
 * which no reader can take for 12 January.
 */
export function billDateLong(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ''} ${date.getFullYear()}`;
}

export const BILL = {
  /** Accessible name of the bill region. */
  label: 'Your bill',
  cafe: CAFE,
  /**
   * Doc: 枱 13 · 堂食 · 日期. Pass the Date the bill was printed: `en` (visually hidden) gets
   * billDateLong(), the printed `yue` line gets billDate(). A string is used as is on both
   * lines (the old call shape; it keeps the numeric date in the English line).
   */
  meta: (date: Date | string): Say => {
    const printed = typeof date === 'string' ? date : billDate(date);
    const spokenDate = typeof date === 'string' ? date : billDateLong(date);
    return { en: `Table 13 · Dine in · ${spokenDate}`, yue: `枱 13 · 堂食 · ${printed}` };
  },
  /** Column heads (Figma Game/Bill). The right column prints stop numbers where a price would be. */
  columns: {
    item: { en: 'ITEM', yue: '項目' },
    stops: { en: 'STOPS', yue: '同款站' },
  },
  /**
   * Visually hidden text beside a line's ONE printed stop number (the number is aria-hidden):
   * the result's stop when its lab answers accept this choice, otherwise the first stop on the
   * route whose answers do, or none. "Counts", not "records": a recipe's text can mention a
   * choice (annatto, red yeast rice) that its lab answers do not accept.
   */
  lineStop: (region: string | null): string =>
    region ? `From the ${regionAfterThe(region)} recipe.` : 'No stop on the map counts this choice.',
  totalLabel: { en: 'TOTAL', yue: '總計' },
  /** The action card's heading beside the bill (the printed bill says TOTAL). */
  heading: (d: Dish): SayRich => ({
    en: ['You made ', ...d.en, '.'],
    yue: d.yue ? ['你整咗', ...d.yue, '。'] : null,
  }),
  /** Doc 账单结果: 「總計：你整咗{菜名}。」 */
  total: (d: Dish): SayRich => ({
    en: ['TOTAL: You made ', ...d.en, '.'],
    yue: d.yue ? ['總計：你整咗', ...d.yue, '。'] : null,
  }),
  /** Doc 第二名: the best stop other than the winner. 「隔籬枱叫咗：{菜名}。」 */
  nextTable: (d: Dish): SayRich => ({
    en: ['The next table ordered: ', ...d.en, '.'],
    yue: d.yue ? ['隔籬枱叫咗：', ...d.yue, '。'] : null,
  }),
  /**
   * Doc 待定问题 1: stops tied with the result. `regions` in route order: bare regions for the
   * spoken line ("…and the Philippines") or printed labels with their
   * stop number ("06 The Philippines"), which are left as they are.
   */
  sameAnswers: (regions: readonly string[]): string => `Same answers also match: ${listJoin(regions.map(regionInSentence))}.`,
  thanks: { en: 'THANK YOU', yue: '多謝光臨' },
  /** Doc 去食谱按钮: the primary button. Cantonese only where the region has a Chinese name. */
  getRecipe: (stop: StopLike): Control => {
    const zh = REGION_YUE[stop.id];
    return { label: `Get the ${regionAfterThe(stop.region)} recipe`, ...(zh ? { yue: `斬料！睇${zh}嘅食譜` } : {}) };
  },
  /** The tooltip / note by the primary button (doc: 斬料 · words.hk · Documented). */
  zaamLiu: {
    text: [yue('斬料'), ' (zaam2 liu2) means going out to buy roast meat. Here it means fetching the recipe.'],
    evidence: 'documented',
    sources: [SOURCES.wordsHkZaamLiu],
  } satisfies Fact,
  /** Summary of the 斬料 note under the primary button. */
  zaamLiuSummary: { label: 'What does zaam2 liu2 mean?', yue: '斬料？' } satisfies Control,
  /** Link to the next table's stop. */
  nextTableLink: (stop: StopLike): Control => ({ label: `The next table's recipe: ${stop.region}` }),
  share: { label: 'Share this bill' },
  /** Doc: 改一行, only that question opens, then back to the bill. */
  changeLine: { label: 'Change a line', yue: '改一行' },
  /** Doc: 再落單, a fresh slip, focus on line 1. */
  newOrder: { label: 'New order', yue: '再落單' },
  /**
   * The stub under the bill (Figma Game/Clipboard: 再玩一次 PLAY AGAIN). Like New order, it
   * starts a fresh slip at line 1 (the doc's script sends it to the seat; the team chose line 1).
   */
  playAgain: { label: 'Play again', yue: '再玩一次' },
  /** Doc 收集机制: one link to the stop's cover (our recipe gallery stands in for the menu wall). */
  galleryLink: (stop: StopLike): Control => ({ label: `See the ${regionAfterThe(stop.region)} cover in the recipe gallery` }),
  /** Caption above the printed share link under the barcode. */
  shareLinkCaption: 'Link to this bill',
} as const;

// ---------------------------------------------------------------------------
// "Why this stop?" · 為甚麼是這一站 (collapsed details under the bill)
// ---------------------------------------------------------------------------

/**
 * Lists only the fields where the player's answer is one the result's lab answers accept, in
 * words. Never a count, a fraction or a percentage. The wording says "the answers we noted
 * for each recipe", not "what each recipe records": a recipe's text can mention a choice its
 * lab answers do not accept, and this stays true whatever the team
 * decides about counting alternatives.
 */
export const WHY_STOP = {
  summary: { label: 'Why this stop?' },
  /** Before the list. */
  intro: (stop: StopLike): string => `Your order shares these with the ${regionAfterThe(stop.region)} recipe:`,
  /** One list item, e.g. "Cut: belly". `fieldName` = LAB_FIELD_LABELS[field]; `answer` = the option label. */
  item: (fieldName: string, answer: string): string => `${fieldName}: ${answer}`,
  /** When nothing matches anywhere and the tie rule picks the first stop on the route. */
  none: (firstRegion: string): string =>
    `Nothing on your order matches the answers we noted for any recipe, so the bill goes to the first stop on the route: ${firstRegion}.`,
  /** The rule, in words (always shown at the end of the panel). */
  rules: [
    'We only compare the answers we noted for each recipe, not every option its text mentions. A line a recipe leaves open never counts.',
    'When stops tie, the bill names the one earlier on the route.',
  ],
} as const;

// ---------------------------------------------------------------------------
// "Where do these marks come from?" · 呢啲記號由邊度嚟？
// ---------------------------------------------------------------------------

export interface Mark {
  /** The pencilled mark (aria-hidden on the slip). */
  mark: string;
  /** What it stands for, visually hidden next to the mark. */
  sr: string;
  fact: Fact;
}

/**
 * Order-writing marks (EdUHK food01, citing 魯金《港人生活望後鏡》1991 · Documented).
 * The panel lists only the marks that appear on this bill, then NICKNAMES.
 * × (U+00D7) is a cross, not the letter X. A cross is not used to mean "no" on our slip,
 * because ✗ is a negation mark in Hong Kong order shorthand (Hong Kong Food Runes, WLT 2019).
 */
export const MARKS = {
  summary: { label: 'Where do these marks come from?', yue: '呢啲記號由邊度嚟？' },
  cross: {
    mark: '×',
    sr: 'char siu',
    fact: {
      // The × is printed but read as "This mark", never as "times".
      text: [
        spokenAs('×', 'This mark'),
        ' is a cross, not the letter X. The writer ',
        yue('魯金'),
        ' recorded it as the mark restaurant staff wrote for ',
        yue('叉燒'),
        ' (char siu) on orders; our slip borrows it for the look.',
      ],
      evidence: 'documented',
      sources: [SOURCES.eduhkFood01],
      cites: [yue('魯金《港人生活望後鏡》'), ' (1991)'],
    },
  },
  fan: {
    mark: '反',
    sr: 'rice',
    fact: {
      text: ['In the same shorthand, ', yue('反'), ' stands for ', yue('飯'), ' (rice).'],
      evidence: 'documented',
      sources: [SOURCES.eduhkFood01],
      cites: [yue('魯金《港人生活望後鏡》'), ' (1991)'],
    },
  },
  naam: {
    mark: '南',
    sr: 'belly',
    fact: {
      text: ['In the same shorthand, ', yue('南'), ' stands for ', yue('腩'), ' (belly).'],
      evidence: 'documented',
      sources: [SOURCES.eduhkFood01],
      cites: [yue('魯金《港人生活望後鏡》'), ' (1991)'],
    },
  },
} as const satisfies { summary: Control } & Record<'cross' | 'fan' | 'naam', Mark>;

/** The closing line of the marks panel (doc: 「以前伙記會叫叉燒做加碼、白飯做靚仔」). */
export const NICKNAMES: { yue: string; fact: Fact } = {
  yue: '以前伙記會叫叉燒做加碼、白飯做靚仔。',
  fact: {
    text: ['Waiters used to call char siu ', yue('加碼'), ' and a bowl of plain rice ', yue('靚仔'), '.'],
    evidence: 'documented',
    sources: [SOURCES.eduhkFood01],
    cites: [yue('吳昊《飲食香江》'), ' (2001)'],
  },
};

// ---------------------------------------------------------------------------
// Sharing
// ---------------------------------------------------------------------------

export const SHARE = {
  /** navigator.share title. */
  title: 'Recipe Lab · Table 13',
  /** Doc 分享与再来: 「我喺十三號枱整出{菜名}，你又會點？」 */
  text: (d: Dish): SayRich => ({
    en: ['I made ', ...d.en, ' at Table 13. What would you order?'],
    yue: d.yue ? ['我喺十三號枱整出', ...d.yue, '，你又會點？'] : null,
  }),
  /** Status region, after the link was copied (navigator.share missing). */
  copied: 'Link copied.',
  /** Status region, when copying failed too; the selectable URL box appears. */
  copyFailed: "Couldn't copy the link. Select it in the box below and copy it yourself.",
  /** Label of the selectable URL box. */
  fieldLabel: 'Link to this bill',
} as const;

// ---------------------------------------------------------------------------
// Status region and toasts
// ---------------------------------------------------------------------------

export const STATUS = {
  /** Doc 坏链接提示: once, when a link had an invalid value and a fresh order started. */
  badLink: {
    en: "That link had answers we couldn't read, so we started a fresh order.",
    yue: '條連結有啲答案認唔到，幫你開過張新單。',
  },
  /** Close button of the toast. */
  dismiss: { label: 'Dismiss' },
} as const satisfies Record<string, unknown>;

// ---------------------------------------------------------------------------
// Menu under the glass (Figma Game/Menu sheet 60:2267, Lunch and Tea set)
// ---------------------------------------------------------------------------

/** One printed menu line. No prices. */
export interface MenuItem {
  /** Chinese dish name (lang zh-HK). */
  yue: string;
  /** Short English gloss. */
  en: string;
  /**
   * The circle where a price would be: a stop number only where the dish plainly belongs to
   * one stop, a set letter on the tea sheet, otherwise null (empty circle).
   */
  circle: string | null;
}

export interface MenuSheet {
  id: 'lunch' | 'tea';
  /** Small mono line above the title. */
  kicker: Say;
  /** Sheet title, Chinese first (Figma: 叉燒地圖茶餐廳 · 午餐 LUNCH / 下午茶 TEA SET). */
  title: Say;
  hours: string;
  items: readonly MenuItem[];
  /** A drinks line, printed under the items (tea sheet only). */
  drinks?: { label: Say; items: readonly { yue: string; en: string }[] };
  /** Footer, left (Figma: 熱飲 / 凍飲 · Hot / iced). */
  footerNote: Say;
  /** Footer, right: what the circles mean; null when no circle holds anything. */
  circleKey: Say | null;
}

/**
 * Our own menu sheets (real HTML under the glass; the glass layer is aria-hidden, the text is
 * not). Dish names only from the doc's list (EdUHK food03; HK01 2025): 叉燒飯、叉燒煎蛋飯、
 * 叉燒燒肉雙拼飯、叉鴨飯、乾炒叉燒意、叉燒餐包; drinks 鴛鴦、奶茶、檸茶、檸水、檸啡.
 * 番茄湯通粉配叉燒 is 待查 and left out. These are Hong Kong cha chaan teng dishes, not one
 * stop's dish each, so every lunch circle stays empty.
 */
export const MENU: {
  heading: string;
  dialogHeading: Say;
  note: string;
  open: Control;
  close: Control;
  sheets: readonly MenuSheet[];
} = {
  /** Accessible heading of the menu under the glass (visually hidden, wide screens). */
  heading: 'The menu under the glass',
  /** Title of the phone's menu dialog (nothing lies under any glass there). */
  dialogHeading: { en: 'Menu', yue: '餐牌' },
  /** Printed small under the sheets. */
  note: 'Our own menu, made for this game. No prices.',
  /** Phone: opens the menu in a <dialog> (doc 手机流程: 「睇餐牌」). */
  open: { label: 'See the menu', yue: '睇餐牌' },
  close: { label: 'Close the menu' },
  sheets: [
    {
      id: 'lunch',
      kicker: { en: 'MENU', yue: '餐牌' },
      title: { en: 'LUNCH', yue: '叉燒地圖茶餐廳 · 午餐' },
      hours: '11:30–14:30',
      items: [
        { yue: '叉燒飯', en: 'Char siu on rice', circle: null },
        { yue: '叉燒煎蛋飯', en: 'Char siu & fried egg on rice', circle: null },
        { yue: '叉燒燒肉雙拼飯', en: 'Char siu & roast pork on rice', circle: null },
        { yue: '叉鴨飯', en: 'Char siu & roast duck on rice', circle: null },
        { yue: '乾炒叉燒意', en: 'Dry-fried spaghetti with char siu', circle: null },
      ],
      footerNote: { en: 'Hot / iced', yue: '熱飲 / 凍飲' },
      circleKey: null,
    },
    {
      id: 'tea',
      kicker: { en: 'MENU', yue: '叉燒地圖茶餐廳 · 餐牌' },
      title: { en: 'TEA SET', yue: '下午茶' },
      hours: '14:30–17:30',
      items: [
        { yue: '叉燒餐包 + 奶茶', en: 'Baked char siu bun + milk tea', circle: 'A' },
        { yue: '叉燒餐包 + 鴛鴦', en: 'Baked char siu bun + coffee with milk tea', circle: 'B' },
        { yue: '乾炒叉燒意 + 檸茶', en: 'Dry-fried spaghetti with char siu + lemon tea', circle: 'C' },
      ],
      drinks: {
        label: { en: 'DRINKS', yue: '飲品' },
        items: [
          { yue: '鴛鴦', en: 'Coffee with milk tea' },
          { yue: '奶茶', en: 'Milk tea' },
          { yue: '檸茶', en: 'Lemon tea' },
          { yue: '檸水', en: 'Lemon water' },
          { yue: '檸啡', en: 'Lemon coffee' },
        ],
      },
      footerNote: { en: 'Hot / iced', yue: '熱飲 / 凍飲' },
      circleKey: { en: 'SET', yue: '圈內字母 = 套餐' },
    },
  ],
};

// ---------------------------------------------------------------------------
// Banned strings (doc 测试 · 禁用字串) and a checker for tests and dev
// ---------------------------------------------------------------------------

export interface BannedRule {
  id: string;
  pattern: RegExp;
  why: string;
}

/**
 * Strings that must never appear in copy or alt text. These claims are unverified, or (the
 * letter X) wrong: the mark for char siu is the cross ×.
 */
export const BANNED: readonly BannedRule[] = [
  { id: 'dong-equals-T', pattern: /凍\s*[=＝]\s*T/, why: '「凍 = T」 is unverified.' },
  { id: '306', pattern: /(?<!\d)306(?!\d)/, why: '"306" is an unverified order code.' },
  { id: '206', pattern: /(?<!\d)206(?!\d)/, why: '"206" is an unverified order code.' },
  {
    id: 'letter-x-for-char-siu',
    pattern:
      /(?<![A-Za-z])[Xx](?=\s*(?:[=＝:：]|例牌|叉燒|叉烧|[Cc]har\s*[Ss]iu|means|stands for|is short for))|(?:叉燒|叉烧|[Cc]har\s*[Ss]iu)\s*[=＝:：]\s*[Xx](?![A-Za-z])/,
    why: 'Char siu is marked with the cross × (U+00D7), never the letter X.',
  },
  { id: 'fat-or-lean', pattern: /肥啲定瘦啲/, why: '「肥啲定瘦啲」 is unverified.' },
  {
    id: 'money',
    pattern: /HK\$|US\$|\$\s?\d|\d\s?\$|港幣|港币|港元|\bdollars?\b|\d\s*蚊|[一二兩三四五六七八九十百]+蚊/i,
    why: 'No prices or dollar amounts anywhere in the game.',
  },
];

/** The ids of every banned rule `text` breaks (empty when clean). */
export function findBanned(text: string): string[] {
  return BANNED.filter((rule) => rule.pattern.test(text)).map((rule) => rule.id);
}

/** Throw if `text` contains a banned string. `where` names the string in the error. */
export function assertNoBanned(text: string, where = 'copy'): void {
  const hits = findBanned(text);
  if (hits.length) {
    const reasons = BANNED.filter((rule) => hits.includes(rule.id)).map((rule) => `${rule.id}: ${rule.why}`);
    throw new Error(`Banned string in ${where}: ${JSON.stringify(text)}\n${reasons.join('\n')}`);
  }
}

// ---------------------------------------------------------------------------
// Every string, for tests (tests/lab.test.mjs) and dev checks
// ---------------------------------------------------------------------------

/** Collect every string in a value (objects, arrays, runs); functions are skipped. */
function collect(value: unknown, out: string[]): void {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collect(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collect(v, out));
}

/**
 * Every user-facing string of the game: the fixed copy plus every template rendered with
 * sample arguments (each known stop, a count of nine, a sample date). Source URLs are left
 * out; they are not copy. Use with assertNoBanned() in tests.
 */
export function allCopyStrings(): string[] {
  const out: string[] = [];
  const fixed = {
    CAFE,
    SPEAKERS,
    EVIDENCE_LABELS,
    SOURCE_COPY,
    PAGE,
    DOOR,
    SEAT,
    SHARE_TABLE,
    FIELD_COPY,
    SLIP_LINE_MARKS,
    QUESTIONS,
    QUESTION_CONTROLS,
    KITCHEN,
    GLAZE,
    SLIP,
    READBACK_WORDS,
    REGULAR_MARK,
    READBACK,
    SERVE,
    BILL,
    WHY_STOP,
    MARKS,
    NICKNAMES,
    SHARE,
    STATUS,
    MENU,
  };
  // Drop source URLs (not copy) but keep the facts' text and the source titles.
  const stripUrls = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stripUrls);
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value).filter(([key]) => key !== 'url').map(([key, v]) => [key, stripUrls(v)]),
      );
    }
    return value;
  };
  collect(stripUrls(fixed), out);
  collect(stripUrls(SOURCES), out);
  collect(stripUrls(WHY), out);

  const count = 9;
  const fields: readonly LabField[] = ['cut', 'red', 'marinate', 'method', 'glaze'];
  out.push(PAGE.noJs(count), PAGE.noJsLink(count).label, PAGE.noJsStopsLink(count).label);
  out.push(BILL.lineStop(null), BILL.lineStop('The Philippines'));
  collect([DOOR.boardLine(count), DOOR.skip(count)], out);
  for (const field of fields) {
    out.push(`${lineLabel(QUESTIONS[field].line)}: ${QUESTIONS[field].en}`);
    out.push(writtenNote(field, 'belly'), SLIP.empty(field));
    collect(READBACK.editRow(field, 'belly'), out);
    collect(READBACK.editRow(field, 'No marinating, cook right away', '0 h'), out);
  }
  // The read-back's hidden note on arrival from the pass (kitchen spec A.6 passNote).
  out.push(`${writtenNote('glaze', 'Charred edges')} ${SERVE.chop.en}`);
  const printedOn = new Date(2026, 11, 1);
  collect([BILL.meta(printedOn), BILL.meta(billDate(printedOn))], out);
  out.push(BILL.sameAnswers(['Japan', 'Taiwan', 'The Philippines']), BILL.sameAnswers(['05 Japan', '06 The Philippines']));
  out.push(WHY_STOP.intro({ id: 'philippines', region: 'The Philippines' }), WHY_STOP.item('Cut', 'Pork belly'));
  out.push(WHY_STOP.none('Guangdong'));
  collect(
    READBACK.waiter({ cut: 'belly', red: 'nanru', marinate: 'overnight', method: 'oven-roast', glaze: 'charred' }),
    out,
  );
  collect(
    READBACK.waiter({ cut: 'shoulder', red: 'soy', marinate: '0h', method: 'hang-roast', glaze: 'none' }),
    out,
  );
  collect(
    READBACK.waiter({ cut: 'collar', red: 'hongqu', marinate: '24h', method: 'braise', glaze: 'glossy' }),
    out,
  );
  for (const id of Object.keys(DISHES)) {
    const stop: StopLike = { id, region: id };
    const d = dish(stop);
    collect([BILL.total(d), BILL.heading(d), BILL.nextTable(d), SHARE.text(d), BILL.getRecipe(stop), BILL.nextTableLink(stop)], out);
    collect([BILL.galleryLink(stop), SHARE_TABLE.seeTheirs(stop.region), stopPlace(stop)], out);
  }
  return out;
}

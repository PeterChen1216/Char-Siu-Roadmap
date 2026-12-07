/**
 * Recipe gallery (/recipes/): one entry per cookbook cover, keyed by stop id.
 *
 * Source: Figma file 7nrJBfjlZZ5uHWBWk5pT9T, page "07 Recipe gallery" (162:320).
 * - `type` holds the strings of each cover's "Type" frame (Gallery/Cover · NN, 300×400).
 *   They are cover lettering, not stop content, so they live here and not in the YAML.
 * - `art` is the cover's "Art" frame exported as SVG (public/art/gallery/), 300×400.
 * - `alt` describes that art (the type layer is real text, so it is not repeated here).
 * - `hang` is how the cover hangs on the fairy-light wall: the tilt and the twine drop
 *   read from the desktop wall (204:2142) and the phone wall (207:3150).
 *
 * Everything else on a card (region, title, brief, links, badges) comes from the stop
 * and recipe YAML at build time; see RecipeGallery.astro. That includes the catalogue number
 * ("NO. 04" on the cover, "No. 04 · Hawaiʻi" on the label and the back): it is the stop's place
 * in route order (catalogueNo()), never typed here, so reordering stops cannot make the cover
 * lettering disagree with the label. (The NN in the art file names is only the Figma cover
 * number and is not shown.)
 */
import type { CollectionEntry } from 'astro:content';
import { catalogueNo, getOrderedStops, getRecipes } from '../../stop/stops';

/** A run of lettering in another language or script. `lang` picks the :lang() font. */
export interface LocalText {
  text: string;
  lang: string;
}

/** Text of a cover's Figma "Type" frame. Optional lines exist on some covers only. */
export interface CoverType {
  /** Head line, the same on every cover: "CHAR SIU ATLAS · KITCHEN BOOK". */
  series: string;
  /** Place name in English, e.g. "Hawaiʻi". */
  place: string;
  /** Place name in local script (廣東, 北美, Việt Nam, 日本, Pilipinas …). */
  placeLocal?: LocalText;
  /** Dish name as the place says it (romanized or English), e.g. "manapua". */
  dish: { text: string; lang?: string };
  /** Dish name in local script (叉燒, 叉烧, チャーシュー, 港式叉燒 …). */
  dishLocal?: LocalText;
  /** Small tag next to the volume line (00 Guangdong: "ORIGIN"). */
  tag?: string;
  /** City line above the title (01 North America). */
  cities?: string;
  /** Second dish line in the local language (04 Hawaiʻi: the Hawaiian gloss). */
  gloss?: LocalText;
  /** Small note under the dish line (02 Malaysia: "on dry wantan mee"). */
  dishNote?: string;
}

export interface CoverHang {
  /** Rest tilt in CSS degrees (positive = clockwise), desktop and phone wall. */
  tilt: { desktop: number; phone: number };
  /** Twine drop between peg and eyelet, in Figma px at full cover size (270 wide on the wall). */
  twine: { desktop: number; phone: number };
}

export interface GalleryCover {
  /** The stop this cover belongs to (= its key in GALLERY_COVERS). */
  stopId: string;
  /** Root-relative path of the exported art (pass through withBase()). */
  art: string;
  /** Alt text for the art. */
  alt: string;
  /** Colour of the cover ground the type sits on: 'light' grounds take olive ink, 'dark' take cream. */
  ground: 'light' | 'dark';
  type: CoverType;
  hang: CoverHang;
}

/**
 * Props every cover type component (covers/CoverNN*.astro) receives from CoverFront.astro.
 * - cover: this cover's entry in GALLERY_COVERS (type strings, ground)
 * - no:    catalogue number from route order ("04"); the volume line reads `NO. ${no}`
 */
export interface CoverTypeProps {
  cover: GalleryCover;
  no: string;
}

const SERIES = 'CHAR SIU ATLAS · KITCHEN BOOK';
/** Exported "Art" frame of Gallery/Cover · NN (NN = the Figma cover number, not shown on the site). */
const art = (nn: string, id: string) => `/art/gallery/cover-${nn}-${id}-art.svg`;

const COVERS: Record<string, Omit<GalleryCover, 'stopId'>> = {
  guangdong: {
    art: art('00', 'guangdong'),
    alt: 'A cream cookbook cover with a large green paper-cut window-flower rosette in the middle, paper-cut corner brackets, a thin frame rule and a dark green cloth spine.',
    ground: 'light',
    type: {
      series: SERIES,
      tag: 'ORIGIN',
      place: 'Guangdong',
      placeLocal: { text: '廣東', lang: 'zh-HK' },
      dish: { text: 'char siu' },
      dishLocal: { text: '叉燒', lang: 'zh-HK' },
    },
    hang: { tilt: { desktop: 2, phone: 2 }, twine: { desktop: 24, phone: 24 } },
  },
  'north-america': {
    art: art('01', 'north-america'),
    alt: 'A night-sky cookbook cover: stars and a crescent moon over the dark silhouette of a west-coast Chinatown, with a gate, rows of lit windows, hills and a needle-shaped tower, and a black cloth spine.',
    ground: 'dark',
    type: {
      series: SERIES,
      cities: 'Vancouver · Richmond · Seattle',
      place: 'North America',
      placeLocal: { text: '北美', lang: 'zh-HK' },
      dish: { text: 'BBQ pork' },
      dishLocal: { text: '叉燒', lang: 'zh-HK' },
    },
    hang: { tilt: { desktop: -3, phone: -2 }, twine: { desktop: 72, phone: 64 } },
  },
  malaysia: {
    art: art('02', 'malaysia'),
    alt: 'A cookbook cover seen from above a kopitiam table: a cream and green mosaic floor, a plate of noodles topped with sliced char siew and a leafy green, and a pair of chopsticks beside it.',
    ground: 'light',
    type: {
      series: SERIES,
      place: 'Malaysia',
      placeLocal: { text: '马来西亚', lang: 'zh-Hans' },
      dish: { text: 'char siew' },
      dishLocal: { text: '叉烧', lang: 'zh-Hans' },
      dishNote: 'on dry wantan mee',
    },
    hang: { tilt: { desktop: 1.5, phone: -1.5 }, twine: { desktop: 40, phone: 56 } },
  },
  vietnam: {
    art: art('03', 'vietnam'),
    alt: 'A cookbook cover printed like bánh mì wrapper paper, with a repeating baguette pattern, a sandwich filled with slices of red pork, a notched ticket-shaped panel and a round rubber stamp.',
    ground: 'light',
    type: {
      series: SERIES,
      place: 'Vietnam',
      placeLocal: { text: 'Việt Nam', lang: 'vi' },
      dish: { text: 'xá xíu', lang: 'vi' },
      dishLocal: { text: '叉燒', lang: 'zh-HK' },
    },
    hang: { tilt: { desktop: -2, phone: 2 }, twine: { desktop: 48, phone: 24 } },
  },
  hawaii: {
    art: art('04', 'hawaii'),
    alt: 'A green cookbook cover drawn as a bakery-box lid tied with cream twine, with a scalloped paper seal showing a round white manapua bun and a dark ribbon banner across the seal.',
    ground: 'dark',
    type: {
      series: SERIES,
      place: 'Hawaiʻi',
      dish: { text: 'manapua' },
      gloss: { text: 'mea ʻono puaʻa', lang: 'haw' },
    },
    hang: { tilt: { desktop: 2, phone: -2 }, twine: { desktop: 24, phone: 40 } },
  },
  japan: {
    art: art('05', 'japan'),
    // the plaque's katakana is spelled out in romaji so English voices read it
    alt: 'A dark green cookbook cover like an izakaya wall: a blank wooden signboard hanging from a nail, a tall wooden menu plaque lettered chāshū in katakana from top to bottom, and a steaming ramen bowl with slices of chāshū, fish cake and nori.',
    ground: 'dark',
    type: {
      series: SERIES,
      place: 'Japan',
      placeLocal: { text: '日本', lang: 'ja' },
      // no lang: "ja-Latn" would match :lang(ja) and set the romanization in Noto JP
      dish: { text: 'chāshū' },
      dishLocal: { text: 'チャーシュー', lang: 'ja' },
    },
    hang: { tilt: { desktop: 3, phone: 1.5 }, twine: { desktop: 64, phone: 24 } },
  },
  philippines: {
    art: art('06', 'philippines'),
    alt: 'A green cookbook cover with a string of fiesta bunting across the top and, below, a bamboo steamer holding a whole siopao bun and a halved one showing its red pork filling.',
    ground: 'dark',
    type: {
      series: SERIES,
      place: 'The Philippines',
      placeLocal: { text: 'Pilipinas', lang: 'fil' },
      dish: { text: 'siopao asado', lang: 'fil' },
    },
    hang: { tilt: { desktop: -2.5, phone: -2 }, twine: { desktop: 72, phone: 40 } },
  },
  taiwan: {
    art: art('07', 'taiwan'),
    alt: 'A pale green cookbook cover like a lunchbox lid with a printed double border, a photo of an open siu mei lunchbox with char siu over rice, greens and a side dish, and a pair of chopsticks tucked under a band.',
    ground: 'light',
    type: {
      series: SERIES,
      place: 'Taiwan',
      placeLocal: { text: '台灣', lang: 'zh-Hant' },
      dishLocal: { text: '港式叉燒', lang: 'zh-Hant' },
      dish: { text: 'siu mei lunchbox' },
    },
    hang: { tilt: { desktop: 2, phone: 1.5 }, twine: { desktop: 32, phone: 72 } },
  },
  'hong-kong': {
    art: art('08', 'hong-kong'),
    alt: 'A dark green cookbook cover showing a roast-shop window: strips of lacquered char siu hanging from hooks behind the glass, and below them sliced char siu and a cleaver on a round chopping block.',
    ground: 'dark',
    type: {
      series: SERIES,
      place: 'Hong Kong',
      placeLocal: { text: '香港', lang: 'zh-HK' },
      dish: { text: 'char siu' },
      dishLocal: { text: '叉燒', lang: 'zh-HK' },
    },
    hang: { tilt: { desktop: -1, phone: -1 }, twine: { desktop: 40, phone: 40 } },
  },
  seattle: {
    art: art('09', 'seattle'),
    alt: 'A dark green cookbook cover showing a barbecue shopfront under a scalloped red awning: strips of char siu hang on hooks in the window, and beside the door a phone screen shows a play button.',
    ground: 'dark',
    type: {
      series: SERIES,
      cities: 'Chinatown–International District',
      place: 'Seattle',
      placeLocal: { text: '西雅圖', lang: 'zh-HK' },
      dish: { text: 'BBQ pork' },
      dishLocal: { text: '叉燒', lang: 'zh-HK' },
    },
    hang: { tilt: { desktop: 2.5, phone: 2 }, twine: { desktop: 56, phone: 32 } },
  },
};

/** Every cover, keyed by stop id (the key is also the cover's `stopId`). */
export const GALLERY_COVERS: Record<string, GalleryCover> = Object.fromEntries(
  Object.entries(COVERS).map(([stopId, cover]) => [stopId, { stopId, ...cover }]),
);

/** Covers per string on the wall: three on desktop, two on phones (< 768px). */
export const PER_STRING = { desktop: 3, phone: 2 } as const;

/**
 * Grid tracks of the wall: 6 on desktop (a cover spans 2; on a short last string 3 or 6),
 * 2 on phones (a cover spans 1, or 2 when it hangs alone).
 */
export const GRID_TRACKS = { desktop: 6, phone: 2 } as const;

/** Where item `index` of `count` sits on its string: column, cells on that string, grid span. */
export function stringSlot(index: number, count: number, per: number, tracks: number) {
  const start = Math.floor(index / per) * per;
  const k = Math.min(per, count - start);
  return { col: index - start, k, span: tracks / k };
}

/** A cover's slot on its string in one layout (HangingCover, FairyString). */
export type Slot = ReturnType<typeof stringSlot>;

export interface GalleryItem {
  stop: CollectionEntry<'stops'>;
  recipe?: CollectionEntry<'recipes'>;
  cover: GalleryCover;
  /** Catalogue number from route order ("00" = origin). */
  no: string;
}

/**
 * Every stop that has a cover, in route order, with its recipe (found through the recipe's
 * `stop` reference). A stop without a cover is left off the wall with a build warning.
 */
export async function getGalleryItems(): Promise<GalleryItem[]> {
  const stops = await getOrderedStops();
  const recipes = (await getRecipes()).sort((a, b) => a.data.name.localeCompare(b.data.name));
  return stops.flatMap((stop, index) => {
    const cover = GALLERY_COVERS[stop.id];
    const no = catalogueNo(index);
    if (!cover) {
      console.warn(`[recipe gallery] stop "${stop.id}" has no cover in gallery-data.ts; it is not on the wall.`);
      return [];
    }
    const recipe = recipes.find((r) => r.data.stop.id === stop.id);
    return [{ stop, recipe, cover, no }];
  });
}

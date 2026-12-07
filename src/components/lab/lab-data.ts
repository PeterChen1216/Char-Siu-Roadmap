/**
 * Recipe Lab · Table 13 (/lab/): the game's data vocabulary.
 *
 * - The five fields and their enum slugs (fixed by the team's design doc, 匹配算法 /
 *   账单与 URL 分享). Slugs are what the URL, the form and the recipe YAML use, so they
 *   never change; a renamed slug goes into V1_ALIASES in lab-url.ts instead.
 * - Option metadata: an English label (the accessible name) and, only where the design
 *   doc gives a term that is not marked 待查 (to be checked), a Chinese label with its lang.
 *   The doc's terms for shoulder, tenderloin and hang-roast, and the Vietnamese name for
 *   annatto oil, are still to be checked, so they are left out on purpose. Longer
 *   user-facing copy lives in lab-copy.ts.
 * - The shape of a recipe's `lab:` block and buildLabStops(), which joins the stops and
 *   recipes collections into the list the game plays against (LabStopRecord, server side),
 *   and toClientStop(), which trims a record to what the island reads (LabStop).
 *
 * This module is pure and imports nothing from Astro, so it is safe in the React island,
 * in src/content.config.ts and in the node tests (tests/lab.test.mjs). The Astro loader
 * that feeds it, getLabStops(), is in lab-stops.ts and is server-only: `astro:content`
 * throws when a client bundle imports it.
 */

// ---------------------------------------------------------------------------
// Fields and enums
// ---------------------------------------------------------------------------

/** The five lines of the order slip, in question order (line 1 = cut). */
export const LAB_FIELDS = ['cut', 'red', 'marinate', 'method', 'glaze'] as const;
export type LabField = (typeof LAB_FIELDS)[number];

export const CUTS = ['collar', 'belly', 'shoulder', 'tenderloin'] as const;
export const REDS = ['nanru', 'hongqu', 'colouring', 'annatto', 'soy'] as const;
export const MARINATES = ['0h', '1h', '4h', 'overnight', '24h', '48h'] as const;
export const METHODS = ['hang-roast', 'oven-roast', 'simmer', 'braise', 'pan-fry', 'bake', 'assemble'] as const;
export const GLAZES = ['none', 'light', 'glossy', 'charred'] as const;

/** Every field's allowed values, in display order. */
export const LAB_ENUMS = {
  cut: CUTS,
  red: REDS,
  marinate: MARINATES,
  method: METHODS,
  glaze: GLAZES,
} as const;

export type Cut = (typeof CUTS)[number];
export type Red = (typeof REDS)[number];
export type Marinate = (typeof MARINATES)[number];
export type Method = (typeof METHODS)[number];
export type Glaze = (typeof GLAZES)[number];
export type LabValue<F extends LabField = LabField> = (typeof LAB_ENUMS)[F][number];

/** Written in a recipe's lab block for a field the recipe does not settle. Never matches. */
export const UNKNOWN = 'unknown';
export type Unknown = typeof UNKNOWN;

/** Line 5 starts at "no glaze", which is already a valid answer (spec: 每一步的状态). */
export const DEFAULT_GLAZE: Glaze = 'none';

/** A player's answers. Lines not written yet are absent. */
export type LabAnswers = { [F in LabField]?: LabValue<F> };
/** All five lines written. */
export type CompleteLabAnswers = { [F in LabField]: LabValue<F> };

/** Is `value` one of the slugs of `field`? */
export function isLabValue<F extends LabField>(field: F, value: unknown): value is LabValue<F> {
  return typeof value === 'string' && (LAB_ENUMS[field] as readonly string[]).includes(value);
}

/** True when all five lines hold valid values. */
export function isComplete(answers: LabAnswers): answers is CompleteLabAnswers {
  return LAB_FIELDS.every((field) => isLabValue(field, answers[field]));
}

/** Line number (1–5) of a field. */
export function lineOf(field: LabField): number {
  return LAB_FIELDS.indexOf(field) + 1;
}

// ---------------------------------------------------------------------------
// Option metadata
// ---------------------------------------------------------------------------

/** A term in another language. `lang` picks the :lang() font and the screen-reader voice. */
export interface LabTerm {
  text: string;
  lang: 'zh-HK';
}

export interface LabOption<F extends LabField = LabField> {
  field: F;
  slug: LabValue<F>;
  /** English label; use it as the control's accessible name. */
  label: string;
  /**
   * A short English word (≤ 12 characters) for tight spots: the handwritten order slip and
   * the phone's slip strip, and the visible text of a marinate Step pill (StepPills shows it
   * instead of the label for marinate only). Never the accessible name: that is `label`.
   */
  short?: string;
  /** Cantonese term from the design doc. Absent where the doc still has it to check; never fill one in. */
  zh?: LabTerm;
}

const zh = (text: string): LabTerm => ({ text, lang: 'zh-HK' });

/**
 * Card / pill / meter options for each line, in display order.
 * English labels are plain descriptions; the design doc's English card text for `shoulder`
 * is "lower shoulder", but the recipes say "pork shoulder" / "pork butt", so the label says
 * "Pork shoulder" to stay true to the data it matches.
 */
export const LAB_OPTIONS: { [F in LabField]: readonly LabOption<F>[] } = {
  cut: [
    { field: 'cut', slug: 'collar', label: 'Pork collar', short: 'collar', zh: zh('梅頭') },
    { field: 'cut', slug: 'belly', label: 'Pork belly', short: 'belly', zh: zh('五花腩') },
    { field: 'cut', slug: 'shoulder', label: 'Pork shoulder', short: 'shoulder' }, // Cantonese term still to be checked
    { field: 'cut', slug: 'tenderloin', label: 'Pork tenderloin', short: 'tenderloin' }, // Cantonese term still to be checked
  ],
  red: [
    { field: 'red', slug: 'nanru', label: 'Red fermented bean curd', short: 'bean curd', zh: zh('南乳') },
    { field: 'red', slug: 'hongqu', label: 'Red yeast rice', short: 'red yeast', zh: zh('紅麴') },
    { field: 'red', slug: 'colouring', label: 'Red food colouring', short: 'colouring', zh: zh('色素') },
    // 胭脂樹籽油 is the doc's Chinese term; only the Vietnamese name is still to be checked.
    { field: 'red', slug: 'annatto', label: 'Annatto oil', short: 'annatto', zh: zh('胭脂樹籽油') },
    { field: 'red', slug: 'soy', label: 'No red, just soy sauce', short: 'soy only', zh: zh('唔要紅，淨豉油') },
  ],
  marinate: [
    { field: 'marinate', slug: '0h', label: 'No marinating, cook right away', short: '0 h', zh: zh('即做') },
    { field: 'marinate', slug: '1h', label: '1 hour', short: '1 h' },
    { field: 'marinate', slug: '4h', label: '4 hours', short: '4 h' },
    { field: 'marinate', slug: 'overnight', label: 'Overnight', zh: zh('過夜') },
    { field: 'marinate', slug: '24h', label: '24 hours', short: '24 h' },
    { field: 'marinate', slug: '48h', label: '48 hours', short: '48 h' },
  ],
  method: [
    { field: 'method', slug: 'hang-roast', label: 'Hang-roast', short: 'hang-roast' }, // 掛爐燒 is 待查 in the design doc: English only until checked
    { field: 'method', slug: 'oven-roast', label: 'Oven-roast', short: 'oven', zh: zh('焗爐燒') },
    { field: 'method', slug: 'simmer', label: 'Simmer in soy sauce', short: 'simmer', zh: zh('豉油煮') },
    { field: 'method', slug: 'braise', label: 'Braise', short: 'braise', zh: zh('炆') },
    { field: 'method', slug: 'pan-fry', label: 'Pan-fry', short: 'pan-fry', zh: zh('煎') },
    { field: 'method', slug: 'bake', label: 'Bake into buns', short: 'buns', zh: zh('焗包') },
    { field: 'method', slug: 'assemble', label: 'Buy roast meat and plate it on rice', short: 'bought in', zh: zh('買燒味砌飯') },
  ],
  glaze: [
    { field: 'glaze', slug: 'none', label: 'No glaze', short: 'no glaze', zh: zh('唔掃') },
    { field: 'glaze', slug: 'light', label: 'One thin coat', short: 'thin coat', zh: zh('薄薄一層') },
    { field: 'glaze', slug: 'glossy', label: 'Two coats', short: 'two coats', zh: zh('掃兩層') },
    { field: 'glaze', slug: 'charred', label: 'Charred edges', short: 'charred', zh: zh('燶邊') },
  ],
};

/** Short English name of each line ("Line 1 of 5: Which cut?" is copy, in lab-copy.ts). */
export const LAB_FIELD_LABELS: Record<LabField, string> = {
  cut: 'Cut',
  red: 'Red colour',
  marinate: 'Marinating time',
  method: 'Cooking method',
  glaze: 'Glaze',
};

/** Metadata for one answer. */
export function optionFor<F extends LabField>(field: F, slug: LabValue<F>): LabOption<F> {
  const option = (LAB_OPTIONS[field] as readonly LabOption<F>[]).find((o) => o.slug === slug);
  if (!option) throw new Error(`lab-data: no option ${field}=${String(slug)}`);
  return option;
}

// ---------------------------------------------------------------------------
// A recipe's lab block
// ---------------------------------------------------------------------------

/**
 * One field of a recipe, after normalising: the values the recipe supports (any of them
 * counts as a match) or 'unknown' (never counts), and the recipe text that justifies it.
 */
export interface LabFieldData<F extends LabField = LabField> {
  accepts: readonly LabValue<F>[] | Unknown;
  why?: string;
}
export type LabBlock = { [F in LabField]: LabFieldData<F> };

/**
 * A field as written in YAML: either the bare word `unknown`, or
 * `{ accepts: [slug, ...] | unknown, why: "..." }`. See the schema in src/content.config.ts.
 */
export type LabFieldInput<F extends LabField = LabField> =
  | Unknown
  | { accepts: readonly LabValue<F>[] | Unknown; why?: string };
export type LabBlockInput = { [F in LabField]: LabFieldInput<F> };

/** Turn a YAML lab block into a LabBlock (bare `unknown` becomes `{ accepts: 'unknown' }`). */
export function normaliseLab(input: LabBlockInput): LabBlock {
  const field = <F extends LabField>(value: LabFieldInput<F>): LabFieldData<F> =>
    value === UNKNOWN ? { accepts: UNKNOWN } : { accepts: value.accepts, why: value.why };
  return {
    cut: field(input.cut),
    red: field(input.red),
    marinate: field(input.marinate),
    method: field(input.method),
    glaze: field(input.glaze),
  };
}

/** The values a field accepts, or [] when it is unknown. */
export function acceptedValues<F extends LabField>(data: LabFieldData<F>): readonly LabValue<F>[] {
  return data.accepts === UNKNOWN ? [] : data.accepts;
}

// ---------------------------------------------------------------------------
// Stops the game plays against
// ---------------------------------------------------------------------------

/**
 * A stop with a lab recipe, as the game (the React island) sees it: only the fields the
 * island reads. Plain JSON, so it can be an island prop; getLabStops() returns this shape.
 * Its `lab` fields carry `accepts` only: the `why` strings stay on the server (LabStopRecord).
 */
export interface LabStop {
  /** Stop id ("hawaii"). */
  id: string;
  /** The stop's `order` (route order; ties between stops go to the lower one). */
  order: number;
  /** Catalogue number by route position, as in the recipe gallery: "00" (Guangdong) … "08". */
  no: string;
  /** "Hawaiʻi" */
  region: string;
  /**
   * The stop's local name from its YAML: only what lab-copy's dish() reads, its fallback dish
   * name for a stop that has no DISHES entry yet ("the region plus the stop's localName").
   */
  localName: { script: string; latin?: string };
  /** /recipes/<recipeId>/ (base-aware when built through getLabStops). */
  recipeHref: string;
  lab: LabBlock;
}

/**
 * The full join of a stop and its lab recipe, for the server and the node tests. Never pass
 * it to the island as is: toClientStop() trims it to a LabStop.
 */
export interface LabStopRecord extends LabStop {
  /** The stop's local name: the typed keys of its YAML `localName` (not `nameLink`). */
  localName: { script: string; latin?: string; language: string };
  /** Recipe id ("hawaii", "original-char-siu"). */
  recipeId: string;
  /** Recipe title from its YAML ("Hawaiʻi Char Siu Manapua (steamed or baked)"). */
  recipeName: string;
  /** /stops/<id>/ (base-aware when built through getLabStops). */
  storyHref: string;
}

/** The parts of a stops-collection entry that buildLabStops reads. */
export interface StopEntryLike {
  id: string;
  data: { order: number; region: string; localName: { script: string; latin?: string; language: string } };
}

/** The parts of a recipes-collection entry that buildLabStops reads. */
export interface RecipeEntryLike {
  id: string;
  data: { stop: { id: string }; name: string; lab?: LabBlockInput };
}

/** Two-digit catalogue number from a position in route order (same rule as the gallery). */
export function catalogueNumber(index: number): string {
  return String(index).padStart(2, '0');
}

/**
 * Join stops and recipes into the game's stop list, sorted by route order.
 * - `no` is the stop's position among ALL stops (so it matches the gallery's NO. 00–08,
 *   even if a stop has no lab recipe yet).
 * - Only stops whose recipe has a `lab:` block are included.
 * - If two recipes of one stop have lab blocks, the first by recipe id is used.
 * `href` lets the Astro loader apply the site base (withBase); tests leave it as is.
 * The result is the full record (with every `why`); hand the island toClientStop() copies.
 */
export function buildLabStops(
  stops: readonly StopEntryLike[],
  recipes: readonly RecipeEntryLike[],
  href: (path: string) => string = (path) => path,
): LabStopRecord[] {
  const ordered = [...stops].sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
  const labRecipes = [...recipes]
    .filter((recipe) => recipe.data.lab)
    .sort((a, b) => a.id.localeCompare(b.id));

  return ordered.flatMap((stop, index): LabStopRecord[] => {
    const recipe = labRecipes.find((r) => r.data.stop.id === stop.id);
    if (!recipe?.data.lab) return [];
    const { script, latin, language } = stop.data.localName;
    return [
      {
        id: stop.id,
        order: stop.data.order,
        no: catalogueNumber(index),
        region: stop.data.region,
        // Only the typed keys: the YAML object also holds `nameLink`, a sentence nobody here reads.
        localName: latin === undefined ? { script, language } : { script, latin, language },
        recipeId: recipe.id,
        recipeName: recipe.data.name,
        recipeHref: href(`/recipes/${recipe.id}/`),
        storyHref: href(`/stops/${stop.id}/`),
        lab: normaliseLab(recipe.data.lab),
      },
    ];
  });
}

/**
 * The island's copy of a stop: id, order, no, region, the localName
 * keys dish() reads, recipeHref, and each lab field's `accepts`. The `why` strings, recipe id
 * and name, story link and localName.language stay on the server, out of the page's
 * astro-island props. Takes a LabStopRecord or a LabStop; applying it twice changes nothing.
 */
export function toClientStop(stop: LabStop): LabStop {
  const field = <F extends LabField>(data: LabFieldData<F>): LabFieldData<F> => ({ accepts: data.accepts });
  const { script, latin } = stop.localName;
  return {
    id: stop.id,
    order: stop.order,
    no: stop.no,
    region: stop.region,
    localName: latin === undefined ? { script } : { script, latin },
    recipeHref: stop.recipeHref,
    lab: {
      cut: field(stop.lab.cut),
      red: field(stop.lab.red),
      marinate: field(stop.lab.marinate),
      method: field(stop.lab.method),
      glaze: field(stop.lab.glaze),
    },
  };
}

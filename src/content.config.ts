import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { LAB_ENUMS } from './components/lab/lab-data.ts';

/**
 * One YAML file per roadmap stop in src/content/stops/.
 * The file name is the stop id (e.g. hawaii.yaml -> "hawaii").
 * Files starting with "_" (like _template.yaml) are ignored.
 */

const source = z.object({
  id: z.string(), // short key that timeline entries cite, e.g. "pbs-manapua"
  title: z.string(),
  url: z.url().optional(),
  type: z.string().optional(), // "video", "article", "academic", ...
  note: z.string().optional(), // why we chose it
});

const stops = defineCollection({
  loader: glob({ pattern: '**/[^_]*.yaml', base: './src/content/stops' }),
  schema: z
    .object({
      // Position in the roadmap (origin = 0). Controls list and timeline order.
      order: z.number().int(),
      // Research progress. "todo" stops show on the map but not as full stories.
      status: z.enum(['todo', 'draft', 'review', 'final']),

      region: z.string(), // "Hawaiʻi"
      title: z.string(), // "From Char Siu Bao to Manapua"
      coords: z.object({ lat: z.number(), lng: z.number() }),

      // How the dish travelled here (the two routes in our proposal).
      route: z.enum(['origin', 'migration', 'media']),

      // What it is called here. `script` is the local writing, `latin` a romanization.
      localName: z.object({
        script: z.string(),
        latin: z.string().optional(),
        language: z.string(),
        // Does the name still connect to "char siu"? Short explanation.
        nameLink: z.string().optional(),
      }),

      era: z.string().optional(), // "Late 1800s" — free text, avoid fake precision
      carriers: z.string().optional(), // who brought it here
      migrationWave: z.string().optional(), // event / wave that carried it
      summary: z.string(),

      timeline: z
        .array(
          z.object({
            period: z.string(),
            heading: z.string(),
            body: z.string(),
            sources: z.array(z.string()).default([]), // ids from `sources`
          }),
        )
        .default([]),

      // "How does it compare with Cantonese char siu?"
      comparison: z
        .object({
          reference: z.string(), // column title for the original
          local: z.string(), // column title for this stop's version
          rows: z.array(z.object({ feature: z.string(), reference: z.string(), local: z.string() })),
          note: z.string().optional(),
        })
        .optional(),

      // Ingredients swapped by locals: from -> to.
      swaps: z.array(z.object({ from: z.string(), to: z.string(), why: z.string().optional() })).default([]),

      media: z
        .object({
          // Put files in public/media/<stop-id>/ and reference as "/media/<stop-id>/file.jpg".
          image: z
            .object({
              src: z.string(),
              alt: z.string(),
              credit: z.string().optional(),
              portrait: z.boolean().optional(),
              size: z.enum(['small', 'medium', 'large']).optional(),
            })
            .optional(),
          // `source` is the channel that made the video, credited under the player.
          video: z
            .object({ url: z.string(), caption: z.string().optional(), source: z.string().optional() })
            .optional(),
        })
        .default({}),

      sources: z.array(source).default([]),
      todo: z.array(z.string()).default([]), // open research questions, shown only in dev
    })
    .superRefine((stop, ctx) => {
      // A repeated source id, or a timeline citation that matches no source, would silently drop the
      // reference number from the page, so either one fails the build instead.
      const ids = new Set<string>();
      (stop.sources ?? []).forEach(({ id }, i) => {
        if (ids.has(id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['sources', i, 'id'],
            message: `Duplicate source id "${id}": give each source its own id`,
          });
        }
        ids.add(id);
      });
      (stop.timeline ?? []).forEach((entry, i) => {
        (entry.sources ?? []).forEach((id, j) => {
          if (ids.has(id)) return;
          ctx.addIssue({
            code: 'custom',
            path: ['timeline', i, 'sources', j],
            message: `Unknown source id "${id}": add it to this stop's sources or fix the spelling`,
          });
        });
      });
    }),
});

/**
 * Recipe Lab (/lab/) answers for one field of a recipe. Either the bare word `unknown`,
 * or { accepts: [slug, ...] | unknown, why: "the recipe text that justifies it" }.
 * Any value in `accepts` counts as a match; `unknown` never does. Slugs come from
 * src/components/lab/lab-data.ts. Write each field on one line in this flow style,
 * because tests/lab.test.mjs reads these blocks without a YAML library:
 *   cut: { accepts: [collar], why: "Pork collar (梅頭)" }
 * Comment lines (#) inside the block are fine.
 *
 * What goes in `accepts` (one rule for all five fields; only the recipe's own text counts,
 * never general knowledge):
 * - The recipe's main choice.
 * - Every alternative the text offers in its place ("or", "instead", "also works", "another
 *   option", "skip it"), also when it names one of the recipe's cited sources.
 * - NOT an extra the text marks optional, added on top of the main choice (optional colouring,
 *   an optional broiler or high-heat finish): the recipe is the same dish without it. This is
 *   the team's call for Hong Kong's optional colouring, applied to every stop. When an optional
 *   extra is the only thing that would settle a field, the field is `unknown`.
 * - NOT what a different recipe does ("the 1959 recipe also allows …") or a source disagreement
 *   the text has already settled ("… so we use overnight").
 * - A stated time maps to an option only when it is that option: "at least 2 / 6 hours" stays
 *   with the option the text prefers ("or better overnight"). Charred only where the text says
 *   charred. No marinating step at all is 0h.
 */
const labField = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([
    z.literal('unknown'),
    z.strictObject({
      accepts: z.union([
        z.literal('unknown'),
        z
          .array(z.enum(values))
          .min(1)
          .refine((list) => new Set(list).size === list.length, 'accepts lists a value twice'),
      ]),
      why: z.string().min(1),
    }),
  ]);

const lab = z.strictObject({
  cut: labField(LAB_ENUMS.cut),
  red: labField(LAB_ENUMS.red),
  marinate: labField(LAB_ENUMS.marinate),
  method: labField(LAB_ENUMS.method),
  glaze: labField(LAB_ENUMS.glaze),
});

const recipes = defineCollection({
  loader: glob({ pattern: '**/[^_]*.yaml', base: './src/content/recipes' }),
  schema: z.object({
    stop: reference('stops'),
    name: z.string(),
    localName: z.string().optional(),
    interactiveGame: z.string().optional(),
    serves: z.string().optional(),
    // Photo shown in the recipe header. Files go in public/media/recipes/<recipe-id>.jpg
    // (about 2000px wide). Only photos we may use: the credit (photographer, licence, where
    // it was taken) is required and is also listed on the About page.
    image: z
      .object({
        src: z.string(),
        alt: z.string(),
        credit: z.string(),
      })
      .optional(),
    ingredients: z.array(
      z.object({
        item: z.string(),
        amount: z.string().optional(),
        // Mark ingredients that differ from the Cantonese original.
        changed: z.boolean().default(false),
        note: z.string().optional(),
      }),
    ),
    steps: z.array(z.object({ text: z.string(), changed: z.boolean().default(false) })),
    // Where the recipe came from (cookbook, family, restaurant, website).
    origin: z.object({ title: z.string(), url: z.url().optional(), note: z.string().optional() }),
    // Recipe Lab answers (see `lab` above). Optional: a recipe without it is not in the game.
    lab: lab.optional(),
  }),
});

/**
 * Translations of the stop and recipe text, one YAML file per entry and language:
 * src/content/i18n/<locale>/stops/<id>.yaml and src/content/i18n/<locale>/recipes/<id>.yaml
 * (entry id "yue/stops/hawaii"). Each file repeats only the fields it translates, in the same shape
 * as the English entry; lists are matched item by item (the 2nd timeline entry translates the 2nd).
 * Ids, sources, coordinates, URLs and lab blocks stay in the English file. localize() in
 * src/components/stop/stops.ts lays a translation over the English data; what it leaves out stays English.
 */
const translations = defineCollection({
  loader: glob({ pattern: '**/[^_]*.yaml', base: './src/content/i18n' }),
  schema: z.record(z.string(), z.unknown()),
});

export const collections = { stops, recipes, translations };

import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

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
  schema: z.object({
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
        image: z.object({ src: z.string(), alt: z.string(), credit: z.string() }).optional(),
        video: z.object({ url: z.string(), caption: z.string().optional() }).optional(),
      })
      .default({}),

    sources: z.array(source).default([]),
    todo: z.array(z.string()).default([]), // open research questions, shown only in dev
  }),
});

const recipes = defineCollection({
  loader: glob({ pattern: '**/[^_]*.yaml', base: './src/content/recipes' }),
  schema: z.object({
    stop: reference('stops'),
    name: z.string(),
    localName: z.string().optional(),
    interactiveGame: z.string().optional(),
    serves: z.string().optional(),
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
  }),
});

export const collections = { stops, recipes };

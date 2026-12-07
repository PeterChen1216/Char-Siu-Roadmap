# Char Siu Atlas 叉燒地圖

How a single Cantonese dish became a family of dishes around the world: an interactive
roadmap, embedded videos by other creators, and a recipe gallery.
INFO 358 Final Food Media Project, by Peter Chen, Dongjun Ma, and Oscar Chao.

- Proposal: [docs/proposal.md](docs/proposal.md)
- Planning doc: [docs/Final Food Media Project.pdf](docs/Final%20Food%20Media%20Project.pdf)

## Stack

[Astro 7](https://astro.build) static site with two React islands (the globe map and the Recipe Lab),
content in YAML, deployed on Vercel. The map is a draggable globe drawn with d3-geo from Natural Earth
coastlines (world-atlas). Its first frame is rendered at build time, so the pins and the stop list work
as plain links without JavaScript. No map tiles, no trackers.

## Design

The UI follows the team's [Figma file](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T)
("cream paper + tram green", red kept for char siu: museum-exhibit cards, paper-cut 窗花 ornaments, Hong Kong old-school signs).

- [docs/design-system.md](docs/design-system.md): tokens, type, fonts, components and the rules
  (colours only through `src/styles/tokens.css`, `lang` attributes on every non-English run).
- Languages: English, 简体中文 (`/zh-hans/`) and 粵語 (`/yue/`). The translations are not finished, so the
  public build is English only and the other two show as "Coming soon". The `ENABLED_LOCALES` env
  variable sets this (`en`, `en,zh-hans,yue` or `all`): unset, `npm run dev` has all three and
  `npm run build` English only. Set it in Vercel → Settings → Environment Variables to publish them.
- Evidence stamps: Documented and Reported are hidden until their sources are re-checked
  ([docs/source-check.md](docs/source-check.md)); the switch is `src/lib/evidence.ts`.

## Pages

| URL | What it is | Built from |
|---|---|---|
| `/` | Home: hero, the exhibit wall, Stop 00, three waves, media layer, map hand-off | `src/components/home/`, stops |
| `/map/` | Interactive map: a draggable globe with pins, routes, stop cards and a synced stop list | stops |
| `/stops/` | Every stop as a catalogue card | stops |
| `/stops/<id>/` | One stop: name, story timeline, comparison, kitchen swaps, recipes, sources | one stop YAML |
| `/names/` | Name board: the local names of char siu | stops (`localName`) |
| `/recipes/` | Recipe gallery | recipes |
| `/recipes/<id>/` | One recipe (the footer's "How to make your Char Siu" is `/recipes/original-char-siu/`) | one recipe YAML |
| `/lab/` | Recipe Lab · Table 13: order char siu at a cha chaan teng; the bill names the stop whose char siu you made | `src/components/lab/`, recipes, stops |
| `/about/` | Creator team, sources & credits, corrections | stops, recipes |
| `/404` | Not-found page (Vercel serves `404.html`) | |

## Run it locally

Needs Node.js 22.23.4 or newer on the 22 line, or 23.6 and up (`package.json` engines: `^22.23.4 || >=23.6.0`, Astro 7's floor; `npm test` relies on Node stripping TypeScript types by default). `.nvmrc` pins 24.

```bash
npm install
npm run dev      # http://localhost:4321 — also shows each stop's research to-do list
npm run build    # type-checks the content, then builds into dist/
npm run check    # type-check only (astro check)
npm test         # node --test, tests/*.test.mjs
npm run preview  # serve the built dist/ locally
```

One test reads the built `dist/lab/index.html` and is skipped when there is no build, so run
`npm run build` before `npm test`.

## Where things live

```
src/
  content.config.ts        # schema for stops and recipes (what fields exist, which are required)
  content/stops/*.yaml     # one file per roadmap stop  ← most of our work goes here
  content/recipes/*.yaml   # recipe gallery entries, each linked to a stop
  components/map/          # interactive globe (AtlasGlobe.astro + GlobeMap.tsx React island; globe-geo.ts, globe-place.ts)
  components/lab/          # Recipe Lab (RecipeLab.tsx React island; notes in contracts.md)
  components/tram/         # Ding Ding tram art: the home street, roll sign and depot band
  components/recipe/gallery/  # the /recipes/ wall of hanging cookbook covers
  components/ui/           # shared design-system components (Button, Card, Badge, ...)
  components/{home,stop,recipe,site}/  # page sections, nav and footer
  lib/                     # site.ts: nav and footer links, withBase(); chrome-glyphs.ts: nav and footer font subsets
  styles/tokens.css        # design tokens from the Figma variables (the only file with hex colours)
  pages/                   # see the Pages table above
public/art/                # logo, ornaments, gallery covers and Recipe Lab art (SVG)
public/media/<stop-id>/    # images we have the right to use
public/og-image.png        # share image for link previews (set in Base.astro)
public/licenses.txt        # licence texts of the code and data that ship with the site
tests/                     # npm test (node --test): Recipe Lab, globe pin plates, recipe links, nav font subsets
docs/                      # proposal, planning doc and design-system.md
```

## Adding or editing a stop

1. Copy `src/content/stops/_template.yaml` to `src/content/stops/<stop-id>.yaml`
   (lowercase, e.g. `malaysia.yaml`). The file name becomes the URL: `/stops/malaysia/`.
2. Fill it in. Start with `status: todo`, move to `draft` → `review` → `final`.
3. Put open questions in `todo:`. They show on the page only in `npm run dev`.
4. `npm run build` will fail with a clear message if a required field is missing or a value is wrong.

Rules:
- Every timeline entry cites at least one `sources` id.
- Don't invent dates. Use free-text `era` / `period` ("Late 1800s") when we only know roughly.
- Link a source to the exact page you opened (a page-level URL for scans), and say in its `note` when it is a transcription rather than a scan.
- Images: only ones we took, or that are openly licensed. Always fill `credit`.
- Research PDFs, scans, and other people's photos go in `/_private/` (git-ignored, because the repo is public).

## Stop status

| Stop | File | Status |
|---|---|---|
| Guangdong (origin) | `guangdong.yaml` | todo |
| North America (Vancouver/Richmond, Seattle CID) | `north-america.yaml` | draft |
| Malaysia | `malaysia.yaml` | draft |
| Vietnam | `vietnam.yaml` | draft |
| Hawaiʻi | `hawaii.yaml` | draft |
| Japan | `japan.yaml` | draft |
| Philippines | `philippines.yaml` | draft |
| Taiwan | `taiwan.yaml` | draft |
| Hong Kong | `hong-kong.yaml` | draft |

Each stop's open questions are in its `todo:` list (shown on the page in `npm run dev`).

## Deploy

Import the repo in Vercel. It detects Astro automatically (build `npm run build`, output `dist`).
Environment variables, if any, are listed in `.env.example`.

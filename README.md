# Char Siu Atlas 叉燒

How a single Cantonese dish became a family of dishes around the world: an interactive
roadmap, short videos, and a recipe gallery.
INFO 358 Final Food Media Project, by Peter Chen, Dongjun Ma, and Oscar Chao.

- Proposal: [docs/proposal.md](docs/proposal.md)
- Planning doc: [docs/Final Food Media Project.pdf](docs/Final%20Food%20Media%20Project.pdf)

## Stack

[Astro 7](https://astro.build) static site + a React island for the interactive map, content in YAML,
deployed on Vercel. The map is an SVG drawn at build time with d3-geo from Natural Earth coastlines
(world-atlas); no map tiles, no trackers, and it works as plain links without JavaScript.

## Design

The UI follows the team's [Figma file](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T)
("cream paper + olive": museum-exhibit cards, paper-cut 窗花 ornaments, Hong Kong old-school signs).

- [docs/design-system.md](docs/design-system.md): tokens, type, fonts, components and the rules
  (colours only through `src/styles/tokens.css`, `lang` attributes on every non-English run).
- English only for now; 简体中文 and 粵語 show as "Coming soon" in the language switcher.

## Pages

| URL | What it is | Built from |
|---|---|---|
| `/` | Home: hero, the exhibit wall, Stop 00, three waves, media layer, map hand-off | `src/components/home/`, stops |
| `/map/` | Interactive map: pins, routes, stop cards and a synced stop list | stops |
| `/stops/` | Every stop as a catalogue card | stops |
| `/stops/<id>/` | One stop: name, story timeline, comparison, kitchen swaps, recipes, sources | one stop YAML |
| `/names/` | Name board: the local names of char siu | stops (`localName`) |
| `/recipes/` | Recipe gallery | recipes |
| `/recipes/<id>/` | One recipe (the nav's "How to make your Char Siu" is `/recipes/original-char-siu/`) | one recipe YAML |
| `/about/` | Creator team, sources & credits, corrections | stops, recipes |
| `/404` | Not-found page (Vercel serves `404.html`) | |

## Run it locally

Needs Node.js 22.12 or newer (`.nvmrc` pins 24).

```bash
npm install
npm run dev      # http://localhost:4321 — also shows each stop's research to-do list
npm run build    # type-checks the content, then builds into dist/
```

## Where things live

```
src/
  content.config.ts        # schema for stops and recipes (what fields exist, which are required)
  content/stops/*.yaml     # one file per roadmap stop  ← most of our work goes here
  content/recipes/*.yaml   # recipe gallery entries, each linked to a stop
  components/map/          # interactive map (AtlasMap.astro + MapCards.tsx React island)
  components/ui/           # shared design-system components (Button, Card, Badge, ...)
  components/{home,stop,recipe,site}/  # page sections, nav and footer
  styles/tokens.css        # design tokens from the Figma variables (the only file with hex colours)
  pages/                   # see the Pages table above
public/media/<stop-id>/    # images we have the right to use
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
- Images: only ones we took, or that are openly licensed. Always fill `credit`.
- Research PDFs, scans, and other people's photos go in `/_private/` (git-ignored, because the repo is public).

## Stop status

| Stop | File | Status |
|---|---|---|
| Guangdong (origin) | `guangdong.yaml` | todo |
| North America (Vancouver/Richmond, Seattle CID, Panda Express) | `north-america.yaml` | draft |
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

# Char Siu Atlas 叉燒

How a single Cantonese dish became a family of dishes around the world: an interactive
roadmap, short videos, and a recipe gallery.
INFO 358 Final Food Media Project, by Peter Chen, Dongjun Ma, and Oscar Chao.

- Proposal: [docs/proposal.md](docs/proposal.md)
- Planning doc: [docs/Final Food Media Project.pdf](docs/Final%20Food%20Media%20Project.pdf)

## Stack

[Astro 7](https://astro.build) static site + React islands (the Leaflet map), content in YAML,
deployed on Vercel.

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
  components/RoadMap.tsx   # interactive map (React + Leaflet)
  pages/                   # index (map + stops), stops/[id], recipes/, recipes/[id]
public/media/<stop-id>/    # images we have the right to use
docs/                      # proposal and planning doc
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

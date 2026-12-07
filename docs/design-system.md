# Char Siu Atlas design system

The site follows the new Figma design: cream paper and Hong Kong street green, set up like a
museum exhibition, with paper-cut window flowers (窗花), a Ding Ding tram street and some old
Hong Kong touches. Red is kept for the char siu itself. This page
covers what you need to build a page that matches it. Your stop and recipe YAML stays as it
is. These components only control how that content looks.

**Figma file:** [Char Siu Atlas](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T)

| Page | What is there |
|---|---|
| [Library](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=37-87) | Foundations (colours, type, spacing, effects) and every component |
| [Home](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=41-2) | The home page frame (1440 wide) |
| [Logo](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=60-2992) | Seal mark, horizontal lockup, app icon |
| [Visual direction](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=5-38) | Mood and references |
| [07 Recipe gallery](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=162-320) | The nine cookbook covers, the back card, fairy-light parts, desktop and phone walls, flip storyboard and interaction notes |

## Rules

1. **No raw hex in components.** Use the `--color-*` tokens. `src/styles/tokens.css` is the
   only file that holds hex values. If a colour you need is missing, add it in Figma first.
2. **Text colours:** body text uses `--color-text-primary`, headings use `--color-text-heading`
   and links use `--color-text-link` (underlined). Title links keep the title's colour: underlined
   on the home exhibit and media cards and the About source groups, underlined on hover only as a
   `card__link` (see `Card`). Use `--color-text-accent-large` (olive 500) only for text 24px or
   larger, or 19px bold. Body, secondary, heading and link text all meet WCAG AAA (7:1) on the
   page and on cards (see Palette below).
3. **Sage is only for decoration** (`--color-bg-decor`, sage window flowers). Never put text on it.
4. **Red is for char siu.** `--color-food-*` is for char siu illustrations and `--color-neon-*`
   is for neon signs. The one red outside them is `--color-accent-lacquer`: the map routes and
   the underline under the current nav link. Never use it for body text.
5. **Mark every non-English run with `lang`:** `lang="zh-HK"` for Cantonese and Traditional,
   `lang="zh-Hans"` for Simplified, `lang="ja"` for kana and `lang="th"` for Thai. Fonts switch
   automatically through `:lang()`. For example, `<span lang="zh-HK">叉燒</span>` gets Chiron Sung HK
   in a heading and Noto Sans HK in body text.
6. **Layout:** desktop is 1440 wide with a 1200 content column. Wrap each section in `.wrap`, which
   gives 120px margins at 1440 and 16px gutters on phones. Pages must work down to 360px with no
   sideways scrolling, and columns stack on phones.
7. **Accessibility:** use semantic HTML. Keep the visible focus ring (`--focus-ring`). Images need
   `alt`, and decorative art uses `aria-hidden`. Anything interactive must work from the keyboard.
   Motion must respect `prefers-reduced-motion`, which global.css already handles for CSS transitions.
   Never put the individual transform properties (`translate`, `rotate`, `scale`) in the same rule
   as `transform`: the production CSS minifier (Lightning CSS) drops them, so the page looks right
   in `astro dev` and wrong after `npm run build`. Centre with `left` / margins, or put everything
   in `transform`.
8. **No trackers.** The YouTube player only loads after a click; the preview image is fetched from
   YouTube's image server unless `poster` is a local image or `false` (see `LiteYouTube`).
9. **English first.** `简` and `粵` show as "Coming soon". There are no zh routes yet.

## Tokens (`src/styles/tokens.css`)

### Palette: tram green and char siu red (2026-12-02)

The professor's feedback asked whether olive green suits the culture and whether the text
passes WebAIM contrast. The team changed the greens to the street green of Hong Kong's trams,
green minibuses and post boxes, kept the cream ground, and kept red for char siu: the food art
plus one accent. The green is our own pick, inspired by the trams, not an official colour.
The primitive names stayed the same (`--olive-*`, `--sage-*`) so Figma and code still match;
only the values changed. Code changed first; the Figma variables follow.

| Token | Before | Now |
|---|---|---|
| `--olive-500` | #637545 | #2a624a |
| `--olive-700` | #455230 | #194331 |
| `--olive-900` | #262e1a | #0f241b |
| `--sage-100` / `-200` / `-400` | #d6dcc4 / #cdd2bc / #9ba685 | #c9d9d0 / #b9cbc0 / #84ad97 |
| `--ink-600` | #555848 | #3f4742 |
| `--raised-extrude-on-cream` / `-on-olive` | #2e3720 / #2a331c | #122b21 / #0c1d16 |

Contrast on the page (cream 100): body 14.3:1, secondary 7.9:1, headings and links 9.2:1, all
AAA; white on the primary button 7.1:1; cream on the footer 10.2:1; large accent text 5.9:1
(AAA for large text). The map route is char siu
red on a solid cream casing (7.4:1 against the casing), so it stays visible with red-green
colour blindness. The art files in `public/art` were recoloured with the same one-to-one swap.
The tram art has its own fixed `--tram-*` colours, like the food colours, so it stays tram
green whatever the UI palette does.

Every name matches the Figma variable's web code syntax. For example, `color/bg/page` becomes
`--color-bg-page`.

| Family | Tokens |
|---|---|
| Primitives | `--cream-50/100/200`, `--sage-100/200/400`, `--olive-500/700/900`, `--ink-600/900`, `--white`, `--neon-yellow/pink/core`, `--food-char/lacquer/glaze/shine/fat`, `--food-raw` (#e3a196, raw lean pork), `--food-raw-edge` (#b5685b, raw pork outline and keylines), `--food-soy` (#6a4a2e, soy-only meat) |
| Background | `--color-bg-page` (cream 100), `-surface` (cards), `-inset` (insets, alt rows), `-selected` (sage 100), `-accent` (olive 500, primary button), `-inverse` (olive 700, footer and dark bands), `-decor` (sage, decoration only), `-night` (olive 900), `-white` |
| Text | `--color-text-primary`, `-secondary`, `-heading`, `-link`, `-accent-large`, `-on-accent`, `-on-inverse` |
| Border | `--color-border-subtle` (hairlines), `-default` (card outlines), `-strong` (inputs, outline buttons), `-inverse` (emphasis, focus), `-ink` (dashed stamp) |
| Map | `--color-map-water`, `-land`, `-coast`, `-route` (char siu red), `-route-hi` (hovered or selected route), `-route-casing` (solid cream under the route), `-pin` |
| Accent | `--color-accent-lacquer` (char siu red: map routes, current nav underline; not for body text) |
| Tram | `--tram-body`, `--tram-deep`, `--tram-extrude`, `--tram-window` (fixed, tram art only) |
| Neon / food | `--color-neon-yellow/pink/core`, `--color-food-char/lacquer/glaze/shine/fat/raw/raw-edge/soy` (food illustration only; the Recipe Lab kitchen's raw pork and soy meat use the last three) |
| Spacing | `--space-4/8/12/16/24/32/48/64/96/120` |
| Radius | `--radius-sm` (4), `--radius-md` (8), `--radius-lg` (12), `--radius-full` |
| Layout | `--content-max` (1200px), `--gutter` (16px to 120px), `--nav-height` (72px), `--section-gap` (64px to 96px) |
| Shadows (`box-shadow`) | `--shadow-popover`, `--shadow-mounted` (cards), `--shadow-object` (photos, tags, video posters), `--shadow-paper` |
| Shadows (`filter`) | `--drop-paper` (paper-cut shapes), `--glow-neon-yellow-filter`, `--glow-neon-pink-filter` |
| Text shadows | `--raised-on-cream`, `--raised-on-olive` (6px extrusion plus cast shadow), `-sm` versions for phones, `--glow-neon-yellow`, `--glow-neon-pink` |
| Motion | `--ease-out`, `--dur-fast` (120ms), `--dur-base` (200ms), `--dur-slow` (360ms); recipe gallery: `--dur-flip` (520ms), `--dur-crossfade` (150ms), `--dur-swing` (1.2s), `--dur-twinkle` (2.4s) |
| Fonts | `--font-serif`, `--font-sans`, `--font-mono`, `--font-wall`, `--font-yue-serif/sans/mono/wall`, `--font-hans-serif/sans/mono/wall`, `--font-ja-serif/sans/mono`, `--font-thai`, `--font-thai-serif`, `--font-neon`, `--font-neon-zh`, `--font-marker`, `--font-marker-zh`, `--font-film-zh`, `--font-film-en` |

### Type classes

These classes set font, size, line height, tracking and case. They do not set colour. Each one
reads the `--t-<name>-*` custom properties. Under `:lang(zh-HK)` and `:lang(zh-Hans)` those
properties switch to the yue/* and zh-Hans/* text styles. Big sizes shrink on phones with `clamp()`.

| Class | Figma style | Desktop |
|---|---|---|
| `.t-display` | EN/Display | Source Serif 4 Bold 72/80 |
| `.t-h1` | EN/H1 | Source Serif 4 Bold 48/56 |
| `.t-h2` | EN/H2 | Source Serif 4 SemiBold 32/40 |
| `.t-h3` | EN/H3 | Source Serif 4 SemiBold 22/30 |
| `.t-dict` | EN/Dictionary | Source Serif 4 Italic 20/28 |
| `.t-body` | EN/Body | Inter 17/28 |
| `.t-body-strong` | EN/Body strong | Inter SemiBold 17/28 |
| `.t-small` | EN/Small | Inter 15/24 |
| `.t-caption` | EN/Caption | Inter 13/20 |
| `.t-ui` | EN/UI label | Inter SemiBold 15/20 |
| `.t-mono-label` | Mono/Label | IBM Plex Mono Medium 12/16, uppercase, +8% |
| `.t-mono-caption` | Mono/Caption | IBM Plex Mono 13/20, +2% |
| `.t-wall-title` | EN/Wall title | Barlow Condensed ExtraBold 128/120, uppercase |
| `.t-wall-subtitle` | EN/Wall subtitle | Barlow Condensed SemiBold 32/36, uppercase, +4% |

`h1`, `h2` and `h3` already use the H1, H2 and H3 styles in the heading colour. If you set a
font family on an element that has no `.t-*` class, add a role class too: `.ff-serif`,
`.ff-sans`, `.ff-mono` or `.ff-wall`. That keeps Chinese runs inside it in the matching face.

### Fonts

Base.astro loads Google Fonts in six `<link>`s (seven on a page that passes `handGlyphs`), all
with `display=swap`, in this order: core, cjk, the three chrome subsets, wall, hand.

- **core** (render-blocking, about 15 KB of CSS): Source Serif 4 (with the `opsz` axis, so
  headings get the display optical size as in Figma), Inter, IBM Plex Mono 400/500/600 (600 is the
  Recipe Lab bill's table number and TOTAL row), Barlow Condensed, Playfair Display, Permanent Marker
- **cjk** (non-blocking): Chiron Sung HK 400–700, Noto Sans HK, Noto Serif HK 900, Noto
  Serif SC 400–700, Noto Sans SC, Noto Serif JP 600–700, Noto Sans JP, Noto Sans Thai, Noto Serif Thai 600 (Thai inside serif text), LXGW WenKai TC 700.
  The 400 serif weights and Noto Serif JP 600 are for the recipe gallery covers (叉燒 / 叉烧 dish lines, 日本).
- **hand** (non-blocking, only on a page that passes `handGlyphs` to Base): LXGW WenKai TC 700
  as a `text=` subset of exactly those glyphs. The cjk link then leaves that family out, so the
  page never pulls its ~115 unicode-range slices. The Recipe Lab passes every handwritten string
  (see "Recipe Lab" below); missing glyphs fall back to Noto Sans HK.
- `global.css` declares a metric-matched stand-in, `Source Serif 4 Fallback` (local Georgia /
  Georgia Bold with `size-adjust` 103 % / 86.5 % and Source Serif 4's ascent and descent), and
  tokens.css puts it second in `--font-serif`, so on every page a heading drawn before the webfont
  arrives wraps as it will after the swap. RecipeLab also asks for Permanent Marker (the slip's
  "13") and the pen's face when it hydrates at the door, so the seat never shows them in a
  fallback face.
- **wall** (non-blocking): Chiron Hei HK 700 as a `text=` subset of the glyphs listed in
  `WALL_ZH` in Base.astro (wall subtitles and the street-sign region names). Google's normal CSS
  for this family ends in a catch-all CJK face that cost 1 to 3 MB per page. If you add Chinese
  wall lettering, add the string to `WALL_ZH`; missing glyphs fall back to Noto Sans HK. Ask
  for one weight only (700). A weight range was found to make Google serve TrueType instead of
  WOFF2; on 2026-12-04 the `text=` requests with a weight range (the chrome subsets below, and
  this family) all came back as WOFF2, so that may no longer hold.
- **chrome** (non-blocking, three tiny requests): the Chinese glyphs the nav and footer show on
  every page (叉燒地圖 in Chiron Sung HK, 粵語 in Noto Sans HK, 简体中文 in Noto Sans SC; the table
  is `CHROME_SUBSETS` in `src/lib/chrome-glyphs.ts`). Each is the same family and axis range as
  in the cjk link plus `text=`, placed after the cjk link, so its one small WOFF2 face takes over
  just those characters and the page does not fetch a ~100 KB slice per glyph. Other characters
  still come from the full family, so nothing can go missing; `tests/chrome-glyphs.test.mjs`
  keeps the table in step with Nav, LanguageSwitcher and Footer. Measured on a production build
  on 2026-12-04, each load in a fresh Chrome profile (full-family slices of Chiron Sung HK /
  Noto Sans HK / Noto Sans SC, before → after): `/` 5 / 11 / 4 → 0–1 / 10–11 / 1, `/about/`
  5 / 25 / 7 → 0–1 / 25 / 5, `/stops/hawaii/` 7 / 4–6 / 4 → 3–4 / 1–2 / 0–1. Font bytes: `/`
  2481 → 1743 KB, `/about/` 2760 → 2183–2309 KB, `/stops/hawaii/` 1423–1573 → 638–753 KB; each
  subset file is 2–3.6 KB. The saving needs the small sheets to be applied no later than the
  ~282 KB cjk sheet. When the cjk sheet is applied first (6 of 20 loads with network logging on),
  the page fetches the slices as before, plus the three subset files (about 8 KB).

Loading them in one stylesheet would mean more than 1 MB of `@font-face` rules blocking every page.
`--font-neon` (Tilt Neon) is defined in tokens.css but not loaded: no page uses Latin neon lettering
(the Recipe Lab door sign is Chinese only and uses `--font-neon-zh`); add `family=Tilt+Neon` to the
core link if one does.

LXGW WenKai TC Light (300, Deco/Neon 中) is loaded on `/lab/` only, as a two-glyph `text=叉燒`
subset in that page's head slot, for the door's neon sign.

Not loaded yet:

- Noto Sans SC 900: needed for zh-Hans wall titles.
- Old Standard TT and Special Elite (Deco/Newsprint, Deco/Typewriter).

## Layout and site components

- `src/layouts/Base.astro` takes these props:
  - `title`
  - `description?`
  - `ogImage?` (default `/og-image.png`, the site share image) and `ogImageAlt?`: every page gets
    og:image with its type, width, height and alt, twitter:card `summary_large_image` and
    twitter:image; a page that passes its own `ogImage` should pass `ogImageAlt` too (the type,
    width and height tags are written for the default image only).
  - `noindex?`: omit the canonical and og:url; used by the 404 page.
  - `wrap?` (default `true`): set `wrap={false}` for pages built from full-bleed bands, then put
    `.wrap` on each band yourself.
  - `flushTop?`: removes the top padding of `<main>`.
  - `handGlyphs?`: every character the page sets in the handwriting face; Base loads LXGW WenKai
    TC 700 as a subset of exactly these (see Fonts).

  Use `<Fragment slot="head">` to add tags to `<head>`.
- `src/components/site/Nav.astro` is Nav/Global. It has six links: Map, Names, Recipes,
  Recipe Lab (`/lab/`), Immigrant stories, About (`/about/`). Changes made
  in code at Peter's request on 2026-12-02: Recipe Lab was added as an ordinary link; Stops left
  the top nav (the map and the name board are the two ways in; `/stops/` and the stop pages stay,
  and the footer keeps the link); About was added last so the team page is easy to find. On
  2026-12-04 "How to make your Char Siu" left the top nav at Peter's request, as it overlapped
  Recipe Lab; the footer keeps it. His Figma
  nav (62:1215) does not show these changes yet. On 2026-12-04 three labels were corrected in
  code: the nav's "Immigrant stories" (was "Immigrants Story") and the footer's "Creator team" and
  "Corrections" (were "Creator Team" and "Corrections Submission"); the Figma nav and footer still
  show the old wording. The nav marks the current page with
  `aria-current="page"` (Recipe Lab on `/lab/`, query strings included; never Recipes there;
  About on `/about/`). The link gap is 32px from 1366px up and eases to 16px
  at 1180px (the outer gaps drop to 24px in that range), so the row fits on one line from 1180px;
  below 1180px it collapses into a "Menu" button (CSS media query and the script's `matchMedia`
  both use 1180px). The links are in rem and the breakpoint in px, so with a larger browser text
  size (125 % and up) the desktop links wrap onto a second centred row and the bar grows, rather
  than pushing the language switch past the screen edge; at the default size nothing moves.
- `src/components/site/Footer.astro` is Nav/Footer (Peter's instance 62:1408). Explore lists Map,
  Stops, Name board, Recipes, Recipe Lab, How to make your Char Siu (Recipe Lab is not in the
  Figma footer yet). The About column reads Creator team, Sources & credits, Corrections; its
  links point to `/about/#team`, `/about/#sources` and `/about/#corrections`
  (`src/pages/about/index.astro`). On the home page only, the tram depot
  band (`DepotBand`) sits at the top of the footer.
- `src/components/tram/` holds the Ding Ding tram pieces. All are decorative (`aria-hidden`)
  except the roll sign, which is real text.
  - `TramStreet.astro`: the street along the bottom of the home hero. A siu mei shop with char
    siu in the window, wires on scroll-bracket poles, rails and one tram with its 叮叮 bell. It is
    full-bleed and lines up with the content column. The tram drives in once (3.6 s, nothing
    loops) when the street is mostly on screen; with reduced motion it is already parked. Under 1024px it sits between the
    hero text and the film card.
  - `RollSign.astro`: a tram destination blind used as the Stop 00 kicker. Props: `number`, `zh`,
    `en`, `years?`. The Chinese name must be in the wall-face subset (`WALL_ZH` in Base.astro).
  - `DepotBand.astro`: three bays with a parked tram in each and a 總站 TERMINUS sign, with the
    wire and rails running on past it. From 1080px the drawing fills the footer's content column;
    below that it is one bay, at most 400px wide, so the sign never grows too big.
  - `tram-art.ts` holds the SVG markup (edit it there) and `tram.css` the colour classes it uses:
    `tr-*` for the tram (fixed `--tram-*`), `dd-*` for street furniture, `fd-*` for the char siu.
  - On the map, every stop number is a tram-stop plate (`.globe-badge` in `globe-map.css`): a
    cream plate with a green band, hung from a round fixing. The origin 00 is the same plate
    reversed and a little bigger; a dashed frame and sage band mean research is still in progress.
    `globe-place.ts` (called through `placePins` in `globe-geo.ts`) decides where each plate
    hangs. Each frame starts from where the plates were drawn last, so they glide a few px at a
    time instead of jumping, and the selected stop's neighbours make room for its bigger plate
    and its name tag (measured on the page, not guessed from the text). In `GlobeMap.tsx`, once
    the globe stops the plates settle (until nothing moves or they swing between two layouts,
    at most 120 frames); about 220 ms later, when the last ease has finished, one tidy call
    checks the whole layout and, if a fresh layout reads better, the plates slide there (360 ms,
    longer for a long move). Hovering a globe at rest only turns the hovered name.
    `tests/globe-plates.test.mjs` runs the real code through a mirror of that loop, at four
    measured phone to desktop sizes: plates never cover each other at their drawn size (still
    views, drags, picks, settling, the tidy), a still view stays put, hover moves nothing, bad
    input is survived, the idle sway never jumps, and the loop comes to rest. Before the first
    interaction the globe sways for two periods (52 s), fading out over the second, and then
    rests at home (`swayOffset` in `globe-geo.ts`, tested). A "Pause motion" button on the stage
    (`.globe__pause`, top left, not shown under reduced motion) stops the sway and holds the
    travelling lights and ripples through `data-paused` on the stage; it then reads "Play
    motion", which lets the loops run again (the sway stays off). It is not in the Figma file yet.
- `src/components/site/LanguageSwitcher.astro` is the EN / 简 / 粵 switch. Its prop is
  `tone?: 'light' | 'inverse'`.
- `src/lib/site.ts` exports `navLinks`, `footerColumns`, `ISSUES_URL` (GitHub issues, used for
  name suggestions and corrections), `withBase(path)` and `currentNavHref(pathname)`.
- Global helpers: `.wrap`, `.section` (section rhythm), `.sr-only`, `.on-inverse` (makes the focus
  ring cream on dark bands), `.skip-link`.

## UI components (`src/components/ui/`)

| Component | Figma | Props |
|---|---|---|
| `Button` | Button 42:25 | `variant?: 'primary' \| 'secondary' \| 'text'`, `size?: 'md' \| 'sm'`, `href?` (renders `<a>`, otherwise `<button>`), `type?`, `arrow?: boolean \| 'right' \| 'down'`, `class?`, plus any other attributes. The slot is the label. |
| `Chip` | Chip 43:12 | `selected?`, `as?: 'button' \| 'a' \| 'span'` (`button` has `aria-pressed`, and scripts can toggle it), `href?`, `class?`. The slot is the label. |
| `Badge` | Badge 44:33 | `tone?: 'olive' \| 'sage' \| 'outline'`, `as?: 'span' \| 'li' \| 'p'`, `class?`. The slot is the label. |
| `EvidenceStamp` | Evidence stamp 44:23 | `type?: 'documented' \| 'reported' \| 'story'`, `class?`. The label text is fixed. |
| `SectionHeader` | Section/Header 55:1142 | `title`, `kicker?`, `intro?`, `as?: 'h1' \| 'h2' \| 'h3'`, `size?: 'h1' \| 'h2'`, `align?: 'start' \| 'center'`, `id?`, `tone?: 'light' \| 'inverse'`, `class?`. Slots: default (rich intro) and `actions`. |
| `Kicker` | mono kicker | `as?: 'p' \| 'span' \| 'div'`, `tone?: 'heading' \| 'secondary' \| 'on-inverse'`, `class?` |
| `RaisedTitle` | Exhibit/Raised title 53:60 | `title` (use `\n` for line breaks), `chinese?`, `chineseLang?` (default `zh-HK`), `wall?: 'cream' \| 'olive'`, `as?: 'h1' \| 'h2' \| 'p'`, `id?`, `class?` |
| `Ornament` | Ornament/* | `name: 'divider' \| 'border-cloud' \| 'border-scallop' \| 'border-keyfret' \| 'window-flower' \| 'corner'`, `tone?: 'olive' \| 'sage' \| 'cream'`, `size?` (px), `lifted?` (paper shadow), `flip?: 'x' \| 'y' \| 'xy'` (for corners), `class?`. Always decorative. |
| `Card` | mounted panel (base for Card/*) | `as?: 'div' \| 'article' \| 'li' \| 'section' \| 'aside'`, `padding?: 'none' \| 'sm' \| 'md' \| 'lg'`, `perforated?` (Card/Exhibit holes), `interactive?` (hover lift), `class?`. To make the whole card clickable, put `<a class="card__link">` on the title. On the home page, Card/Exhibit and Card/Media are text only, each title linked to the book page or video (`ImagePlaceholder` was removed; the Figma frames still show image placeholders), and Card/Wave has an optional "Source:" line and an optional evidence stamp (all three waves now carry both). |
| `LiteYouTube` | Media/Video embed 55:582 | `url?` or `id?`, `title`, `source?` (credit line under the video; stop pages pass `media.video.source`, the channel's name), `short?` (9:16, detected automatically for `/shorts/`), `start?`, `poster?: string \| false`, `posterLabel?`, `showCaption?`, `class?` |
| `FilmTitleCard` | Print/Film title card 60:1646 | `chineseTitle`, `englishTitle`, `credit?`, `chineseLang?`, `class?` |

Example:

```astro
---
import SectionHeader from '../components/ui/SectionHeader.astro';
import Button from '../components/ui/Button.astro';
import Card from '../components/ui/Card.astro';
import EvidenceStamp from '../components/ui/EvidenceStamp.astro';
---
<section class="wrap section" id="three-waves">
  <SectionHeader kicker="Three waves" title="Three waves carried it out"
    intro="Most people who took char siu abroad were Cantonese." />
  <Card as="article" interactive>
    <h3 class="t-h2"><a class="card__link" href="/stops/north-america/">1984–1997</a></h3>
    <p class="t-small">335,646 Hongkongers moved to Canada.</p>
    <EvidenceStamp type="reported" />
  </Card>
  <Button href="/map/" arrow>Open the map</Button>
</section>
```

## Recipe gallery (`src/components/recipe/gallery/`)

`/recipes/` hangs one cookbook per stop on strings of fairy lights (Figma page 07 Recipe gallery:
desktop wall 204:2142, phone wall 207:3150). There are three covers per string on desktop and two
on phones (below 768px), in route order. Each cover turns over to show its stop's brief and two
links.

| File | Figma | Props / what it does |
|---|---|---|
| `RecipeGallery.astro` | Wall band · fairy lights | `items?: GalleryItem[]` (default `getGalleryItems()`), `headingId?`, `class?`. One `<ul>` with one `<li>` per cover. Defines the bulb symbol and the endpaper pattern once. |
| `HangingCover.astro` | Gallery/Hanging cover 202:2117 | `stop`, `recipe?`, `cover`, `no`, `index`, `desktop` / `phone` (`{ col, k, span }` from `stringSlot()`), `eager?`. Draws the peg, twine, eyelet, the flip card and the museum label. Every size comes from the cover width (`--cover-w`). |
| `FairyString.astro` | Wire, hooks, bulb 202:2104 | `desktop`, `phone`, `index`. Each cell draws its own slice of the sagging wire, so the cells of a row join into one string. It has 8 bulbs per cell (4 on phones) and is `aria-hidden`. The twinkle pauses while the wall is off-screen. |
| `CoverFront.astro` | Gallery/Cover · NN (300×400) | `cover`, `no`, `artId`, `eager?`. The "Art" layer is `public/art/gallery/cover-NN-<stop id>-art.svg` as an `<img>` with `alt`. The "Type" layer is `covers/CoverNN<Place>.astro`. It sits inside the front `<button>`, so it is all `<span>`s. |
| `covers/CoverNN<Place>.astro` | the cover's Type frame | `CoverTypeProps` (`{ cover, no }`). Live text, `aria-hidden`, sized in cover units: `--cu` = 1 Figma px = `100cqw / 300`. The volume line is `NO. ${no}` from route order. The contract is at the top of `CoverFront.astro`. |
| `CoverBack.astro` | Gallery/Cover back 165:340 | `stop`, `recipe?`, `no`, `titleId`, `class?`. The endpaper, "No. 04 · Hawaiʻi", "↺ Turn back", the title, the brief, badges, "Read the story →" and "Cook it →". Needs the wall's `#gallery-endpaper` pattern. |
| `gallery-data.ts` | | `GALLERY_COVERS` (type strings, art path, alt text, light or dark ground, tilt and twine drop per wall), `getGalleryItems()`, `stringSlot()`, `Slot`, `PER_STRING`, `GRID_TRACKS` |
| `gallery-client.ts` | Interaction notes 171:583 | `initGallery()`. It only toggles state; all motion is CSS. |

**Where the text comes from.** Cover lettering is in `GALLERY_COVERS[stopId].type`, copied from the
Figma Type frames, except the catalogue number, which always comes from route order. Back cards come from the YAML: catalogue number + `region`, `title`, `summary`,
a VIDEO badge when `media.video` is set, and the `route` badge (ORIGIN / MIGRATION). A `todo` stop
also gets "Research in progress". "Cook it" links to the recipe whose `stop` points at the stop
(`getGalleryItems()` finds it), so never hard-code a recipe id. A stop with no entry in
`GALLERY_COVERS` is left off the wall, and the build logs a warning.

**Adding a cover:** export the cover's Art frame to `public/art/gallery/`, add an entry to
`GALLERY_COVERS`, write `covers/CoverNN<Place>.astro`, and register it in `TYPE_LAYERS` in
`CoverFront.astro`. If the cover uses the wall face (Chiron Hei HK), add its Chinese text to
`WALL_ZH` in Base.astro.

**Interaction rules**

- The front is a `<button aria-pressed>`. Click, tap, Enter or Space turns it over. The back face
  is a `<section>` labelled by its title, and it holds real links. The HTML ships the front
  `disabled` without `aria-pressed`; the client enables it.
- Only one cover is open at a time, so opening another turns the previous one back. Esc or
  "↺ Turn back" closes it.
- Focus moves to the back face on open, so Tab goes to Turn back, then Read the story, then Cook it.
  On close, focus goes back to the front button. Esc only moves focus when focus was inside the
  open card.
- The face that is not showing is `inert`. Nothing is inert in the HTML.
- The flip is `rotateY(180deg)` over 520ms ease-out with the back face hidden; mid-turn the card
  darkens, most at the edge coming towards you (storyboard stage 3). On the 1440 wall the
  back is 300px wide on a 270px cover, centred on it. Below 1024px the open card hangs under its string at string
  width (up to 520px) and grows to fit its brief (`.is-wide`, measured by the client).
- On hover or `:focus-visible`, the cover swings from the top of its twine: +4°, then −2°, then +1°,
  then 0, over 1.2s. The two bulbs beside its peg light up. When idle, the lit bulbs twinkle
  (opacity 0.7 to 1, 2.4s, staggered).
- With `prefers-reduced-motion`, there is no swing, no twinkle and no shade. The flip becomes a
  150ms crossfade, and the face that appears is visible at once so it can take focus.
- Without JavaScript (`html:not(.js)`), nothing flips. The brief and both links show as plain text
  under each cover.
- Neon colours are only for the lit bulbs and the 01 North America sign. Red-brown is only in the
  food art.

## Recipe Lab (`src/components/lab/`)

`/lab/` is the game "Recipe Lab · Table 13" (十三號枱落單): the player orders char siu at a cha
chaan teng glass-top table, cooks the five lines of the order in the back kitchen (後廚), sends
the plate out through the pass (出餐口), and is back at Table 13 for the read-back and the bill,
which names the stop whose recipe matches (「餐桌点单，厨房动手」). Figma: page 04, section
"N · Game — cha chaan teng table" (58:5685) for the table, section "N2 · Game — back kitchen 後廚"
(236:1742) for the kitchen (art and UI components, screens K1–K8, K1m, P1–P6 and the storyboard),
plus Lab/Step pill 55:2478 and Lab/Glaze meter 55:3078. The props contract of every component is
in `src/components/lab/contracts.md`; keep it up to date when a prop changes.

### Components

| File | What it does |
|---|---|
| `src/pages/lab/index.astro` | The page: `GlassTable` holding the `RecipeLab` island (`client:visible`), the under-glass menu, the server-rendered status region, the no-JS notice, the neon font subset and `handGlyphs`. |
| `RecipeLab.tsx` | Island root: the one `<form>`, the state machine, history, the sessionStorage marker, the pass beat, scroll alignment, focus after every step, input block and skip, the bad-link toast. |
| `lab-state.ts` | Pure reducer `labReducer`, load and history rules, `placeOf`, `labIds`, `LAB_MOTION`, and the shared React helpers `RichText`, `ControlLabel`, `LabStamp`, `cx`. |
| `lab-data.ts` · `lab-match.ts` · `lab-url.ts` | Enums and option labels · the matcher · URL parse / serialize. Pure TS (also used by the node tests). |
| `lab-stops.ts` | `getLabStops()`: joins the stops and recipes collections and returns the stops trimmed for the island (`toClientStop`). Server only (it imports `astro:content`). Server code and tests that need the `why` strings or recipe names use `buildLabStops()` from `lab-data.ts`. |
| `lab-copy.ts` | Every user-facing string (the kitchen's in `KITCHEN`), the Why? facts with evidence level and source, the menu, and the banned-string rules. |
| `GlassTable.astro`, `UnderGlassMenu.astro`, `MenuSheet.astro`, `table.css` | The wooden-rim glass table, the text-only menu sheets under the glass (real HTML, no photos, no prices; the Figma sheets still show photo tiles), and the glass and streak layers (`aria-hidden`, `pointer-events: none`). In the kitchen they step aside (see below). |
| `DoorScene.tsx` · `SeatScene.tsx` · `ShareTableScene.tsx` · `MenuDialog.tsx` | The door (neon 叉燒 lights once, 是日午餐 board, skip link) · the seat · 搭枱 for shared links · the seat's menu `<dialog>` ("See the menu", below 1440 px; from 1440 px the whole Lunch sheet is readable under the glass). |
| `KitchenBackdrop.tsx` · `KitchenScene.tsx` · `KitchenPork.tsx` · `KitchenTools.tsx` · `KitchenRail.tsx` · `KitchenPass.tsx` · `kitchen.css` | The back kitchen: the tiled wall, mosaic dado, terrazzo counter and (≥ 1280) the pass hatch · the workbench (sign plate 後廚 BACK KITCHEN, the kitchen's voice line, the 窗花, the station behind the board) · the one piece of pork on the board, inline SVG that follows the answers · the line props (red source, marinade bowl and the static marinating clock, maltose pot), the option tile art and the pass cleaver · the ticket rail the slip clips onto (≥ 1280) · the pass card. All art is `aria-hidden`. |
| `QuestionStep.tsx` · `OptionCard.tsx` · `StepPills.tsx` · `WhyCard.tsx` · `WaiterLine.tsx` | The prep card (one line as a `<fieldset>`, its footer sticky on wide screens) · radio rows with an art tile · the marinate pills with a dial · the Why? (點解？) card · speech strips (waiter, kitchen; no drawn people). |
| `OrderSlip.tsx` · `SlipStrip.tsx` · `GlazeControl.tsx` · `glaze-colours.ts` | The order slip (blank / live on the kitchen rail / read-back / pressed) · the sticky five-cell strip (phones, and 1024–1279 in the kitchen) · the brush, Wipe and the `role="slider"` meter · the food-colour helpers (`GLAZE_SHINE`, `meatColour`, `trayVars`). |
| `ReadBack.tsx` · `ServeBeat.tsx` · `BillClipboard.tsx` · `Bill.tsx` · `ShareButton.tsx` · `MarksDetails.tsx` | 读返张单 · the plate set on the glass with 「叉燒到！」 · the clipboard, its PLAY AGAIN stub and the bill's milk tea and chopsticks · the printed bill and `BillActions` · share / copy / URL box · "Where do these marks come from?". |

React islands cannot render `Button.astro` or `EvidenceStamp.astro`, so `lab.css` has exact copies:
`.lab-btn` (`--primary | --secondary | --text`, `--sm | --lg | --block`, `--on-inverse`) and
`<LabStamp evidence>`. Handwriting and neon type go through `.hand` and `.neon-zh`, which set the
role variables (`--ff-en`, `--ff-yue`), not just `font-family`. A new handwritten string (the
slip, the strip, the clock's tag) must be added to `handGlyphs` in `index.astro`.

### Table and kitchen

The island stays inside `GlassTable` in every step (a hydrated island cannot move). RecipeLab
mirrors the step on the `.lab` wrapper: `data-step`, `data-phase` (`door | seat | shareTable |
kitchen | pass | readback | serve | bill`), `data-place` (`table | kitchen`), `data-line`,
`data-editing`. In the kitchen phases table.css hides the tabletop, glass, streaks and the menus
under the glass at once, as it does at the door; when the player is back at the table they fade in
again (200 ms, 150 ms under reduced motion). The menu never comes into the kitchen.

- **Full screen** (no Fullscreen API): every kitchen step, and every arrival at the read-back, serve
  and the bill, scrolls the page so `.lab` sits at the top of the viewport. The kitchen stage is
  `max(640px, 100svh)` tall.
- **Wide, ≥ 1280:** prep card · workbench · ticket rail. The workbench and the rail are sticky, so
  the pork and the slip stay on screen while a long prep card scrolls; the card's footer
  (Previous line · Write it down) sticks to the viewport bottom.
- **1024–1279:** the rail becomes the sticky five-cell strip across the top; prep card · workbench.
- **Compact (< 1024):** the sticky strip, the workbench as a sticky band under it (128–200 px,
  `clamp(128px, 20svh, 200px)`; not sticky below 600 px of height), the prep card, the kitchen's
  voice line as a caption, and the fixed bottom bar.
- **The pork:** one piece of char siu is ever drawn in the kitchen. The cut swaps the piece (a
  dashed outline before line 1 is written), the red tints it, line 3 shows a static clock (it never
  moves or counts down), the method puts its station (stove, oven, roast-shop rail …) behind the
  board, and each brush coat makes it shinier (one thin coat already shows: a light sheen and a
  widened highlight; on annatto pork, whose colour is close to the shine, the highlights are drawn
  in the fat's cream). The three reds (南乳 / 紅麴 / 色素) tint it the same lacquer; annatto and soy
  have their own colours.
- **The read-back slip** prints at ×1.2 on wide windows 780 px tall and up, at 1× (rows 56) from
  650 to 779 px, and at 1× with rows 48 (and a 6 px bar padding) below 650 px, so all five rows
  clear the sticky "That's right" bar on arrival. The bar starts flush under the slip; on windows
  830 px tall and up (where it is not stuck) its strip is taller, so no line of the menu under the
  glass peeks out above or below it.
- **The bill on phones:** the clipboard is taller than the screen, so on arrival the page shows the
  verdict with 斬料 and Share under the clipboard's foot (Share 16 px above the bottom edge), focus
  on the verdict heading.
- **Short phones (320 × 640, 360 × 640):** line 5's meter drops its "Glaze · No glaze" head, so the
  meter and "Brush on one coat" are above the bottom bar on arrival. **Very short screens** (under
  450 px tall: 400 % zoom, landscape phones) keep every focused control clear of the strip and the
  bar. At 200 % text the time pills stack one per row instead of clipping "Overnight".

### State machine and history

```
door ─enter─▶ seat ─start─▶ line1 ─write─▶ line2 … line5 ─write─▶ pass ─(by itself)─▶ readback ─confirm─▶ serve ─check─▶ bill
 TABLE                     └──────────────── BACK KITCHEN ────────────────┘                  TABLE
shareTable (a complete link from someone else) ─orderMine─▶ line1 (fresh slip)
```

- **Write it down** reads `new URLSearchParams(new FormData(form))`: lines 1–4 are named radios,
  line 5 a hidden `glaze` input, plus hidden `v=1` and the lines already written. Nothing is picked
  → "Pick one first" (揀咗先), `aria-describedby` on the options, focus on the first option. A line
  never auto-advances.
- **The pass** has no button and no focus target. The cleaver chops three times, the plate goes out
  through the hatch, and after 1650 ms (200 ms under reduced motion) RecipeLab sends it out by
  itself. After the pass's 450 ms input block (150 ms under reduced motion) a pointer-down, Enter
  or Space anywhere skips it, and that press never presses "That's right"; a press inside the
  block (the second half of a double-click or double Enter on "Write it down") skips nothing, so
  the chop is always seen. Focus then lands on the read-back waiter line, whose hidden start reads
  "Line 5 written: … Chop! Chop! Chop!". Going from the kitchen to the table inserts new regions
  (they are keyed by place), so the timer-driven read-back is no layout shift (CLS).
- **History:** `pushState` on every written line (even when the URL did not change), on the line-5
  write (the pass, which the read-back then replaces), on 啱晒 (serve, which the bill replaces), on
  an edit opened from the read-back or bill and on a fresh slip; `replaceState` to clean the
  arriving URL and for door → seat → line 1. Back goes back one line; from the bill to the
  read-back; from the read-back to line 5; during the pass to line 5 (the beat is cancelled);
  from an open edit to the read-back / bill it came from. Previous line and Don't change walk
  history back when the entry before is where they go, and always land on the line they mean, even
  after an entry was rewritten (a fix made from the slip, Back and Forward mixed with Previous
  line): a later line is walked past, a rewritten entry is put right, and a slip fix is kept. A
  link with a missing middle line steps back one line at a time once that line is written.
- **Editing:** a written row (rail slip, strip, read-back, bill "Change a line") opens only that line
  in the kitchen; the pork shows the whole order with this line's pick. The next Write returns to
  where it came from with focus on the changed row and the result recomputed; an edit from the
  read-back or bill goes straight back to the table, with no second pass beat. While editing,
  Previous line reads "Don't change" and cancels (the abandoned pick is dropped).
- **Play again** (the stub under the bill) and **New order** start a fresh slip at line 1.
- **Load:** no answers → door; any invalid value → a fresh order at the seat with one polite
  notice (toast + status region) and the URL cleaned; some valid lines → the first missing line,
  straight into the kitchen (no focus moved); five valid lines and this tab's own game → read-back
  or bill by `view` (a reload during the pass or serve opens the read-back); five valid lines from
  someone else → 搭枱. "Own" is the history entry's own snapshot when there is one; without one,
  the sessionStorage marker `char-siu-atlas:lab:table-13` = `"1"` counts only when the URL carries
  `view`, so a share link (which never has `view`) opens 搭枱 even in a tab that has already
  played (no answers are stored, so the intro's "kept only in the link" stays true).
- **Focus:** each step renders one `[data-lab-focus]` element (legend, waiter line or heading; none
  in the pass); RecipeLab focuses it after every step change. A written legend starts with "Line 1
  written: Pork belly." so no extra live announcement is needed. The status region (`role="status"`)
  only speaks for the brush's coat count (the wipe's "Wiped off. No glaze." resets that count, so it
  is part of it), link copied / copy failed and the bad-link notice, and RecipeLab empties it on every step change (not on the load), so the bill never keeps
  line 5's last message. The kitchen's picture is never announced: the radios speak their state.
  A press whose click is blocked (the 2nd / 3rd press of a multi-click after a step change, or one
  inside the input block) does not move focus either. The site's "Skip to content" link focuses
  `<main>` without adding a history entry (RecipeLab handles same-page fragment links), so Back,
  Previous line and Don't change still walk the game's own entries.

### URL scheme

`/lab/?v=1&cut=…&red=…&marinate=…&method=…&glaze=…`, plus `&view=readback` (the pass, the read-back
and serve) or `&view=bill` within a session. Only written lines are serialized (line 5's default
"none" is not written until line 5 is). The share link is the same URL without `view`. Unknown keys
(`utm_*`, `fbclid`) are dropped; identical repeats of `v` or `view` count once; an unknown `v`, an
empty, repeated-and-conflicting or `unknown` value makes the link invalid. Renamed slugs go into
`V1_ALIASES` in `lab-url.ts` so old links keep working.

| Field | Values (slugs) |
|---|---|
| `cut` | `collar`, `belly`, `shoulder`, `tenderloin` |
| `red` | `nanru`, `hongqu`, `colouring`, `annatto`, `soy` |
| `marinate` | `0h`, `1h`, `4h`, `overnight`, `24h`, `48h` |
| `method` | `hang-roast`, `oven-roast`, `simmer`, `braise`, `pan-fry`, `bake`, `assemble` |
| `glaze` | `none`, `light`, `glossy`, `charred` |

### Matching (fixed rule)

A stop's score is the number of the five fields where the player's answer is in that recipe's
`accepts`; `unknown` never counts. The top score wins; a tie goes to the lower route order. The next
table (隔籬枱) is the best stop other than the winner, same tie rule. Stops tied with the winner are
listed as "Same answers also match: …". The score is internal: **never** show a number, fraction,
percentage, stars or price. "Why this stop?" lists only the matching known fields, in words. Each
bill line prints one stop number (route order, `NO. 00`–`08` as in the gallery): the winner's if
its recipe records that answer, else the first stop on the route that does, else blank.

### Data: a recipe's `lab:` block

Each recipe YAML may hold one `lab:` block (schema in `src/content.config.ts`, slugs in
`lab-data.ts`). Every field is either the bare word `unknown` or
`{ accepts: [slug, …] | unknown, why: "the recipe text that justifies it" }`. Keep each field on one
line in flow style: `tests/lab.test.mjs` reads the blocks without a YAML library. Comment lines
(`#`) inside the block are fine.

```yaml
# Recipe Lab (/lab/): the answers this recipe's own text supports. Schema: src/content.config.ts.
lab:
  cut: { accepts: [shoulder], why: "Pork butt (shoulder)" }
  red: { accepts: [colouring], why: "Red food colouring in the char siu marinade" }
  marinate: { accepts: [24h], why: "Kept in the marinade in the fridge for 24 hours" }
  method: { accepts: [oven-roast, bake], why: "The char siu is oven-roasted; the buns are steamed or baked" }
  glaze: { accepts: [none], why: "No glaze step: the honey goes into the marinade" }
```

**Adding a stop's lab block:**

1. Read the recipe itself and apply one rule to all five fields (the full text is the lab-schema
   comment in `src/content.config.ts`); only the recipe's own text counts, never general knowledge:
   - `accepts` holds the recipe's main choice **and** every alternative its text offers in that
     choice's place ("or", "instead", "also works", "another option", "skip it"), also one credited
     to a cited source.
   - An extra the text marks optional and adds on top of the main choice (optional colouring, an
     optional broiler finish) **never** counts: the dish is the same without it. A field settled
     only by an optional extra is `unknown`.
   - Notes about a different recipe ("the 1959 recipe also allows …") and source disagreements the
     text has already settled do not count.
   - `charred` only where the text says charred; no marinating step at all is `0h`. If the text
     does not settle a field, write `unknown`.
2. Write the `why` as a short paraphrase of the recipe's words.
3. Set `interactiveGame: "/lab/"` in the recipe so its page shows "Try the Recipe Lab".
4. If the stop needs a dish name on the bill, add it to `DISHES` (and a Chinese region to
   `REGION_YUE` only where a checked source gives one) in `lab-copy.ts`; otherwise the bill uses
   the region plus the stop's `localName`.
5. Run `npm test`: it validates the block and prints the reachability table (wins, next-table and
   tie counts per stop over all 3,360 answer sets). A stop that never wins only warns.

Stop numbers and counts are never typed: `LabStop.no` comes from route order and copy counts
("nine char siu") from the data. "13" is only the table number.

### Copy, evidence and banned strings

All strings live in `lab-copy.ts`. The page is English; Cantonese lines carry `lang="zh-HK"` and,
on controls, sit in an `aria-hidden` span next to the English accessible name. Waiter and kitchen
lines are our own writing and carry no evidence tag; every kitchen voice line is 8 English words or
fewer. Every Why? fact keeps its evidence level and source. Anything the design doc marks 待查
stays off the page. `BANNED` / `assertNoBanned()` hold the doc's banned strings (「凍 = T」, 306, 206,
the letter X for char siu, 「肥啲定瘦啲」, any money); `tests/lab-copy.test.mjs` checks every copy
string, every option label and the built page. `YUE_REVIEWED` stays `false` until a native speaker
has checked every Cantonese line, the kitchen's new ones (後廚, 出餐口, the five voice lines, the
editing and ready lines) included.

### Motion and accessibility

| Motion | Normal | Reduced motion |
|---|---|---|
| Neon 叉燒 | opacity .4 → 1, 600 ms, once | lit at once |
| Step change | 200 ms crossfade | 150 ms fade |
| Into the kitchen (tabletop, menus, glass) | gone at once; the kitchen fades in; the slip clips onto the rail, 350 ms | 150 ms fade |
| Back at Table 13 (tabletop, menus, glass) | 200 ms fade | 150 ms fade |
| Pork on the board | a new cut fades in 200 ms; colours change with the pick; the station fades in | at once |
| Pen on the slip | clip-path left → right, 350 ms | 150 ms fade |
| Brush coat | 250 ms sweep across the pork, shine grows | no sweep, shine changes at once |
| The pass (斬件) | three chops in 900 ms (stage shakes 2 px), the plate goes out through the hatch; 1650 ms in all | 200 ms crossfade to the plate in the hatch |
| Slip pressed under the glass | 400 ms slide | 150 ms fade |
| Plate set on the glass (serve) | drops 24 px in 350 ms | 150 ms fade |
| Clipboard | drops 24 px in 350 ms, TOTAL last | 150 ms fade |

Every sequence is a CSS animation, so the next click or Enter / Space finishes it
(`Element.getAnimations().finish()`); input is never blocked for more than 450 ms (150 ms under
reduced motion, never 0). There are no timers shown, no countdowns (the marinating clock is a
static picture), no drag and nothing that needs a long press (holding the brush is a shortcut for
tapping; a press that slides off the brush does nothing).
Phone (< 1024 px): one column, the sticky slip strip and hero band at the top, a fixed bottom bar
(Previous line · Write it down; That's right on the read-back), every control ≥ 48 px, and focused
controls scroll clear of the strip, band and bar. The seat's menu `<dialog>` ("See the menu", below
1440 px) returns focus to its button. Forced colours hide the glass, the streaks and the wood grain;
selection uses Highlight borders; the kitchen's pork and plates keep their drawing (decoration).
The Lunch header under the glass is `color-mix(accent 75 %, inverse)` so its white text measures
4.77 : 1 through the glass.

### Tests and QA

- `npm test`: `tests/lab.test.mjs` (URL round trip and load rules, repeated `v` / `view`, matcher,
  `lab:` blocks, `toClientStop`, reachability), `tests/lab-copy.test.mjs` (banned strings in copy,
  labels and the built page; the `KITCHEN` copy) and `tests/lab-state.test.mjs` (every reducer
  action, the pass, load rules, history modes, input blocks, and whole games through a history
  simulator).
- End-to-end plans (Chrome DevTools Protocol) were run on the dev server and on `astro preview`:
  keyboard-only and pointer games through the kitchen, the pass (auto, skipped by Enter and by a
  press that never confirms, reload during it), phones 390 × 844 and 320 × 640, Back / Forward one
  line at a time, a reload at every step, share link and own reload, invalid and partial links,
  changing a line from the read-back and the bill, Play again, the glaze controls, reduced motion,
  forced colours, 200 % text and 320 px reflow, no JS, the in-browser matcher against the node
  matcher on 20 random orders, and the kitchen spec's "see it clearly" checks (question, pork,
  options, Why? and Write it down in the viewport and not overlapped, every pick visible on the
  pork with the option) at 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844, 320 × 640, the real
  browser content areas 1440 × 789, 1280 × 689, 1024 × 657, 1280 × 610 and the phone and tablet
  sizes 390 × 660, 430 × 740, 600 × 960, 768 × 1024 and 720 × 450; a pixel diff that every pick
  changes the picture visibly (each option vs nothing, every pair, and the three tint groups);
  text contrast with pixel sampling where art is behind the text; and the first heading being the
  page's h1 in every phase. Also: no unexpected layout shift
  when the pass sends the plate out by itself (CLS < 0.1 at 1440 to 390), a double-click or
  double Enter on line 5 still shows the whole chop, the status region is empty at the pass and
  the bill, the skip link adds no history entry, and at 200 % text every rail-slip row can be
  reached while the stage is stuck. Also checked: a cold-cache font swap moves nothing, the Why?
  card is visible when opened, the phone bar stays inside the screen at 200 % text, and repeated
  clicks keep focus on the step's target.

## Art files

| Path | What |
|---|---|
| `public/favicon.svg` | Seal mark Size=Small. It switches to cream in dark browser chrome. |
| `public/art/logo/mark-small-{olive,cream}.svg` | Logo/B/Mark Size=Small (16 to 47px), 512 box |
| `public/art/logo/mark-regular-{olive,cream}.svg` | Logo/B/Mark Size=Regular (48px and up) |
| `public/art/logo/horizontal-{olive,cream}.svg` | Logo/B/Horizontal lockup, 329×68 (text outlined) |
| `public/art/logo/app-icon.svg` | Logo/B/App icon, 512 |
| `public/favicon.ico` | 32 px favicon, from the app icon |
| `public/apple-touch-icon.png` | 180 px home-screen icon, from the app icon on a square ground |
| `public/og-image.png` | Share image for link previews, 1200×630, under 300 KB (about 89 KB): logo, the hero kicker, the hero title "One fork. Many homes." with its Cantonese line, and the tram street (tram parked). Rendered from the built home page markup, not a Figma export; `Base.astro` sets it as the default `ogImage` |
| `public/art/roast-shop-window.svg` | Exhibit/Roast-shop window, 1440×640, about 85 KB (food colours are allowed here). Only the sign board 燒味 · 叉燒 is lettered; the English sign line and the counter-ledge label were removed on 2026-12-06 (the Figma frame still has them) |
| `public/art/ornament/*.svg` | Colour exports: `divider`, `border-{cloud,scallop,keyfret}`, `window-flower-{olive,sage,cream}` (with paper shadow), `corner` |
| `public/art/lab/*.svg` | Recipe Lab table art from the N section (11 files): `door-window` (cut from the roast-shop window, its old lettering removed), `glass-streaks`, `wood-grain`, `milk-tea-top` and `chopsticks` (serve and the bill), `wire-clip`, `barcode-bill`, `barcode-stub`, `torn-edge`, `icon-clip`, `neon-bracket`. The step pill's check and the handwritten tick are drawn inline in `currentColor` (StepPills `Check()`, OptionCard `HandTick()`, OrderSlip `Tick()`), so forced colours can recolour them. No outlined text; food colours only in the food pieces |
| `public/art/lab/kitchen/*.svg` | Recipe Lab back-kitchen art from the N2 section (28 files): `dado-mosaic`, `counter-terrazzo`, `pass-view`, `ticket-clip`, `wall-shelf-{left,right}`, `station-*` and `method-*` (one per method slug), `red-*` (one per red slug), `marinade-bowl`, `maltose-pot` (the saucepan and its brush, the one line-5 prop; the Figma brush component is not exported on its own), `cleaver-side`. The pork, the board, the clock, the dials and the plates are inline SVG in the components (their colours follow the answers). Food colours only in the food pieces |
| `public/art/gallery/cover-NN-<stop id>-art.svg` | Recipe gallery cookbook covers 00–08, the "Art" frame of each Gallery/Cover (300×400, 4–22 KB; the type is live HTML in `src/components/recipe/gallery/covers/`). Food colours are allowed here |
| `src/assets/logo/mark-{small,regular}.svg` | `currentColor` versions to inline (`import Mark from '…svg'`) |
| `src/assets/ornaments/*.svg` | `currentColor` versions used by `Ornament.astro` |

All SVGs come from Figma exports. The canvas background and board frame were stripped out and
then the files went through svgo.

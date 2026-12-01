# Char Siu Atlas design system

The site follows the new Figma design: cream paper and olive ink, set up like a museum
exhibition, with paper-cut window flowers (窗花) and some old Hong Kong touches. This page
covers what you need to build a page that matches it. Your stop and recipe YAML stays as it
is. These components only control how that content looks.

**Figma file:** [Char Siu Atlas](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T)

| Page | What is there |
|---|---|
| [Library](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=37-87) | Foundations (colours, type, spacing, effects) and every component |
| [Home](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=41-2) | The home page frame (1440 wide) |
| [Logo](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=60-2992) | Seal mark, horizontal lockup, app icon |
| [Visual direction](https://www.figma.com/design/7nrJBfjlZZ5uHWBWk5pT9T?node-id=5-38) | Mood and references |

## Rules

1. **No raw hex in components.** Use the `--color-*` tokens. `src/styles/tokens.css` is the
   only file that holds hex values. If a colour you need is missing, add it in Figma first.
2. **Text colours:** body text uses `--color-text-primary`, headings use `--color-text-heading`
   and links use `--color-text-link` (underlined). Use `--color-text-accent-large` (olive 500)
   only for text 24px or larger, or 19px bold.
3. **Sage is only for decoration** (`--color-bg-decor`, sage window flowers). Never put text on it.
4. **Red only appears in food and neon.** `--color-food-*` is for char siu illustrations and
   `--color-neon-*` is for neon signs. Nothing else uses red.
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
8. **No trackers.** YouTube only loads after a click (see `LiteYouTube`).
9. **English first.** `简` and `粵` show as "Coming soon". There are no zh routes yet.

## Tokens (`src/styles/tokens.css`)

Every name matches the Figma variable's web code syntax. For example, `color/bg/page` becomes
`--color-bg-page`.

| Family | Tokens |
|---|---|
| Primitives | `--cream-50/100/200`, `--sage-100/200/400`, `--olive-500/700/900`, `--ink-600/900`, `--white`, `--neon-yellow/pink/core`, `--food-char/lacquer/glaze/shine/fat` |
| Background | `--color-bg-page` (cream 100), `-surface` (cards), `-inset` (placeholders), `-selected` (sage 100), `-accent` (olive 500, primary button), `-inverse` (olive 700, footer and dark bands), `-decor` (sage, decoration only), `-night` (olive 900), `-white` |
| Text | `--color-text-primary`, `-secondary`, `-heading`, `-link`, `-accent-large`, `-on-accent`, `-on-inverse` |
| Border | `--color-border-subtle` (hairlines), `-default` (card outlines), `-strong` (inputs, outline buttons), `-inverse` (emphasis, focus), `-ink` (dashed stamp) |
| Map | `--color-map-water`, `-land`, `-coast`, `-route`, `-pin` |
| Neon / food | `--color-neon-yellow/pink/core`, `--color-food-char/lacquer/glaze/shine/fat` |
| Spacing | `--space-4/8/12/16/24/32/48/64/96/120` |
| Radius | `--radius-sm` (4), `--radius-md` (8), `--radius-lg` (12), `--radius-full` |
| Layout | `--content-max` (1200px), `--gutter` (16px to 120px), `--nav-height` (72px), `--section-gap` (64px to 96px) |
| Shadows (`box-shadow`) | `--shadow-popover`, `--shadow-mounted` (cards), `--shadow-object` (photos, tags, video posters), `--shadow-paper` |
| Shadows (`filter`) | `--drop-paper` (paper-cut shapes), `--glow-neon-yellow-filter`, `--glow-neon-pink-filter` |
| Text shadows | `--raised-on-cream`, `--raised-on-olive` (6px extrusion plus cast shadow), `-sm` versions for phones, `--glow-neon-yellow`, `--glow-neon-pink` |
| Motion | `--ease-out`, `--dur-fast` (120ms), `--dur-base` (200ms), `--dur-slow` (360ms) |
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

Base.astro loads Google Fonts in three `<link>`s, all with `display=swap`:

- **core** (render-blocking, about 15 KB of CSS): Source Serif 4 (with the `opsz` axis, so
  headings get the display optical size as in Figma), Inter, IBM Plex Mono, Barlow Condensed,
  Playfair Display, Permanent Marker
- **cjk** (non-blocking): Chiron Sung HK, Noto Sans HK, Noto Serif HK 900, Noto
  Serif SC, Noto Sans SC, Noto Serif JP, Noto Sans JP, Noto Sans Thai, Noto Serif Thai 600 (Thai inside serif text), LXGW WenKai TC 700
- **wall** (non-blocking): Chiron Hei HK 700 as a `text=` subset of the glyphs listed in
  `WALL_ZH` in Base.astro (wall subtitles and the street-sign region names). Google's normal CSS
  for this family ends in a catch-all CJK face that cost 1 to 3 MB per page. If you add Chinese
  wall lettering, add the string to `WALL_ZH`; missing glyphs fall back to Noto Sans HK. Ask
  for one weight only: a weight range makes Google serve TrueType instead of WOFF2.

Loading them in one stylesheet would mean more than 1 MB of `@font-face` rules blocking every page.
`--font-neon` (Tilt Neon) is defined in tokens.css but not loaded, since no page uses neon lettering
yet; add `family=Tilt+Neon` to the core link when one does.

Not loaded yet:

- LXGW WenKai TC Light: add `300` if a neon sign uses Chinese (Deco/Neon 中).
- Noto Sans SC 900: needed for zh-Hans wall titles.
- Old Standard TT and Special Elite (Deco/Newsprint, Deco/Typewriter).

## Layout and site components

- `src/layouts/Base.astro` takes these props:
  - `title`
  - `description?`
  - `ogImage?`
  - `wrap?` (default `true`): set `wrap={false}` for pages built from full-bleed bands, then put
    `.wrap` on each band yourself.
  - `flushTop?`: removes the top padding of `<main>`.

  Use `<Fragment slot="head">` to add tags to `<head>`.
- `src/components/site/Nav.astro` is Nav/Global. It has Peter's six links, marks the current page
  with `aria-current="page"`, and collapses into a "Menu" button below 1180px.
- `src/components/site/Footer.astro` is Nav/Footer (Peter's instance 62:1408). The About links
  point to `/about/#team`, `/about/#sources` and `/about/#corrections` (`src/pages/about/index.astro`).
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
| `Card` | mounted panel (base for Card/*) | `as?: 'div' \| 'article' \| 'li' \| 'section' \| 'aside'`, `padding?: 'none' \| 'sm' \| 'md' \| 'lg'`, `perforated?` (Card/Exhibit holes), `interactive?` (hover lift), `class?`. To make the whole card clickable, put `<a class="card__link">` on the title. |
| `LiteYouTube` | Media/Video embed 55:582 | `url?` or `id?`, `title`, `source?`, `short?` (9:16, detected automatically for `/shorts/`), `start?`, `poster?: string \| false`, `posterLabel?`, `showCaption?`, `class?` |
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
    <h3 class="t-h2"><a class="card__link" href="/stops/hawaii/">1850s–</a></h3>
    <p class="t-small">Pearl River Delta labourers to Hawaiʻi.</p>
    <EvidenceStamp type="documented" />
  </Card>
  <Button href="/map/" arrow>Open the map</Button>
</section>
```

## Art files

| Path | What |
|---|---|
| `public/favicon.svg` | Seal mark Size=Small. It switches to cream in dark browser chrome. |
| `public/art/logo/mark-small-{olive,cream}.svg` | Logo/B/Mark Size=Small (16 to 47px), 512 box |
| `public/art/logo/mark-regular-{olive,cream}.svg` | Logo/B/Mark Size=Regular (48px and up) |
| `public/art/logo/horizontal-{olive,cream}.svg` | Logo/B/Horizontal lockup, 329×68 (text outlined) |
| `public/art/logo/app-icon.svg` | Logo/B/App icon, 512 |
| `public/art/roast-shop-window.svg` | Exhibit/Roast-shop window, 1440×640, 190 KB (food colours are allowed here) |
| `public/art/ornament/*.svg` | Colour exports: `divider`, `border-{cloud,scallop,keyfret}`, `window-flower-{olive,sage,cream}` (with paper shadow), `corner` |
| `src/assets/logo/mark-{small,regular}.svg` | `currentColor` versions to inline (`import Mark from '…svg'`) |
| `src/assets/ornaments/*.svg` | `currentColor` versions used by `Ornament.astro` |

All SVGs come from Figma exports. The canvas background and board frame were stripped out and
then the files went through svgo.

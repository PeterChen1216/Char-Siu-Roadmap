# Recipe Lab · Table 13 — component contracts

The props contract of every component of the game at `/lab/`, after the back-kitchen change
(kitchen spec, 2026-12-01: 「餐桌点单，厨房动手」). Each component's top comment repeats its own
contract. **Keep the props, default exports and hooks listed here**; when a component needs a
prop, a region or a class that is not here, change this file in the same change. The site-level
overview (state machine, URL scheme, data fields, how to add a stop) is the "Recipe Lab" section
of `docs/design-system.md`. Section letters (A–J) and decision numbers (0.x) refer to the kitchen
spec.

Files by role:

| Role | Files |
|---|---|
| Page and island root (core) | `src/pages/lab/index.astro`, `RecipeLab.tsx`, `lab-state.ts`, `StatusRegion.tsx`, `lab.css`, this file |
| Data and copy (pure TS) | `lab-data.ts`, `lab-match.ts`, `lab-url.ts`, `lab-copy.ts`; `lab-stops.ts` is server only |
| Table | `GlassTable.astro`, `UnderGlassMenu.astro`, `MenuSheet.astro`, `DoorScene.tsx`, `SeatScene.tsx`, `ShareTableScene.tsx`, `MenuDialog.tsx`, `table.css` |
| Kitchen | `KitchenBackdrop.tsx`, `KitchenScene.tsx`, `KitchenPork.tsx`, `KitchenTools.tsx`, `KitchenRail.tsx`, `KitchenPass.tsx`, `kitchen.css`, `public/art/lab/kitchen/*.svg`, the `--food-raw` / `--food-raw-edge` / `--food-soy` tokens |
| Questions | `QuestionStep.tsx`, `OptionCard.tsx`, `StepPills.tsx`, `WhyCard.tsx`, `WaiterLine.tsx`, `questions.css` |
| Slip and glaze | `OrderSlip.tsx`, `SlipStrip.tsx`, `GlazeControl.tsx`, `glaze-colours.ts` (helpers only), `slip.css`, `glaze.css` |
| Bill | `ReadBack.tsx`, `ServeBeat.tsx`, `BillClipboard.tsx`, `Bill.tsx`, `ShareButton.tsx`, `MarksDetails.tsx`, `bill.css` |
| Tests | `tests/lab.test.mjs` (data, URL incl. repeated `v` / `view`, matcher, reachability, `toClientStop`), `tests/lab-copy.test.mjs` (banned strings), `tests/lab-state.test.mjs` (reducer, load rules, history, blocks; a whole game through a history simulator) |

## 1. Ground rules for every component

- **Imports.** Copy from `./lab-copy.ts`; enums and options from `./lab-data.ts`; the matcher from
  `./lab-match.ts`; helpers from `./lab-state.ts` (`RichText`, `ControlLabel`, `LabStamp`, `cx`,
  `labIds`, `LAB_MOTION`, `placeOf`); `withBase` from `../../lib/site`. **Never** import
  `lab-stops.ts` or `astro:content` from a `.tsx` file (Astro throws when it reaches a client
  bundle).
- **Stops in the island.** `LabStop` is the island's shape: `{ id, order, no, region,
  localName: { script, latin? }, recipeHref, lab: { [field]: { accepts } } }`. `getLabStops()`
  (lab-stops.ts) already returns stops trimmed by `toClientStop()`, so no `why`, `nameLink`,
  `storyHref` or recipe name reaches the client. Server code and tests that need those read
  `buildLabStops()` (`LabStopRecord`); `toClientStop()` gives the same result applied twice.
- **One form.** The whole island is one `<form>`. The only `name`d inputs in it are the radios of
  lines 1–4 (`name` = the field), GlazeControl's hidden `glaze` input, and the hidden `v` and
  echoed answers RecipeLab renders. Any other input (e.g. the share URL box) has **no `name`**.
  Every `<button>` is `type="button"` except QuestionStep's one `type="submit"` "Write it down".
- **Focus targets.** The active scene renders **exactly one** element with `data-lab-focus=""` and
  `tabIndex={-1}` (a legend, heading or waiter line); **the pass renders none** (H.2). RecipeLab
  focuses it after every step change. Every row button that opens a line carries
  `data-lab-row={field}`; RecipeLab focuses it when an edit returns. Elements with
  `display: none` are skipped, so hidden duplicates are fine.
- **Language.** The page is English. Controls use `Control.label` (English) as the accessible name;
  `Control.yue` sits in an `aria-hidden` span with `lang="zh-HK"` (`<ControlLabel control={…}/>`
  does both). Cantonese lines: `lang="zh-HK"`. Rich text: `<RichText text={…}/>` (a spoken run
  `{ text, sr }`, e.g. ×, prints `text` aria-hidden and gives screen readers `sr`).
- **Buttons and stamps in React:** `.lab-btn` + `--primary | --secondary | --text` (+ `--sm`,
  `--lg`, `--block`, `--on-inverse`) and `<LabStamp evidence="documented|reported|story"/>`
  (lab.css copies Button.astro and EvidenceStamp.astro; hover looks only under `@media (hover: hover)`).
- **Never** show a score, count of matches, fraction, percentage, stars or price. Stop numbers are
  `LabStop.no` ("00"…"08", route order); never type one. "13" is only the table number.
- **Colours** from tokens only; neon only in the door sign; red only in food art (`--color-food-*`).
  Handwriting / neon type via `.hand` / `.neon-zh` (they set the role variables).
- **Art.** The kitchen draws tools, food and speech only: no people, no hands, no cartoon
  characters (decision 0.15). Only one piece of char siu is ever drawn in the kitchen, the pork on
  the board (0.20). Every kitchen image is decoration (`alt=""`, inside `aria-hidden`).
- **Transforms:** never put `translate` / `rotate` / `scale` properties in a rule that also sets
  `transform`. Interactive surfaces tilt ≤ 2° (the rail slip and the prep card: 0°).
- **Motion:** every component gets `reducedMotion: boolean`. Step and beat motion animates opacity,
  transform and one clip-path only, plus the hero's food fills (selection-state colour
  transitions); hover and selection states may transition colours at `--dur-fast`. CSS
  motion uses the tokens below and, under `@media (prefers-reduced-motion: reduce)`, re-declares its
  150 / 200 ms fades with `!important` on a class selector (global.css cuts everything to 0.01 ms).
  Drive sequences with CSS animations (delays), so RecipeLab's skip (`Element.getAnimations().finish()`)
  ends them; a JS sequence must jump to its end when its `skipToken` prop changes. No timers shown
  to the player, no countdowns (the marinating clock is a static picture), no drag-only or
  long-press-only actions.
- **Announcements** only through the `announce(message)` prop: the brush's coats and the wipe
  ("Wiped off. No glaze." resets the coat count, decision 0.14), link copied / copy failed,
  and RecipeLab's broken-link notice. Never add another live region. The kitchen's picture is never
  announced (the radios speak their state).

## 2. Page structure (src/pages/lab/index.astro)

```
<Base title="Recipe Lab · Table 13" wrap={false} flushTop handGlyphs>   head: neon 叉燒 font subset, lab-boot script
  <div class="lab" id="lab" data-step data-phase data-place [data-line] data-editing data-ready>
    <div class="lab-nojs wrap">…needs JavaScript… /recipes/ · /stops/</div>   (only html:not(.js))
    <GlassTable>                                                   (table group)
      <UnderGlassMenu slot="under" />                              → GlassTable's `under` slot
      <RecipeLab client:visible stops recipeCount hrefs>           (core island: <form class="lab-play">)
        <UnderGlassMenu slot="menu" variant="dialog" />            → RecipeLab prop `menu` (the seat's MenuDialog)
      </RecipeLab>
    </GlassTable>
    <StatusRegion />                                               server-rendered role=status, polite
  </div>
</Base>
```

The island stays inside GlassTable in every phase (a hydrated island cannot move, decision 0.5).
RecipeLab mirrors its state on the `.lab` wrapper (`data-step`, `data-phase`, `data-place`
(`table | kitchen`), `data-line`, `data-editing`, `data-ready`) so Astro-rendered parts (table
art, menus) can follow the step with CSS. In the kitchen phases table.css hides the table layers
the way it does at the door:
`.lab:is([data-phase='kitchen'],[data-phase='pass']) :is(.lab-table__top,.lab-table__glass,.lab-table__under,.lab-table::after) { display: none }`
(`.lab-table` is full width at every step; its layers inset the 1440 frame by `--lab-frame-side`). Leaving the table is instant (storyboard S2); each time the
four layers reappear (door → seat, pass → read-back, an edit returning to the read-back or bill,
line 1 → seat) they fade in over 200 ms (150 ms under reduced motion, opacity only, re-declared
with `!important`), and RecipeLab's skip finishes the fade. `.lab-seat` and `.lab-share-table`
are `pointer-events: none` on their gaps (their cards and buttons are `auto`; the seat is one
card, `.lab-seat__card`), so the menu under the glass stays selectable around them. The server
HTML starts at `data-phase="door" data-place="table"`.
CSS is imported by the page in this order: lab, table, questions, slip, glaze, kitchen, bill.

Inside the form, in this order: the page's one **h1** (the inactive DoorScene, `.sr-only`, so
neither a grid nor a flex item) in every phase but the door, so the first heading in document order
is always the h1; the hidden `v` and echoed answers; the broken-link toast; then the regions (§4).

**Fonts.** Base.astro loads IBM Plex Mono 400/500/600 (600: the bill's table number and TOTAL
row). The page passes `handGlyphs` to Base: every character set in the handwriting face (`.hand`:
the door's 是日午餐 board, the pencilled 「× 例牌」, each option's Cantonese term, `short` word and
the waiter's spoken word (also the marinating clock's tag), plus printable ASCII). Base then loads
LXGW WenKai TC 700 as a Google Fonts `text=` subset of exactly those glyphs (non-blocking, like the
CJK request) and leaves that family out of the CJK request; a missing glyph falls back to Noto Sans
HK. **A new handwritten string must be added to `handGlyphs` in index.astro.** The neon 「叉燒」
(LXGW WenKai TC 300) is a two-glyph subset in the page's head slot.

## 3. State machine (lab-state.ts)

Steps (A.1): `door → seat → line1 … line5 → pass → readback → serve → bill`, plus `shareTable`
(entry only). Phases (`data-phase`): `door | seat | shareTable | kitchen | pass | readback | serve | bill`
(`kitchen` = line1…line5; it replaces the old `question`). Places (`data-place`, `placeOf(step)`):
`kitchen` for line1…line5 and the pass, `table` for the rest (the door included).

`LabState` = `{ step, answers, draft, editing, friend, error, justWritten, notice, order }`.
`order` is the slip's id: every fresh slip (`restart`, `orderMine`) bumps it, and history entries
carry it.

| Action | From → to | History (`historyModeFor(action, prev, next, current)`) |
|---|---|---|
| `enter` | door → seat | replace |
| `start` | seat → line1 | replace |
| `orderMine` | shareTable → line1, fresh slip, order + 1 | push `/lab/` |
| `select(field, value)` | — (draft only) | — |
| `write(answers from FormData)` | line n → line n+1; line5 → **pass**; while editing → the step the edit came from (never the pass) | push (every write, even if the URL did not change); **replace** when it closes an edit opened from read-back / bill |
| `write` with nothing picked | stays, `error = field`, focus first option | — |
| `previous` | line n → line n-1; line1 → seat | **back** when the entry on screen was pushed from that line (`current.from`) or from this same line (a fix written from the rail slip / strip pushed a second entry for it), else replace; popstate then settles on the line meant (`settleBack`, below) |
| `previous` while editing ("Don't change") | back to where the edit came from; the abandoned pick is dropped (`draft[field] = answers[field]`) | **back** for an edit opened from read-back / bill (popstate restores it, focus on the row); none for one opened from the rail slip / strip |
| `editLine(field)` | readback / bill / a line → that line, `editing = { field, returnTo }`; not from the pass, serve, seat or door; switching rows drops the open edit's pick | **push** from read-back / bill; **replace** while an edit is already open; none line → line |
| `sendOut` | pass → readback (RecipeLab only, when the beat ends or is skipped) | replace |
| `confirm` | readback → serve | **push** |
| `check` | serve → bill | **replace** |
| `restart('line1')` | anywhere → fresh slip at line1, order + 1 (Play again stub, New order) | push `/lab/` |
| `dismissNotice` | — | — |

`back` means: RecipeLab calls `history.back()` instead of applying the action, and popstate
restores the entry before (with the remembered ticks of the same order). RecipeLab remembers what
the action meant (`backIntent`: the reducer's result, valid for 3 s), and the popstate that follows
goes through `settleBack(want, restored, hops, canGoBack)`: an entry
that is a later line of the same order (the line again, before a slip fix) → walk one more entry
back (at most `BACK_HOPS` = 3, never past an entry without `from`); an entry showing another step
than the one meant (Previous line on line 1 had turned line 1's entry into the seat) → show what
was meant and rewrite the entry (replaceState); the line meant with older answers for the lines
before it (a fix made from the slip since) → keep the fix and rewrite the entry; an entry of another
order is never rewritten. So Previous line always lands on line n−1, and Back after it never
moves forward or undoes a fix.

**HistorySnapshot** (history.state): `{ lab: 1, step, editing, own, order, from }`. `own` is false
only on the share table; `from` is the step of the entry this one was pushed from (a replace keeps
the entry's `from`). `readSnapshot()` reads entries written before the kitchen change with
`order = 0`, `from = null`, and drops an `editing` whose field or return step it cannot read.

**URL per step** (`queryFor`; scheme and enums unchanged): lines and seat → `?v=1&<written lines>`
(or bare `/lab/`); **pass**, readback and serve → `…&view=readback`; bill → `…&view=bill`; a line
opened from read-back / bill keeps that view; shareTable → the friend's answers without `view`.

| Step | History entry |
|---|---|
| line n+1 | the line-n write pushes it |
| pass | the line-5 write pushes it (snapshot `pass`, URL `view=readback`) |
| readback | `sendOut` replaces the pass entry |
| serve | `confirm` pushes |
| bill | `check` replaces the serve entry |
| line opened from read-back / bill | `editLine` pushes; switching rows replaces; the closing write replaces (Back from a recomputed bill = the bill before the change); Don't change goes back |

So: Back from the bill → read-back; from the read-back → line 5; from line n → line n-1; from an
open edit → the read-back / bill it came from; during the pass → line 5 (the beat is cancelled).

**Load** (once, on hydration; `initialFromUrl(parsed, own, order)`): empty → door · invalid → seat
+ the bad-link notice once (toast + status region) and the URL cleaned to `/lab/` · partial → the
first missing line (in the kitchen) · complete and own → readback / bill by `view` · complete and
not own → shareTable. `own = ownFor(snapshot, flag, view)`: the entry's own snapshot wins when
there is one (a share-table entry stays the friend's after you wrote a line in this tab);
an entry the game did not write is the player's own only when the sessionStorage marker
`char-siu-atlas:lab:table-13` = "1" (written on the first written line) is set and the URL carries
`view`; a complete link without `view` (a share link) opens the share table even in a tab that has
played. A reload during the pass or serve opens the read-back; a reload while a line is open from
read-back / bill opens that read-back / bill. Unrelated query keys are dropped by the replaceState
cleanup. RecipeLab sets `history.scrollRestoration = 'manual'`: it places the page itself (§3,
scroll alignment).

**popstate** (`restoreFromHistory(snapshot, parsed, own, { draft, order })`): the snapshot gives
the step, the URL the answers; `pass` and `serve` reopen as `readback`; the current draft is
remembered only when `snapshot.order` equals the current order; a line whose earlier
lines are missing from the URL falls back to the first missing one (never when the URL holds all
five answers: a link with a missing middle line keeps every later entry complete once that line is
written); a fragment-only navigation
(the skip link) is ignored. Leaving an edit opened from read-back / bill by Back focuses its row.
Same-document fragment links never make an entry at all: RecipeLab's document capture `click`
listener takes a plain left click (or Enter) on an `<a>` whose path and query equal the page's and
that has a hash (the site's "Skip to content", `#main`), prevents it, focuses the target (adding
`tabindex="-1"` if it has none) and calls `scrollIntoView({ block: 'start' })`, which follows the
CSS `scroll-behavior` and `scroll-padding` like the native jump. So Back, Previous line and Don't
change never land on an entry the game did not write; the `!entry` guard above stays as a
fallback (a hash typed in the address bar). Without JS the link works natively.

**Input block and skip:** after each step change input is ignored for `blockMsFor(step, reduced)`
ms: door 0 · seat, shareTable, kitchen, readback 200 · pass 450 · serve, bill 350; under reduced
motion 150 on every step but the door (`LAB_MOTION.minBlock`); never above 450. A
pointer-down or Enter/Space within `skipWindowFor(step)` (1600 ms; the pass 1750) of a step change
finishes every running animation in `.lab` and bumps `skipToken`. The 2nd / 3rd click of a
multi-click (`event.detail > 1`) never acts on a step other than the one its first click acted on,
reduced motion included. A press whose click will be blocked (that multi-click rule, or
`performance.now() < blockUntil`) has its `mousedown` default prevented by a document capture
listener, so it never moves focus off the new step's target (to `main#main`): the press often
lands outside the form (the under-glass menu, a sheet footer).

**The pass beat** (A.6, A.7): on entering `pass` RecipeLab starts a timer of `LAB_MOTION.passTotal`
(1650 ms; `passReduced` 200 ms under reduced motion) and then dispatches `sendOut`. While the pass
shows, document capture listeners take every pointer-down (default prevented) and every Enter /
Space (not repeats) on the page, and stop them there (`stopPropagation`: the form's own skip and
block handlers never see them). Once the pass's input block is over (`blockMsFor('pass')`: 450 ms,
150 under reduced motion) such a press dispatches `sendOut` at once (a skip); inside the block it
does nothing, so the 2nd half of a double-click, double tap or double Enter on "Write it down"
never skips the chop. The click that ends a swallowed pointer-down is swallowed too, so it never
presses "That's right". Timer and listeners are cleared on any step change.

**Status region:** `commit()` calls `announce('')` on every step change from a user action or
popstate (not on the load, whose broken-link notice must still sound), so nothing a step said
(the brush's coats, the wipe) stays in `#lab-status` for browse mode at the pass, read-back, serve
or bill. Messages inside a step (a coat, "Link copied.") are unaffected.

**Fonts:** when the island hydrates RecipeLab calls `document.fonts.load()` for Permanent Marker
(the slip's "13", first drawn at the seat) and LXGW WenKai TC 700 (the pen), so the seat never
swaps faces under the waiter's line. `'Source Serif 4 Fallback'` (local Georgia / Georgia Bold,
`size-adjust` 103 % / 86.5 %, Source Serif 4's ascent and descent) is declared in
`src/styles/global.css` and sits second in `--font-serif` (tokens.css) for every page, so a
question drawn before Source Serif 4 arrives wraps as it will after the swap (no options jumping
33 px on a cold-cache link into a kitchen line).

**Scroll alignment** (decision 0.7): RecipeLab scrolls so `.lab` sits at the top of the viewport
(`scrollTo({ top, behavior: 'instant' })`) after (a) every user action or popstate that enters or
stays in a kitchen step (each line, the pass, "Pick one first"), (b) every one that arrives at
readback, serve or bill (from the pass, 啱晒, 埋單, every edit return), and (c) a load into a kitchen
step. After (a) and (b) focus moves with `preventScroll: true` (scrolled into view only if the
target is off screen or covered); after (c) focus does not move. A target inside a
`[data-lab-reveal="<selector>"]` block (BillActions: `.lab-actions`, down to `.lab-actions__share`)
is shown with its block: when the block is not fully on screen (16 px from each edge) the page
scrolls so the block's end sits 16 px above the bottom edge, or, when the block is taller than the
screen, its top 16 px below the top edge without the target dropping below the bottom. On phones
this puts the bill's verdict h2, 斬料 and Share on screen under the clipboard's foot (the
clipboard is taller than the screen; H.2). Checked again on the next frame and once more
`LAB_MOTION.drop` + 100 ms later (after the clipboard drop), unless the player has scrolled.

**Focus after each step** (H.2): load → nowhere · enter → the seat waiter line · start / orderMine
/ restart → line 1's legend · write → the next legend ("Line N written: …" first) · line 5 → pass:
none · pass → readback: the read-back waiter line, whose hidden note starts "Line 5 written: …
Chop! Chop! Chop!" · confirm → ServeBeat's "Char siu's here!" · check → the bill h2 · editLine →
the opened legend · an edit returns to read-back / bill → the changed row (on the bill the Change
list is open: `changesOpen`) · an edit opened from a line returns → that line's legend · "Pick one
first" → the first option · previous → the previous legend (line 1: the seat waiter line).

## 4. Regions and layout (lab.css)

The island's `<form class="lab-play" data-step data-phase data-place>` holds up to six regions;
RecipeLab decides what goes in each. **DOM order = compact (phone) visual order = Tab order.**

| Phase | DOM order | Wide (≥ 1024) | Compact (< 1024) |
|---|---|---|---|
| door | panel | panel spans all three, no padding | full-bleed band |
| seat | panel, slip | — · SeatScene · OrderSlip blank | panel, slip |
| shareTable | panel, bill, slip | OrderSlip blank · ShareTableScene · clipboard (friend) | panel, bill (slip hidden) |
| kitchen | backdrop, strip, hero, panel, slip | ≥ 1280: prep card · workbench · ticket rail; 1024–1279: strip across the top, prep card · workbench | backdrop (wall), sticky strip, sticky hero band, prep card + caption, fixed bar (rail hidden) |
| pass | backdrop, hero, panel, slip | pass card · the chop · rail (unclips) | hero band (not sticky, narrow hatch), pass card; no strip, no bar |
| readback | panel, bill | — · ReadBack · MarksDetails | panel, bill, fixed bar |
| serve | slip, panel | pressed slip (from y 208) · ServeBeat spans centre + right | panel (pressed slip hidden) |
| bill | bill, panel, slip | waiter recap + pressed slip (from y 208) · BillActions · clipboard + Bill | clipboard, actions (slip hidden) |

What goes where in the kitchen (A.6):

| Region | kitchen (line1…line5) | pass |
|---|---|---|
| backdrop | `<KitchenBackdrop mode="line">` | `<KitchenBackdrop mode="pass" look={answers}>` |
| strip | `<SlipStrip …>` (shown below 1280) | — |
| hero | `<KitchenScene mode="line" field answers selection voice={<WaiterLine speaker="kitchen" tilt={1} …voice/>} coats …>` | `<KitchenScene mode="pass" field={null} answers selection={{}} …>` |
| panel | `<QuestionStep>` with the composed control (OptionCard `art={<OptionArt/>}` × n · StepPills `renderIcon={MarinateDial}` · GlazeControl `onCoat`), then the compact caption `<WaiterLine speaker="kitchen" variant="caption" className="lab-compact-only">` | `<KitchenPass>` |
| slip | `<KitchenRail mode="line" arriving><OrderSlip mode="live" className="lab-slip--rail" … onEditLine/></KitchenRail>` (shown at ≥ 1280) | `<KitchenRail mode="pass"><OrderSlip mode="live" className="lab-slip--rail" current={null} justWritten/></KitchenRail>` |

The voice line is `KITCHEN.voice[field]`, or `KITCHEN.editing` while a line is open by `editLine`.
`selection = { [field]: selectionFor(state, field) }` (line 5 defaults to `none`); the pork shows
`{ ...answers, ...selection }`. `coats` counts GlazeControl's `onCoat` calls and is 0 after every
step change. `arriving` is true on the first kitchen step entered from the table by an action or
popstate (never on load).

- Region classes: `.lab-region--backdrop | --strip | --hero | --panel | --slip | --bill`. Inside
  each (but the strip), the content is wrapped in `.lab-scene` (flex column, gap `--lab-gap`); each
  **direct child of `.lab-scene` is a "piece"** (`position: relative; z-index: var(--lab-z-on)` by
  default) and fades in when its scene mounts (`.lab-enter > *`, 200 ms; 150 ms reduced).
- **Region keys.** Each region wrapper is keyed `${name}-${place}` (`panel-kitchen`,
  `panel-table`, …): within a place the wrappers persist; from the kitchen to the table (the
  timer-driven pass → read-back) the table regions are new nodes, not moved kitchen nodes, so the
  browser counts no unexpected layout shift (CLS < 0.1 at every size).
- **Scene keys.** The panel scene is keyed by step. In the kitchen and the pass the backdrop, hero
  and slip scenes are keyed by place (`'kitchen'`), so KitchenBackdrop, KitchenScene (and its
  KitchenPork / KitchenTools) and KitchenRail persist from line 1 through the pass and switch to
  `mode="pass"` by prop (their CSS animations start on the class change; `.lab-enter` does not
  replay). Inside KitchenScene the pass subtree is keyed by `mode`, so KitchenPork and KitchenTools
  re-capture their skip start token when the pass starts. Table scenes are keyed by phase.
- **Table grid (wide):** columns `minmax(0, 1fr) | var(--lab-col-centre) | var(--lab-col-right)`,
  padding `--lab-stage-pad-block` / `calc(var(--lab-frame-side) + var(--lab-rim-w))`, no max-width,
  min-height `--lab-stage-min-h`. `--lab-frame-side` = `max(0px, (100% − --lab-stage-max) / 2)`:
  0 up to 1440, so the 1440 frame is centred by padding, not by narrowing the form. GlassTable is
  full width at every step too and insets its rim, tabletop, glass, streaks and menus by it (and
  bill.css the bill's tea set), so neither the table nor the form moves when the full-bleed kitchen
  hands back to the table (CLS). Slip and bill regions have `padding-inline-start: 32px` (0 for the bill
  region at bill / shareTable). At serve and bill the left column starts 160 px down (y 208, the
  Figma position below the Lunch header). 1024–1279: right column 352 and left-column
  pieces hidden.
- **Kitchen grid (wide, C.2):** `.lab-play` in kitchen / pass is full-bleed (`max-width: none`),
  `min-height: var(--k-stage-h)`, `padding: 0 var(--k-inline-pad)`, `row-gap: 0`.
  ≥ 1280: columns `[panel] var(--k-panel-w) [hero] minmax(0, 1fr) [rail] var(--k-rail-w)`, gap
  `--k-gap`; the panel pads `--k-pad` top and bottom and scrolls with the page; the hero is
  `position: sticky; top: var(--k-hero-top); height: calc(var(--k-stage-h) - var(--k-hero-top))`;
  the slip (rail) is `sticky; top: 0; height: var(--k-stage-h)` and scrolls its own slip
  (`overflow-y: auto; overscroll-behavior: contain`) when the slip is taller than the stage (200 %
  text: every row stays reachable while the stage is stuck, and the slip never hangs over the site
  footer); its padding-inline 24 with margin-inline −24 keeps the slip's shadow and the clip-in's
  −2° corners inside that scroll box (the content box is still the rail column). In the kitchen
  phase RecipeLab gives that region `role="group"` and `aria-label` `SLIP.stripLabel` ("Order slip"):
  Chrome makes an overflowing scroller with nothing focusable in it (line 1 at 200 % text) a tab
  stop, which needs a name; a group, not a region, so the kitchen adds no landmark (H.3). In the
  pass the region is `overflow-y: hidden` (no tab stop; the pass has no focusables). 1024–1279: columns
  `[panel] var(--k-panel-w) [hero] minmax(0, 1fr)`, rows `[strip] var(--lab-strip-h) [main] auto`;
  the strip spans both columns, sticky at the top; the slip region is hidden (decision 0.17). The
  backdrop is `position: absolute; inset: 0; grid-area: auto` (the form's padding box), and
  `.lab-region--backdrop > .lab-scene` and `.lab-region--hero > .lab-scene` are `height: 100%`.
  Measured on the dev server: at 1440 × 789 panel x 24–472, hero 496–1048, rail 1072–1416; at
  1280 × 689 24–424, 448–912, 936–1256; at 1024 × 657 strip x 16–1008 y 0–64, panel 16–384,
  hero 400–1008 from y 64.
- **Compact (< 1024):** one column, gutters `--lab-gutter` (16 px), DOM order. Every phase after
  the door keeps one form box (`.lab-play` full width, `max-width: none`); table phases cap and
  centre their regions and the toast at `--lab-compact-max` (`width: 100%; margin-inline: auto`),
  so the pass → read-back never moves the form (CLS). Kitchen phases: `.lab-play` full width, gap 8; the panel
  region capped at `--lab-compact-max` and centred, its scene gap 8; the strip (`sticky; top: 0`,
  `z-index: var(--lab-z-strip)`, margin-top −24 px) and the hero band full-bleed. The band:
  `height: var(--k-hero-h)` (`clamp(128px, 20svh, 200px)`), flush under the strip (margin-top
  −8 px), `overflow: clip`, the wall fill (`--k-wall`), 1 px `--color-border-subtle` bottom;
  `position: sticky; top: var(--lab-strip-h); z-index: var(--lab-z-hero)` only with
  `min-height: 600px` and never in the pass (the pass band starts at the stage top). Every step
  after the door is at least `--k-stage-h` tall (no CLS at hydration).
- **Fixed bottom bar:** give the footer of your step the class `.lab-bar` (QuestionStep footer;
  ReadBack's confirm). Below 1024 px lab.css makes it `position: fixed` at the bottom with the
  surface fill, top hairline, popover shadow and safe-area padding; children flex equally, ≥ 48 px;
  the kitchen and read-back pages get bottom padding for it, and **the piece that holds it**
  (`.lab-scene > :has(.lab-bar)`) is raised to `--lab-z-chrome` (the caption after the prep card
  scrolls under the bar). At ≥ 1024 px `.lab-bar` has no layout of its own: style it as the
  sheet footer (the prep card's is sticky to the viewport bottom, questions group).
- **Scroll room:** compact kitchen: every `:is(a[href],button,input,summary,[tabindex])`
  in `.lab-play` has `scroll-margin-top: calc(var(--lab-strip-h) + var(--k-hero-h-sticky) + 16px)`
  and `scroll-margin-bottom: calc(var(--lab-bar-h) + safe area + 16px)`; compact read-back: top
  16 px, the same bottom; `html` gets `scroll-padding-bottom: 104px` and the site footer 88 px
  bottom padding while either phase shows. Wide kitchen: top `--k-hero-top` + 16, bottom
  `--lab-bar-h` + 16 (the sticky card footer). `--k-hero-h-sticky` is 0 in the pass and below
  600 px of height. The sticky strip's own cells are left out (`:not(.lab-strip *)`): they are
  always on screen, so focusing one never scrolls the page. questions.css's older `.lab-q`
  scroll-margin rule is removed; instead questions.css gives the non-focusable `.lab-option`,
  `.lab-pill`, `.lab-why` and `.lab-why__summary` in `.lab-play[data-phase='kitchen']` the same
  `scroll-margin-top` / `-bottom` per breakpoint, so `scrollIntoView` on a row clears the sticky
  strip, band, footer and bar. **Wide read-back** (bill.css): every focusable inside
  `.lab-readback` other than the sticky bar's own button has `scroll-margin-bottom: 88px`
  (48 + 2 × 12 + 16), so a focused Change row clears the sticky "That's right" bar. **Wide windows
  under 650 px tall:** the read-back slip rows are 48 px (button padding-block 3 px) and the bar's
  padding-block is 6 px, so all five rows clear the bar on arrival at 1280 × 610 (from 650 to
  779 px the slip prints at 1×, rows 56; from 780 px at ×1.2). After an aligned step change the
  focus target is checked for being covered right after `focus({ preventScroll: true })` and again
  on the next animation frame, once the layout has settled. (Compact: html `scroll-padding-bottom`
  and the elements' `scroll-margin-bottom` add up, so a row scrolled into view stops about 120 px
  above the bar rather than 16; still fully visible, left as is to match the focusable rule.)
  **Below 450 px of height** (400 % zoom 320 × 256, landscape phones 568 × 320) the
  doubled room is taller than the screen, so `html` scroll-padding is 0, the kitchen focusables'
  margins are strip / bar + 6 px, and the site footer's links carry their own
  `scroll-margin-bottom` of 88 px + safe area: Shift+Tab leaves every line-5 control 0 % covered.
  **Wide read-back on windows ≥ 830 px tall** (bill.css): the "That's right" bar is not stuck; it
  lies flush under the slip (margin-top −16 px on every wide window) with padding-block 20 px, so no
  line of the under-glass menu shows between or under them; its focusables' scroll margin is
  48 + 2 × 20 + 16.
- Utilities: `.lab-compact-only`, `.lab-wide-only`, `.lab-reduced-only` (shown only under reduced
  motion, works in the server HTML), `.lab-needs-js` (hidden without JS).

### Custom properties on `.lab`

| Group | Properties |
|---|---|
| Colour roles (spec a.0) | `--lab-rim`, `--lab-tabletop`, `--lab-glass-tint`, `--lab-glass-hi`, `--lab-glass-edge`, `--lab-paper`, `--lab-receipt`, `--lab-ink`, `--lab-board`, `--lab-pen`, `--lab-pencil`, `--lab-radius-table` (24px), `--lab-radius-board` (14px), `--lab-shadow-pressed` |
| Motion (spec (d), H.1) | `--lab-dur-neon` 600ms, `--lab-dur-write` 350ms, `--lab-dur-brush` 250ms, `--lab-dur-press` 400ms, `--lab-dur-drop` 350ms, `--lab-dur-clip` 350ms, `--lab-drop` 24px, `--lab-shake` 2px; plus the site's `--dur-fast/base/slow/crossfade`, `--ease-out`. JS twins: `LAB_MOTION` (also `passTotal` 1650, `passReduced` 200, `minBlock` 150, `skipWindow` 1600) |
| Table layout | `--lab-rim-w` 24px, `--lab-stage-max` 1440px, `--lab-frame-side` (`max(0px, (100% − 1440px) / 2)`, the frame's side margin on wider screens), `--lab-stage-min-h` 900px, `--lab-stage-pad-block` 48px, `--lab-col-centre` 480px, `--lab-col-right` 376px (352 at 1024–1279), `--lab-gutter` 16px, `--lab-compact-max` 560px, `--lab-strip-h` 64px, `--lab-bar-h` 72px, `--lab-gap` 24px |
| Kitchen layout (C.2, C.3) | `--k-pad` 24 (16 at 1024–1279), `--k-gap` 24 (16), `--k-panel-w` 448 / 400 at 1280–1439 / 368 at 1024–1279, `--k-rail-w` 344 / 320 / 0, `--k-hero-top` 0 (`--lab-strip-h` at 1024–1279), `--k-stage-min-h` 640px, `--k-stage-h` `max(640px, 100svh)`, `--k-bench-y` (the bench line from the stage top), `--k-below` (bench line → bottom of the hero's content box), `--k-inline-pad` (the 1440 frame centred), `--k-hero-h` `clamp(128px, 20svh, 200px)`, `--k-hero-h-sticky`, `--k-wall` (the tile background, a `background` value) |
| Stacking | `--lab-z-tabletop` 0 (also the kitchen backdrop), `--lab-z-under` 1, `--lab-z-pressed` 2, `--lab-z-glass` 3, `--lab-z-on` 4, `--lab-z-lift` 5, `--lab-z-toast` 10, `--lab-z-chrome` 20, `--lab-z-strip` 21, `--lab-z-hero` 21 |

Breakpoints (literal, CSS variables cannot be used in media queries): compact `max-width: 1023.98px`,
wide `min-width: 1024px`, full `min-width: 1280px`, widest kitchen columns `min-width: 1440px`;
phone `max-width: 767.98px` (GlassTable's rimless look, the prep card's sr-only kicker); short
`max-height: 599.98px` (the compact band stops sticking).

**Stacking contract.** `.lab-table` (GlassTable) is the stacking context (`isolation: isolate`).
Nothing between it and the pieces may create one: no z-index, transform, filter, opacity < 1,
isolation, `contain: paint`, `container-type` or `will-change` on `.lab-table__on`, `astro-island`,
`.lab-play`, `.lab-region` or `.lab-scene`, **except these regions, on purpose, none of which holds
a `.lab-bar`** (their pieces stack inside them): the sticky strip (`--lab-z-strip`), the compact
sticky hero band (`--lab-z-hero`), the wide sticky hero and rail (sticky, `z-index: auto`) and the
kitchen backdrop (absolute, `--lab-z-tabletop`, art only). Pieces stack directly against the glass:
on the glass by default (`--lab-z-on`); the pressed slip is wrapped by RecipeLab in
`.lab-piece--pressed` (`--lab-z-pressed`, under the glass, over the menus). No ancestor of a
`.lab-bar` may have a transform. Containers: `.k-scene` (inline-size) and `.k-wrap` (size), plus,
inside pieces and holding no `.lab-bar`, `.lab-slip__value` (container `lab-slip-value`,
inline-size: sizes the pen to its row) and `.lab-strip__cell` (container `lab-strip`,
inline-size: the strip's words).

## 5. Props contracts

All `.tsx` components are `export default function` (Bill.tsx also exports `BillActions`).
`LabField`, `LabStop`, `LabOption`, `LabValue`, `LabAnswers`, `CompleteLabAnswers`, `Glaze`, `Red`,
`Cut`, `Method`, `Marinate` come from `lab-data.ts`; `LabResult` from `lab-match.ts`; `Fact`,
`Control`, `MenuSheet`, `Say` from `lab-copy.ts`. Props marked **new** or **changed** came with the
kitchen change; RecipeLab passes all of them as plain props.

### table group

```ts
// GlassTable.astro — slots: default (the island), under (UnderGlassMenu variant="table")
interface Props { class?: string }
// Renders .lab-table > .lab-table__top (aria-hidden) + .lab-table__on (default slot, FIRST in DOM)
//   + .lab-table__under (under slot) + .lab-table__glass (aria-hidden, pointer-events: none).
// Hides top / glass / under at .lab[data-phase='door'] AND in the kitchen phases
// (data-phase kitchen | pass) (C.1). .lab-table is full width at every step; above 1440 the layers are inset
// by --lab-frame-side so the 1440 frame stays centred. Under is hidden below 1024px.

// UnderGlassMenu.astro
interface Props { variant?: 'table' | 'dialog' }   // 'table': <section> + sr-only h2#lab-menu-title;
                                                   // 'dialog': no h2, no ids. Content only from MENU.

// MenuSheet.astro
interface Props { sheet: MenuSheet; headingLevel?: 2 | 3; class?: string }  // no prices, no old stop numbers

// DoorScene.tsx
interface DoorSceneProps {
  active: boolean;        // false on every non-door step: render ONLY a visually hidden <h1>
  recipeCount: number;    // "nine" (from the data)
  recipesHref: string;    // skip link, works without JS
  onEnter: () => void;    // door → seat; the button has class lab-needs-js
  reducedMotion: boolean;
}  // the page's only <h1> (tabIndex -1, data-lab-focus when active); note via .lab-reduced-only.
   // RecipeLab renders the inactive one as the form's first child.

// SeatScene.tsx — panel at seat; focus target = the waiter line; the only MenuDialog in the game.
// ONE solid seat card (2026-12-02, Peter: the entry was not obvious): .lab-seat › .lab-seat__card
// (paper, --color-border-default, radius 8, --shadow-mounted, no tilt, like the prep card) ›
// WaiterLine .lab-seat__waiter (flat, no tilt; tabIndex -1 + data-lab-focus) · .lab-seat__actions ›
// button.lab-seat__start ("Start the order" + aria-hidden 落單 lang zh-HK + aria-hidden →; primary,
// --lg, full card width, ≥ 56 px, 17 px; the first Tab stop after the waiter line) and the
// MenuDialog trigger (secondary, --sm) · .lab-seat__info › WhyCard (SEAT.infoButton). No menu line
// shows between the parts; the menus stay visible around the card. The Tea set sheet (520 px) is
// wider than the centre column, so its item B (2nd item, 叉燒餐包 + 鴛鴦) used to peek out between
// the card and the slip beside the button: at data-phase seat that one item is opacity 0 (table.css;
// still in the under-glass text, no piece's ancestor touched; every other phase shows it). The
// button's flex row does not wrap (only the English label wraps, line-height 24/17), so 落單 → stay
// together under enlarged text. At 1440 × 900, 1280 × 800 and
// 1024 × 768 the card (y 273–550 / 598) is in view on arrival; on phones the button is above the fold.
// "See the menu" shows below 1440 px (triggerClassName 'lab-seat__menu-trigger', hidden from 1440 px
// in table.css, where the whole Lunch sheet is readable under the glass). Callers hide only the
// trigger, never a wrapper around the <dialog>.
interface SeatSceneProps { onStart: () => void; menu?: ReactNode; reducedMotion: boolean }

// ShareTableScene.tsx — panel at shareTable; focus target = the waiter line
interface ShareTableSceneProps {
  friend: CompleteLabAnswers;
  result: LabResult<LabStop>;     // friend's result; link to result.winner.recipeHref
  onOrderMine: () => void;
  reducedMotion: boolean;
}

// MenuDialog.tsx — trigger button (MENU.open) + native <dialog> (showModal), titled
// MENU.dialogHeading ("Menu" + aria-hidden 餐牌); focus back to the trigger on Close, Esc and
// backdrop. It closes itself when a resize leaves its trigger or the dialog without a box; on
// close, focus goes back to the trigger, or to the step's visible [data-lab-focus] if the trigger
// is hidden (never to body).
interface MenuDialogProps { children?: ReactNode; triggerClassName?: string }
```

ShareTableScene's 搭枱 card uses `SHARE_TABLE.factSummary` as its summary.

### Back kitchen components

```ts
// KitchenBackdrop.tsx — backdrop region (kitchen, pass); aria-hidden root .k-backdrop (height 100%,
// the wall: --k-wall), and on wide a sticky .k-backdrop__room (top 0, height var(--k-stage-h)) with
// the mosaic dado and terrazzo counter on the bench line (--k-bench-y) and, at ≥ 1280, the pass sign
// 「出餐口」 THE PASS (KITCHEN.passSign, aria-hidden, <span lang="zh-HK">), the hatch
// (right: var(--k-inline-pad); width: var(--k-rail-w)) and its shelf. In pass mode PassPlate slides
// onto the shelf at the end of the beat. Art via withBase() custom properties. D.2.
interface KitchenBackdropProps { mode: 'line' | 'pass'; look?: CompleteLabAnswers | LabAnswers; reducedMotion: boolean }

// KitchenScene.tsx — hero region (kitchen, pass). D.3, C.2, C.3, C.5.
interface KitchenSceneProps {
  mode: 'line' | 'pass';
  field: LabField | null;     // the open line; null in the pass
  answers: LabAnswers;        // written lines
  selection: LabAnswers;      // the open line's pick; the pork shows { ...answers, ...selection }
  voice?: ReactNode;          // the kitchen's voice line, placed after the h2 in a .lab-wide-only wrapper
  coats: number;              // brush coats since line 5 opened
  reducedMotion: boolean;
  skipToken: number;
}
// Render order: .k-scene (position relative, isolation isolate, container k-scene / inline-size,
// height 100%) › h2 sign plate "後廚 BACK KITCHEN" (KITCHEN.heading; Cantonese aria-hidden; .sr-only
// below 1024) · .lab-wide-only › voice · the 窗花 (aria-hidden, @container k-scene (min-width: 544px),
// wide only) · .k-wrap (container k-wrap / size) › .k-room (aria-hidden; --k-size) › [compact:
// .k-dado, .k-counter] + .k-bench (square, pointer-events none) › station <img>,
// <KitchenTools layer="back"/>, <KitchenPork/>, <KitchenTools layer="front"/> (keyed by mode);
// in pass below 1280 the narrow hatch. No focusables, no live region.

// KitchenPork.tsx — the pork on the board, inline SVG (D.3, D.4). data-k-pork + data-cut / -red /
// -marinate / -method / -glaze (shown values, empty when unknown) on the pork's <g>, not the <svg>.
interface KitchenPorkProps { look: PorkLook; coats: number; mode: 'line' | 'pass'; reducedMotion: boolean; skipToken: number }
// Brush sweep element only while coats > 0, keyed by coats. The pass chop is CSS with delays ending
// at LAB_MOTION.passTotal; skip token captured at mount (useState(skipToken)); a change jumps to the end.

// KitchenTools.tsx — the line props (D.5) and the option art (D.6)
interface KitchenToolsProps { layer: 'back' | 'front'; field: LabField | null; look: PorkLook; mode: 'line' | 'pass'; reducedMotion: boolean; skipToken: number }
// back: line 2 red source at 1.4× (Figma), line 3 marinade bowl + MarinateClock, line 5 maltose pot
// + brush, each on a 160 × 26 wall shelf (y 302–328); front: the cleaver and the board's PassPlate
// (pass only). All aria-hidden. Returns null when a layer has nothing to draw.

// KitchenRail.tsx — slip region (≥ 1280): the rail bar and clip around the order slip
interface KitchenRailProps { children: ReactNode; mode: 'line' | 'pass'; arriving: boolean; reducedMotion: boolean }
// arriving: the slip clips in (M1). line: nothing around the children is aria-hidden (the rows are
// buttons). pass: the whole rail is aria-hidden and the slip unclips, ending visibility: hidden (M5).

// KitchenPass.tsx — panel in the pass: the pass card (C.5)
interface KitchenPassProps { reducedMotion: boolean }
// kicker KITCHEN.passSign (「出餐口」 aria-hidden, lang zh-HK), WaiterLine speaker="kitchen" SERVE.chop,
// WaiterLine KITCHEN.passReady. No button, no focus target.
```

Named exports: `KitchenPork.tsx`: type `PorkLook = Partial<CompleteLabAnswers>`, `porkVars(look)`
→ the `--k-meat`, `--k-tint`, `--k-sheen`, `--k-gloss`, `--k-dark`, `--k-crust`, `--lab-shine`,
`--lab-char` style (D.4 table; glaze `light` also sets `--k-sheen` and `--k-gloss` to .3 on the
board only, GLAZE_SHINE and the plates unchanged; on annatto pork kitchen.css paints the sheen,
shine and gloss layers `--color-food-fat`), `PorkMini({ cut })` (56 × 32), `useChanged(value)` (true once the
value has changed since mount; KitchenScene uses it for the station fade). `KitchenTools.tsx`:
`OptionArt({ option })` (the 64 × 48 tile art; line 1 PorkMini, line 2 red source, line 4 method
icon), `MarinateDial({ value })` (24 × 24, `currentColor`), `MarinateClock({ value })` (root `<g>`
with `data-k-clock` and `data-marinate`; never moves; its tag and string show only at ≥ 1024),
`PassPlate({ answers })` (220 × 96, sets `porkVars(answers)` on its own root; the same structure as
ServePlate), `kitchenArt(name)` (the `withBase` path into `public/art/lab/kitchen/`).
`KitchenScene.tsx`: `PassSign({ className })` (the 「出餐口」 THE PASS plate, reused by
KitchenBackdrop).

The board, the assemble roast-shop paper and the brush sweep sit **outside** the `data-k-pork`
`<g>`, so that box covers only the piece. KitchenScene draws no station before a method is picked
and none in `mode="pass"`. Class hooks for QA: `.k-scene`, `.k-wrap`, `.k-room`, `.k-bench`,
`.k-dado`, `.k-counter`, `.k-backdrop`, `.k-backdrop__room`, `.k-station`, `.k-hatch`, `.k-flower`,
`.k-voice`, `.k-sign`, `.k-pass`, `.k-rail`, `.k-pork__brush-band`.

### questions group

The prep card is `<div class="lab-q lab-q--{field}">` (a flex column, the piece) ›
`<fieldset class="lab-q__set">` (legend still its FIRST child; the error, the options and Why?
inside it) + `<div class="lab-q__footer lab-bar">` as the card's last child, outside the fieldset:
Chrome does not reliably lay out a fieldset as a flex container, so the footer could not otherwise
sit at the card's bottom and stick to the viewport bottom on wide screens.

```ts
// QuestionStep.tsx — the prep card, panel on line1…line5 (C.2, C.3)
interface QuestionStepProps {
  field: LabField;
  children: ReactNode;         // the control RecipeLab composed: OptionCard × n | StepPills | GlazeControl
  error: boolean;              // render QUESTION_CONTROLS.error in #labIds(field).error
  writtenNote: string | null;  // visually hidden START of the legend ("Line 1 written: Pork belly.")
  answered: boolean;           // unlocks the Why? card
  editing: boolean;            // Previous line then cancels the edit
  onPrevious: () => void;
  reducedMotion: boolean;
}   // changed: no `menu` prop and no MenuDialog (the menu stays at the table, decision 0.11)
// Must: <fieldset> whose FIRST child is <legend id={labIds(field).legend} tabIndex={-1} data-lab-focus>
// with the text "Line N of 5: <question>" (the kicker .sr-only below 768); WHY[field] card (none
// when null; not rendered while "Pick one first" shows, 0.12); footer .lab-bar with Previous line
// (type=button; reads QUESTION_CONTROLS.cancelEdit "Don't change" while editing) and THE submit
// button "Write it down", sticky to the viewport bottom on wide. Never auto-advance. "Pick one
// first" (#…-error) sits ABOVE the options, next to where focus lands.

// OptionCard.tsx — lines 1, 2, 4 (one per LAB_OPTIONS entry)
interface OptionCardProps {
  option: LabOption;                 // input name = option.field, value = option.slug
  checked: boolean;
  onSelect: (value: string) => void;
  describedBy?: string;              // error id while "Pick one first" shows
  art?: ReactNode;                   // new: <OptionArt option/> in an aria-hidden .lab-option__art tile at
                                     // the start; with art: English label first, Cantonese after, a 20 px ring at the end (C.4)
}

// StepPills.tsx — line 3 (six radios name="marinate", not a slider), 2 × 3 grid
interface StepPillsProps {
  options: readonly LabOption<'marinate'>[];
  value: LabValue<'marinate'> | undefined;
  onSelect: (value: string) => void;
  describedBy?: string;
  renderIcon?: (option: LabOption<'marinate'>) => ReactNode;  // new: drawn in the circle's place (MarinateDial)
}   // accessible name starts with the visible text

// WhyCard.tsx — Why? (點解？) and every other fact card
interface WhyCardProps {
  facts: readonly Fact[];   // each keeps its LabStamp + source link; evidence null → no stamp, internal link via withBase
  summary?: Control;        // default QUESTION_CONTROLS.why
  locked?: boolean;         // shows QUESTION_CONTROLS.whyLocked instead of opening
  id?: string;
  className?: string;
}

// WaiterLine.tsx
interface WaiterLineProps {
  speaker?: 'waiter' | 'you' | 'kitchen';   // default waiter; kicker from SPEAKERS
  en: string;                                // accessible line
  yue?: string | null;                       // lang zh-HK, aria-hidden; word-break: keep-all
  tilt?: number;                             // degrees, decorative
  focusTarget?: boolean;                     // tabIndex -1 + data-lab-focus on the root
  note?: string | null;                      // new: visually hidden prefix of the accessible text
  variant?: 'strip' | 'caption';             // new: caption = the compact one-strip look (C.3); default strip
  className?: string;
}
```

### slip-glaze group

```ts
// OrderSlip.tsx
type SlipMode = 'blank' | 'live' | 'readback' | 'pressed';
interface OrderSlipProps {
  mode: SlipMode;   // blank: seat / your seat (aria-hidden) · live: on the kitchen rail · readback: inside ReadBack · pressed: serve/bill (aria-hidden, no buttons)
  answers: LabAnswers;
  current?: LabField | null;
  justWritten?: LabField | null;           // pen animation on that row
  onEditLine?: (field: LabField) => void;  // written rows become <button data-lab-row={field}> named
                                           // READBACK.editRow(field, option.label, slipWords(field, value).en).label:
                                           // the name holds the pen's English word (WCAG 2.5.3); SlipStrip passes
                                           // the same third argument; the bill's Change list calls it without it
  reducedMotion: boolean;
  className?: string;                      // "lab-slip--rail": the rail look (0°, fluid width ≥ 248, no glue strip)
}

// SlipStrip.tsx — the sticky strip in the kitchen (below 1024, and 1024–1279)
interface SlipStripProps {
  answers: LabAnswers;
  current: LabField | null;                 // aria-current="step"
  justWritten?: LabField | null;
  onEditLine: (field: LabField) => void;    // written cells: <button data-lab-row={field}>
  reducedMotion: boolean;
}

// GlazeControl.tsx — line 5
interface GlazeControlProps {
  value: Glaze;                    // starts at 'none' (valid)
  onSelect: (value: string) => void;
  announce: (message: string) => void;   // GLAZE.status[level] after each coat, GLAZE.wiped (0.14)
  onCoat?: () => void;             // new: once per coat the brush applies (not for the meter, not for Wipe)
  describedBy?: string;
  reducedMotion: boolean;
  skipToken: number;
}   // changed: no tray and no `red` prop (the hero pork shows the glaze)
// Must render <input type="hidden" name="glaze" value={value}>; brush = native button (hold = one
// coat per 600 ms, ignore e.repeat); meter role="slider" 0–3 with aria-valuetext; no failure state.
```

**Order slip ink.** Each written value carries `--ink-em` (from `inkLength`, widths measured in
LXGW WenKai TC); slip.css sizes the pen to its row through the `.lab-slip__value` container: full
size (`--slip-ink`) when the value fits on one line, else smaller on one line down to
`--slip-ink − 4px`, and only then two lines at that size. The rail look (`.lab-slip--rail`) is 0°,
the rail width − 24 (at least 248), no glue strip, 24 px of head room under the clip. On the
read-back slip the 改 tag takes no row space on hover devices (`--slip-ink` 24: it appears where
the tick is on hover / focus) and stays in the row on touch screens (`--slip-ink` 22). SlipStrip
imports `inkLength` too.

`glaze-colours.ts` holds only helpers: `GLAZE_SHINE`, `meatColour(red)` (nanru /
hongqu / colouring → `--color-food-lacquer`, annatto → `--color-food-glaze`, soy →
`--color-food-soy`, a new brown, D.1) and `trayVars(level, red)` → `--lab-meat` / `--lab-shine` /
`--lab-char` for any food art that follows the answers (ServePlate). `OrderSlip.tsx` also exports
`slipWords(field, value)` → `{ zh?, en }` (what the pen writes; also the clock's tag),
`inkLength(words)`, `Tick` and type `SlipWords`.

The read-back slip (`mode="readback"`) prints 堂食 DINE IN (`SLIP.dineIn`) on its table row and the
pencilled × 例牌 at the top right. The phone strip shows the circled number (plus the tick) on line 1
of a cell and, on line 2, the field name (CUT … GLAZE) while the line is empty, the handwritten value
once it is written.

### bill group

```ts
// ReadBack.tsx — panel at readback (no plate); focus target = the waiter's read-back line. On wide
// screens its .lab-bar ("That's right") is a sticky footer (B.1.9); the waiter line is ≥ 186 px tall
// (K7); on wide windows shorter than 780 px the slip prints at 1× (384 wide) so all five rows fit.
interface ReadBackProps {
  answers: CompleteLabAnswers;
  onEditLine: (field: LabField) => void;   // edit returns here with focus on [data-lab-row=field]
  onConfirm: () => void;                   // "That's right" inside a .lab-bar
  note?: string | null;                    // new: the waiter line's hidden prefix on arrival from the pass
  reducedMotion: boolean;
}

// ServeBeat.tsx — panel at serve (spans centre + right on wide screens)
interface ServeBeatProps {
  answers: CompleteLabAnswers;   // colour / shine via trayVars only; same picture for every result
  onCheck: () => void;           // "Check, please!"
  reducedMotion: boolean;
  skipToken: number;
}   // renders "Char siu's here!" (WaiterLine speaker 'waiter', SERVE.arrive, the focus target) and
    // <ServePlate answers arriving/>, which drops onto the glass (24 px, 350 ms); no board, no
    // cleaver, no chop (they are in the pass)

// ServePlate (named export of ServeBeat.tsx) — sets trayVars(glaze, red) on its own root
interface ServePlateProps { answers: CompleteLabAnswers; arriving?: boolean; className?: string }

// BillClipboard.tsx — bill region at bill and shareTable. When not readOnly it also renders an
// aria-hidden .lab-bill-table piece BEFORE .lab-clipboard: the milk tea and chopsticks of the bill
// (wide screens only, pointer-events none, hidden in forced colours).
interface BillClipboardProps {
  children: ReactNode;          // <Bill />
  readOnly?: boolean;           // share table: no stub
  onPlayAgain?: () => void;     // the PLAY AGAIN stub (button)
  reducedMotion: boolean;
}

// Bill.tsx (default export)
interface BillProps {
  answers: CompleteLabAnswers;
  stops: readonly LabStop[];
  result: LabResult<LabStop>;
  shareUrl: string;             // absolute, no view
  date: Date;                   // changed: the day the bill is printed; BILL.meta(date)
                                // prints dd/mm/yyyy and gives screen readers "1 December 2026"
  owner: 'mine' | 'friend';
}

// Bill.tsx (named export BillActions) — panel at bill; focus target = its h2
interface BillActionsProps {
  answers: CompleteLabAnswers;
  stops: readonly LabStop[];
  result: LabResult<LabStop>;
  shareUrl: string;
  recipesHref: string;
  onEditLine: (field: LabField) => void;   // "Change a line": edit returns to the bill
  onNewOrder: () => void;                  // "New order": fresh slip, focus line 1
  announce: (message: string) => void;
  changesOpen?: boolean;                   // new: open the Change list at mount (an edit returned here); replaces the module flag
  reducedMotion: boolean;
}

// ShareButton.tsx
interface ShareButtonProps { url: string; title: string; text: string; announce: (m: string) => void; className?: string }

// MarksDetails.tsx — bill region at readback; inside BillActions at bill
interface MarksDetailsProps { answers: CompleteLabAnswers; className?: string }
```

Bill details: the bill is a `<section>` named `BILL.label` ("Your bill") or, on the share table,
`SHARE_TABLE.billLabel` ("Your friend's bill"). Each line prints ONE stop number where a price would
be: the winner's when its recipe records that answer, else the first stop on the route that does,
else blank (`lineStop()` in Bill.tsx; hidden text `BILL.lineStop(region)`). "Same answers also
match" lists every stop tied with the winner (the next table included) and only appears on a tie.
BillActions' h2 is `BILL.heading(dish)` ("You made …"); its 斬料 note's summary is
`BILL.zaamLiuSummary`; each Change row is `aria-describedby` the h2, so the recomputed result is read.
Play again (the stub) and New order both call `onNewOrder` (fresh slip at line 1).

### copy (lab-copy.ts)

`KITCHEN = { heading, voice: Record<LabField, Say>, editing, passReady, passSign }`, each a `Say`
(`{ en, yue }`; F.1). Reused: `SERVE.chop` (the pass card and the read-back note), `SERVE.arrive`
(ServeBeat's focus target), `SEAT.waiter`. Every kitchen voice line is ≤ 8 English words; every new
Cantonese line is unreviewed (`YUE_REVIEWED = false`). There is no `KITCHEN.sendOut`: the pass has no
button.

`Run` also allows a **spoken run** `{ text, sr }` with no `lang`: `RichText` prints `text`
aria-hidden and gives screen readers `sr`; `plain()` returns `sr`. `MARKS.cross.fact.text` starts
with `spokenAs('×', 'This mark')`. Helpers: `regionInSentence(region)` ("the Philippines" mid-
sentence; a printed label that starts with its number is left alone),
`billDateLong(date)` ("1 December 2026"), `BILL.meta(date: Date | string)` (a Date gives the long
English date and keeps dd/mm/yyyy on the printed line). Removed: `STEPS`,
`TABLE_YUE`, the `DISH_STOP_IDS` export, `questionHeading`, `stopName`, `stopNo`, `stopNoLabel`,
`DOOR.neonAlt`, `DOOR.sceneAlt`, `SEAT.sceneAlt`, `SEAT.player`, `SHARE_TABLE.handAlt`,
`READBACK.tableLine`, `SERVE.sceneAlt`, `GLAZE.trayAlt`.

### core (for reference)

```ts
// RecipeLab.tsx (default export; the page mounts it client:visible)
interface RecipeLabProps {
  stops: LabStop[];                 // getLabStops(), already trimmed by toClientStop (§1)
  recipeCount: number;
  hrefs: { lab: string; recipes: string; stops: string };   // withBase paths
  menu?: ReactNode;                 // named slot "menu" (the seat's MenuDialog)
}
// StatusRegion.tsx: default <StatusRegion id? /> (static) and announce(message, id?)
// lab-state.ts: labReducer, initialFromUrl, restoreFromHistory, settleBack, readSnapshot, snapshotOf, ownFor,
// queryFor, hrefFor, historyModeFor, blockMsFor, skipWindowFor, phaseOf, placeOf, selectionFor,
// LAB_MOTION, labIds, cx, RichText, ControlLabel, LabStamp (all pure but the sessionStorage helpers).
```

## 6. Tests

`npm test` runs `node --test "tests/**/*.test.mjs"` on Node with type stripping (22.18+ / 24).
`tests/lab.test.mjs` covers the data, the URL (round trip, load rules, identical repeats of `v` and
`view` counting once), the matcher, `toClientStop` (client keys, no `why` in the island,
the same results on all 3,360 orders) and the reachability table. `tests/lab-copy.test.mjs` checks
every copy string for banned strings and the `KITCHEN` table word for word.
`tests/lab-state.test.mjs` covers every reducer action (the pass and `sendOut` included), the load
rules and `ownFor`, `readSnapshot` defaults, `restoreFromHistory` (pass / serve → read-back, the
order id), `queryFor`, every `historyModeFor` case above, `blockMsFor` / `skipWindowFor`,
`RichText`'s spoken runs, and replays whole games through a small history simulator (Back from the
bill, the pass, an open edit, a recomputed bill; Previous line then reload; a fresh slip after
Back / Forward; reloading the share table; a share link in a tab that has played; Back → Previous
line → Forward → Previous line; a slip fix, Previous line, Back; a link with a missing middle line) and `settleBack` on its own. Keep `lab-state.ts` erasable TypeScript so Node can
import it.

The end-to-end browser checks are listed under 'Tests and QA' in `docs/design-system.md`.

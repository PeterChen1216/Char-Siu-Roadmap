/**
 * RecipeLab (core) — the island root of Recipe Lab · Table 13 (/lab/). React, client:visible.
 * Order at the table, cook in the back kitchen (後廚), send the plate out through the pass
 * (出餐口), read back and pay at Table 13 (kitchen spec A, C.1, H.2).
 *
 * What it owns (design doc 互动游戏脚本, 游戏交互方式, 账单与 URL 分享, 键盘与读屏):
 * - the state machine (lab-state.ts: labReducer) and which component shows in which region;
 * - the ONE <form> of the game: lines 1–4 are named radios, line 5 a hidden `glaze` input,
 *   plus a hidden `v`. Written lines that are not on screen are echoed as hidden inputs, so
 *   new URLSearchParams(new FormData(form)) always holds the whole order;
 * - history (historyModeFor): push per written line, the line-5 write (the pass, then the
 *   read-back by replace), 啱晒 (serve, then the bill by replace), an edit opened from the
 *   read-back / bill, a fresh slip; Previous line and Don't change walk history back when the
 *   entry before is where they go; popstate restores an entry's step;
 * - load rules (empty / partial / invalid / complete + own or not; ownFor), the sessionStorage marker;
 * - the pass beat: no button; sendOut after LAB_MOTION.passTotal (passReduced under reduced
 *   motion), or at once on a pointer-down / Enter / Space anywhere on the page once the pass's
 *   input block is over (a press inside it is swallowed and skips nothing);
 * - same-document fragment links (the site's skip link): focus and scroll, no history entry;
 * - scroll alignment: on every kitchen step, and on arriving at the read-back, serve and the
 *   bill, the page scrolls so .lab sits at the top of the viewport (kitchen spec 0.7);
 * - focus: after every step change the step's [data-lab-focus] element (a legend, heading or
 *   waiter line; none in the pass) gets focus (preventScroll after an alignment); after an
 *   edit returns, the changed row [data-lab-row]; after "Pick one first", the first option;
 *   a load never moves focus;
 * - motion: matchMedia(prefers-reduced-motion) ▶ `reducedMotion` prop; the first click or
 *   Enter/Space after a step change finishes running animations (Element.getAnimations) and
 *   bumps `skipToken`; input is ignored for at most 450 ms after a step change (at least
 *   150 ms under reduced motion), and the 2nd / 3rd click of a multi-click never acts on the
 *   step the first one opened;
 * - the broken-link notice (once) and the status region messages (announce); the region is
 *   emptied on every step change after the load;
 * - fonts: Permanent Marker and the pen's face are fetched at hydration (the seat slip's "13").
 *
 * Props
 *   stops: LabStop[]           getLabStops() from the page (route order, numbered 00–08)
 *   recipeCount: number        number of recipes (door copy: "nine")
 *   hrefs: { lab, recipes, stops }   base-aware paths from the page
 *   menu?: ReactNode           named slot "menu": <UnderGlassMenu variant="dialog" /> for the seat's MenuDialog
 *
 * Regions (lab.css lays them out per data-phase; DOM order = phone order = Tab order):
 *   backdrop  the kitchen wall, counter and pass hatch (kitchen and pass; aria-hidden)
 *   strip     the slip strip (kitchen: phones and 1024–1279)
 *   hero      the workbench: KitchenScene (kitchen and pass)
 *   panel     the step's main scene (door spans the whole stage; serve spans centre + right)
 *   slip      the order slip (seat: on the table; kitchen ≥ 1280: on the ticket rail; serve /
 *             bill: under the glass on the left)
 *   bill      the clipboard (share table, bill) or the marks panel (read-back)
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { KITCHEN, READBACK, SERVE, SLIP, STATUS, YUE, writtenNote } from './lab-copy.ts';
import {
  DEFAULT_GLAZE,
  LAB_FIELDS,
  LAB_OPTIONS,
  isComplete,
  optionFor,
  type CompleteLabAnswers,
  type LabAnswers,
  type LabField,
  type LabOption,
  type LabStop,
} from './lab-data.ts';
import { result as matchResult } from './lab-match.ts';
import { parse, serialize } from './lab-url.ts';
import {
  ControlLabel,
  INITIAL_STATE,
  LAB_MOTION,
  blockMsFor,
  cx,
  fieldOfStep,
  historyModeFor,
  hrefFor,
  initialFromUrl,
  isLineStep,
  labIds,
  labReducer,
  lineNumberOf,
  ownFor,
  phaseOf,
  placeOf,
  readOwnFlag,
  readSnapshot,
  restoreFromHistory,
  selectionFor,
  settleBack,
  skipWindowFor,
  snapshotOf,
  writeOwnFlag,
  type HistoryMode,
  type HistorySnapshot,
  type LabAction,
  type LabPhase,
  type LabState,
  type LabStep,
} from './lab-state.ts';
import { announce } from './StatusRegion';
import Bill, { BillActions } from './Bill';
import BillClipboard from './BillClipboard';
import DoorScene from './DoorScene';
import GlazeControl from './GlazeControl';
import KitchenBackdrop from './KitchenBackdrop';
import KitchenPass from './KitchenPass';
import KitchenRail from './KitchenRail';
import KitchenScene from './KitchenScene';
import { MarinateDial, OptionArt } from './KitchenTools';
import MarksDetails from './MarksDetails';
import OptionCard from './OptionCard';
import OrderSlip from './OrderSlip';
import QuestionStep from './QuestionStep';
import ReadBack from './ReadBack';
import SeatScene from './SeatScene';
import ServeBeat from './ServeBeat';
import ShareTableScene from './ShareTableScene';
import SlipStrip from './SlipStrip';
import StepPills from './StepPills';
import WaiterLine from './WaiterLine';

export interface RecipeLabHrefs {
  /** withBase('/lab/') */
  lab: string;
  /** withBase('/recipes/') */
  recipes: string;
  /** withBase('/stops/') */
  stops: string;
}

export interface RecipeLabProps {
  stops: LabStop[];
  recipeCount: number;
  hrefs: RecipeLabHrefs;
  menu?: ReactNode;
}

type FocusRequest = { kind: 'step' } | { kind: 'row'; field: LabField } | { kind: 'option'; field: LabField };
type RegionName = 'backdrop' | 'strip' | 'hero' | 'panel' | 'slip' | 'bill';
/** What made a commit: the page load, a player action, or Back / Forward. */
type CommitSource = 'load' | 'user' | 'pop';

/** True when an edit returns to the table (read-back or bill). */
function returnsToTable(state: LabState): boolean {
  return state.editing !== null && !isLineStep(state.editing.returnTo);
}

/** Where focus goes after an action (null: leave it where it is). */
function focusFor(action: LabAction, prev: LabState, next: LabState): FocusRequest | null {
  if (action.type === 'write' && next.error) return { kind: 'option', field: next.error };
  // An edit opened from read-back or the bill returns focus to the row that was changed.
  if (prev.editing && returnsToTable(prev) && (action.type === 'write' || action.type === 'previous')) {
    return { kind: 'row', field: prev.editing.field };
  }
  if (action.type === 'dismissNotice') return { kind: 'step' };
  // The pass has no focus target: focus stays on the page until the read-back (H.2).
  if (next.step === 'pass') return null;
  return next.step !== prev.step ? { kind: 'step' } : null;
}

/** The snapshot of the history entry on screen, if the game wrote it. */
function currentSnapshot(): HistorySnapshot | null {
  try {
    return readSnapshot(window.history.state);
  } catch {
    return null;
  }
}

/** Write the address bar (never throws: a sandboxed frame may refuse history calls). */
function writeHistory(mode: 'push' | 'replace', state: LabState): void {
  try {
    const url = hrefFor(window.location.pathname, state);
    const current = readSnapshot(window.history.state);
    // A pushed entry remembers the step of the entry it was pushed from (Previous line walks
    // back to it); a replaced entry keeps where it came from.
    const snapshot = snapshotOf(state, mode === 'push' ? (current?.step ?? null) : (current?.from ?? null));
    // Every written line pushes, even when its value (and so the URL) did not change:
    // Back must always go back one line.
    if (mode === 'push') window.history.pushState(snapshot, '', url);
    else window.history.replaceState(snapshot, '', url);
  } catch {
    // The game still works; the URL just does not follow.
  }
}

/**
 * True when the middle of `el` (or of the label around it) is on screen and not under the
 * sticky strip, the sticky hero band or the fixed bar.
 */
function isUncovered(el: HTMLElement): boolean {
  const box = el.closest('label') ?? el;
  const rect = box.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
  const hit = document.elementFromPoint(x, y);
  return hit !== null && box.contains(hit);
}

/** Room kept between a revealed block and the viewport edge (the focus ring, 3 px + 2 px offset, fits). */
const REVEAL_PAD = 16;

/**
 * The block a focus target is shown with: its `[data-lab-reveal]` ancestor, from that ancestor's
 * top down to the bottom of the element its value selects (the bill: the action card from its
 * kicker down to Share, so the verdict, 斬料 and Share are on screen together). null for other
 * targets.
 */
function revealBlock(el: HTMLElement): { top: number; bottom: number } | null {
  const group = el.closest<HTMLElement>('[data-lab-reveal]');
  if (!group) return null;
  const end = group.dataset.labReveal ? group.querySelector<HTMLElement>(group.dataset.labReveal) : null;
  const top = Math.min(group.getBoundingClientRect().top, el.getBoundingClientRect().top);
  const bottom = Math.max((end ?? el).getBoundingClientRect().bottom, el.getBoundingClientRect().bottom);
  return { top, bottom };
}

/** True when a focus target is on screen: its revealed block in full (with room for the ring), else its middle (isUncovered). */
function isShown(el: HTMLElement): boolean {
  const block = revealBlock(el);
  if (!block) return isUncovered(el);
  const fits = block.bottom - block.top + 2 * REVEAL_PAD <= window.innerHeight;
  const rect = el.getBoundingClientRect();
  // A block taller than the screen counts as shown when the target itself is, near the top.
  if (!fits) return rect.top >= REVEAL_PAD && rect.bottom <= window.innerHeight - REVEAL_PAD && isUncovered(el);
  return block.top >= REVEAL_PAD - 1 && block.bottom <= window.innerHeight - REVEAL_PAD + 1 && isUncovered(el);
}

/**
 * Scroll a focus target that the alignment left off screen into view (H.2). A target with a
 * revealed block shows the whole block: its end REVEAL_PAD above the bottom edge (the bill's
 * clipboard stays in view above it, as in the table version), or, when the block is taller than
 * the screen, its top REVEAL_PAD below the top edge. Other targets: the nearest edge.
 */
function reveal(el: HTMLElement): void {
  const block = revealBlock(el);
  if (!block) {
    el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    return;
  }
  const room = window.innerHeight;
  // Too tall (a Change row far down the bill's card on a small phone): its top, but never so
  // far that the target itself drops below the bottom edge.
  const by =
    block.bottom - block.top + 2 * REVEAL_PAD <= room
      ? block.bottom + REVEAL_PAD - room
      : Math.max(block.top - REVEAL_PAD, el.getBoundingClientRect().bottom + REVEAL_PAD - room);
  if (Math.abs(by) >= 1) window.scrollBy({ top: by, behavior: 'instant' });
}

/** prefers-reduced-motion, live. false on the server and on the first client render. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

export default function RecipeLab({ stops, recipeCount, hrefs, menu }: RecipeLabProps) {
  const [state, setState] = useState<LabState>(INITIAL_STATE);
  const [loaded, setLoaded] = useState(false);
  const [moved, setMoved] = useState(false);
  const [skipToken, setSkipToken] = useState(0);
  /** Brush coats on line 5 since it opened (the hero's sweep); 0 after every step change. */
  const [coats, setCoats] = useState(0);
  /** The kitchen was entered from the table: the rail slip clips in. */
  const [arriving, setArriving] = useState(false);
  /** The read-back's hidden prefix on arrival from the pass ("Line 5 written: … Chop! Chop! Chop!"). */
  const [passNote, setPassNote] = useState<string | null>(null);
  /** An edit returned to the bill: BillActions opens with its Change list expanded. */
  const [changesOpen, setChangesOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  const rootRef = useRef<HTMLFormElement>(null);
  const stateRef = useRef<LabState>(INITIAL_STATE);
  const reducedRef = useRef(false);
  const focusRef = useRef<FocusRequest | null>(null);
  /** Scroll .lab to the top after this render (kitchen spec 0.7). */
  const alignRef = useRef(false);
  /** The last render was aligned: focus without scrolling. */
  const alignedRef = useRef(false);
  const blockUntil = useRef(0);
  const animUntil = useRef(0);
  const lastSearch = useRef('');
  /** The step the last acting click landed on. */
  const lastClickStep = useRef<LabStep | null>(null);
  /** timeStamp of the pointer-down that skipped the pass: its click must not act on the read-back. */
  const swallowClick = useRef<number | null>(null);
  /**
   * Previous line / Don't change walked history back: the state they meant, for the popstate
   * that follows (settleBack). `at` keeps a lost popstate from acting later.
   */
  const backIntent = useRef<{ want: LabState; hops: number; at: number } | null>(null);
  reducedRef.current = reducedMotion;

  /** Apply a new state: history, focus request, input block, skip window and scroll alignment. */
  const commit = useCallback(
    (next: LabState, mode: HistoryMode, focus: FocusRequest | null, source: CommitSource, action: LabAction | null = null) => {
      const prev = stateRef.current;
      stateRef.current = next;
      setState(next);
      if (mode === 'push' || mode === 'replace') writeHistory(mode, next);
      lastSearch.current = window.location.search;
      focusRef.current = focus;
      const stepChanged = next.step !== prev.step;
      if (stepChanged) {
        // The status region speaks for the step that showed it (the brush's coats, the wipe, a
        // copied link): clear it when the step changes, so the bill never keeps "Wiped off. No
        // glaze." for browse mode. Not on the load, whose broken-link notice must still sound.
        if (source !== 'load') announce('');
        const now = performance.now();
        blockUntil.current = now + blockMsFor(next.step, reducedRef.current);
        animUntil.current = now + skipWindowFor(next.step);
        setMoved(true);
        setCoats(0);
        setArriving(source !== 'load' && placeOf(prev.step) === 'table' && placeOf(next.step) === 'kitchen');
        const glaze = next.answers.glaze;
        setPassNote(
          action?.type === 'sendOut' && glaze !== undefined ? `${writtenNote('glaze', optionFor('glaze', glaze).label)} ${SERVE.chop.en}` : null,
        );
      }
      if (stepChanged || focus?.kind === 'row') setChangesOpen(focus?.kind === 'row' && next.step === 'bill');
      // Scroll alignment: a load into the kitchen; a step change into the kitchen, the read-back,
      // serve or the bill; and "Pick one first" in the kitchen. Never for a pick.
      const aligns = placeOf(next.step) === 'kitchen' || next.step === 'readback' || next.step === 'serve' || next.step === 'bill';
      if (source === 'load') alignRef.current = placeOf(next.step) === 'kitchen';
      else if (aligns && (stepChanged || (action?.type === 'write' && next.error !== null))) alignRef.current = true;
    },
    [],
  );

  const act = useCallback(
    (action: LabAction) => {
      const prev = stateRef.current;
      const next = labReducer(prev, action);
      if (next === prev) return;
      const mode = historyModeFor(action, prev, next, currentSnapshot());
      backIntent.current = null;
      if (mode === 'back') {
        // Previous line / Don't change: the entry before is where they go, so walk there and let
        // popstate restore it; settleBack checks it is what they meant.
        try {
          backIntent.current = { want: next, hops: 0, at: performance.now() };
          window.history.back();
          return;
        } catch {
          // No history to walk: apply the action in place.
          backIntent.current = null;
        }
      }
      if (action.type === 'write' && !next.error) writeOwnFlag();
      commit(next, mode === 'back' ? 'replace' : mode, focusFor(action, prev, next), 'user', action);
    },
    [commit],
  );

  // Load: read the URL once, clean it up, then follow Back / Forward.
  useEffect(() => {
    // The game places the page itself (scroll alignment); the browser's own restoration would
    // scroll back to an entry's old position after a Back, on top of the alignment.
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // Not allowed here: the browser keeps restoring; the alignment still runs first.
    }
    const snapshot = currentSnapshot();
    const parsed = parse(window.location.search);
    const next = initialFromUrl(parsed, ownFor(snapshot, readOwnFlag(), parsed.view), snapshot?.order ?? 0);
    commit(next, 'replace', null, 'load');
    if (next.notice === 'badLink') announce(STATUS.badLink.en);
    setLoaded(true);
    // Fetch the faces later steps need before they show: nothing on the door is set in
    // Permanent Marker, so the seat slip's "13" would first draw in a fallback face and swap
    // during the waiter's seat line. The pen's face is fetched with it (both display=swap).
    try {
      void document.fonts?.load('28px "Permanent Marker"', '13').catch(() => undefined);
      void document.fonts?.load('700 28px "LXGW WenKai TC"', '五花腩').catch(() => undefined);
    } catch {
      // No FontFaceSet here: the faces load when first used.
    }

    const onPopState = (event: PopStateEvent) => {
      const entry = readSnapshot(event.state);
      // A fragment-only navigation (the skip link) is not a game step.
      if (!entry && window.location.search === lastSearch.current) return;
      const prev = stateRef.current;
      const parsed = parse(window.location.search);
      let restored = restoreFromHistory(entry, parsed, ownFor(entry, readOwnFlag(), parsed.view), {
        draft: prev.draft,
        order: prev.order,
      });
      // The walk back of Previous line / Don't change: land on the step they meant.
      const intent = backIntent.current;
      backIntent.current = null;
      let rewrite = false;
      if (intent && performance.now() - intent.at < 3000) {
        const landing = settleBack(intent.want, restored, intent.hops, entry?.from != null);
        if (landing.again) {
          try {
            backIntent.current = { ...intent, hops: intent.hops + 1, at: performance.now() };
            window.history.back();
            return;
          } catch {
            backIntent.current = null;
            restored = intent.want;
            rewrite = true;
          }
        } else {
          restored = landing.state;
          rewrite = landing.rewrite;
        }
      }
      // Back out of a line opened from the read-back / bill: focus the row it was opened from.
      const row = prev.editing && returnsToTable(prev) && restored.step === prev.editing.returnTo ? prev.editing.field : null;
      const focus: FocusRequest | null = row ? { kind: 'row', field: row } : restored.step !== prev.step ? { kind: 'step' } : null;
      commit(restored, rewrite ? 'replace' : null, focus, 'pop');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [commit]);

  // The boot class hides the door while a link with answers is read (see the page).
  useEffect(() => {
    if (loaded) document.documentElement.classList.remove('lab-boot');
  }, [loaded]);

  // Mirror the step on the page wrapper (.lab) so the table, menus and layout can follow it.
  const phase: LabPhase = phaseOf(state.step);
  const place = placeOf(state.step);
  const field = fieldOfStep(state.step);
  const line = lineNumberOf(state.step);
  const editing = state.editing !== null;
  useLayoutEffect(() => {
    const host = rootRef.current?.closest<HTMLElement>('.lab');
    if (!host) return;
    host.dataset.step = state.step;
    host.dataset.phase = phase;
    host.dataset.place = place;
    if (line) host.dataset.line = String(line);
    else delete host.dataset.line;
    host.dataset.editing = editing ? 'true' : 'false';
    if (loaded) host.dataset.ready = 'true';
  }, [state.step, phase, place, line, editing, loaded]);

  // Scroll so .lab sits at the top of the viewport (after the mirror above, before paint).
  useLayoutEffect(() => {
    if (!alignRef.current) return;
    alignRef.current = false;
    const host = rootRef.current?.closest<HTMLElement>('.lab');
    if (!host) return;
    const top = host.getBoundingClientRect().top + window.scrollY;
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: 'instant' });
    alignedRef.current = true;
  }, [state]);

  // Move focus after the new step has rendered.
  useEffect(() => {
    const request = focusRef.current;
    const aligned = alignedRef.current;
    alignedRef.current = false;
    const root = rootRef.current;
    if (!request || !root) return;
    focusRef.current = null;
    const pick = (selector: string): HTMLElement | null =>
      Array.from(root.querySelectorAll<HTMLElement>(selector)).find((el) => el.getClientRects().length > 0) ?? null;
    let target: HTMLElement | null = null;
    if (request.kind === 'option') target = pick(`input[name="${request.field}"]`);
    if (request.kind === 'row') target = pick(`[data-lab-row="${request.field}"]`);
    target ??= pick('[data-lab-focus]');
    if (!target) return;
    if (!aligned) {
      target.focus();
      return;
    }
    // The page was just aligned: keep it there, unless the target is off screen or covered
    // (on phones the bill's verdict is under a clipboard taller than the screen: reveal() shows
    // it with 斬料 and Share, H.2). Checked again on the next frame, once the new step's layout
    // has settled (an edit returning under reduced motion can still move its row by a few px
    // after this effect), and once the step's entrance has played (the bill's clipboard drop),
    // unless the player has scrolled meanwhile.
    const el = target;
    el.focus({ preventScroll: true });
    if (!isShown(el)) reveal(el);
    let settledY = window.scrollY;
    const recheck = () => {
      if (document.activeElement !== el || Math.abs(window.scrollY - settledY) > 1 || isShown(el)) return;
      reveal(el);
      settledY = window.scrollY;
    };
    const frame = window.requestAnimationFrame(recheck);
    const timer = revealBlock(el) ? window.setTimeout(recheck, LAB_MOTION.drop + 100) : 0;
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [state]);

  // ---- skip and block ----------------------------------------------------
  const skip = useCallback(() => {
    const host = rootRef.current?.closest('.lab') ?? rootRef.current;
    host?.getAnimations({ subtree: true }).forEach((animation) => {
      try {
        animation.finish();
      } catch {
        // An infinite animation cannot finish; leave it.
      }
    });
    animUntil.current = 0;
    setSkipToken((token) => token + 1);
  }, []);

  // The pass beat: no button. Send the plate out when the beat ends, or at once on a
  // pointer-down / Enter / Space anywhere (focus is on the page: "Write it down" is gone) once
  // the pass's input block (blockMsFor('pass'): 450 ms, 150 under reduced motion) is over. A
  // press inside the block (the 2nd half of a double-click or double Enter on "Write it down")
  // is swallowed and skips nothing, so the chop is always seen (kitchen spec A.7).
  // Every press during the pass belongs to the pass: it never reaches the form's own skip and
  // block handlers (stopPropagation), whose skip would otherwise jump the chop to its end frame.
  const inPass = state.step === 'pass';
  useEffect(() => {
    if (!inPass) return;
    const sendOut = () => act({ type: 'sendOut' });
    const timer = window.setTimeout(sendOut, reducedMotion ? LAB_MOTION.passReduced : LAB_MOTION.passTotal);
    const blocked = () => performance.now() < blockUntil.current;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      if (blocked()) return;
      sendOut();
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      // No mousedown (which would move focus off the read-back's waiter line) and no click
      // (onClickCapture swallows it) on what replaces the pass.
      event.preventDefault();
      event.stopPropagation();
      swallowClick.current = event.timeStamp;
      if (blocked()) return;
      sendOut();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [inPass, reducedMotion, act]);

  // A press whose click will be blocked (the 2nd / 3rd press of a multi-click after its first
  // click changed the step, or any press inside the step's input block) must not move focus
  // either: its mousedown would take focus off the new step's target to the nearest focusable
  // ancestor (main#main). Document level, because such a press often lands outside the form
  // (the under-glass menu, a sheet footer). Keyboard presses never reach here.
  useEffect(() => {
    const onMouseDown = (event: globalThis.MouseEvent) => {
      const step = stateRef.current.step;
      const multi = event.detail > 1 && lastClickStep.current !== null && lastClickStep.current !== step;
      if (multi || performance.now() < blockUntil.current) event.preventDefault();
    };
    document.addEventListener('mousedown', onMouseDown, true);
    return () => document.removeEventListener('mousedown', onMouseDown, true);
  }, []);

  // Same-document fragment links (the site's "Skip to content", href="#main") would push a
  // history entry the game did not write: a later Back onto it could only restore from the URL
  // (bare /lab/#main = the door), and Previous line / Don't change could not walk past it. Do
  // what the browser does, without the entry: focus the target and scroll it into view (the
  // CSS scroll-behavior and html scroll-padding still apply). Without JS the link works natively.
  useEffect(() => {
    const onClick = (event: globalThis.MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || !link.hash || (link.target && link.target !== '_self')) return;
      if (link.origin !== window.location.origin || link.pathname !== window.location.pathname || link.search !== window.location.search) return;
      let id = link.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        // Not encoded: use as is.
      }
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  const onPointerDownCapture = (event: PointerEvent<HTMLFormElement>) => {
    if (swallowClick.current !== null && event.timeStamp !== swallowClick.current) swallowClick.current = null;
    if (performance.now() < animUntil.current) skip();
  };
  const onClickCapture = (event: MouseEvent<HTMLFormElement>) => {
    const block = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    // The click that ends the pointer-down which skipped the pass belongs to the pass.
    if (swallowClick.current !== null && event.detail > 0) {
      swallowClick.current = null;
      block();
      return;
    }
    // The 2nd / 3rd click of a double or triple tap never acts on the step the first one
    // opened, reduced motion included. Keyboard clicks have detail 0.
    const step = stateRef.current.step;
    if (event.detail > 1 && lastClickStep.current !== null && lastClickStep.current !== step) {
      block();
      return;
    }
    lastClickStep.current = step;
    if (performance.now() < blockUntil.current) block();
  };
  const onKeyDownCapture = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const now = performance.now();
    if (now < animUntil.current) skip();
    if (now < blockUntil.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  // ---- the form ----------------------------------------------------------
  /** "Write it down": the query comes from the form itself. */
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fieldOfStep(stateRef.current.step)) return;
    const query = new URLSearchParams(new FormData(event.currentTarget) as unknown as Record<string, string>);
    act({ type: 'write', answers: parse(query).answers });
  };
  /** Enter on a radio writes the line (and never submits the form natively). */
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    const target = event.target;
    if (event.key === 'Enter' && target instanceof HTMLInputElement && target.type === 'radio') {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  };

  // ---- callbacks for components -----------------------------------------
  const onEnter = useCallback(() => act({ type: 'enter' }), [act]);
  const onStart = useCallback(() => act({ type: 'start' }), [act]);
  const onOrderMine = useCallback(() => act({ type: 'orderMine' }), [act]);
  const onPrevious = useCallback(() => act({ type: 'previous' }), [act]);
  const onEditLine = useCallback((f: LabField) => act({ type: 'editLine', field: f }), [act]);
  const onConfirm = useCallback(() => act({ type: 'confirm' }), [act]);
  const onCheck = useCallback(() => act({ type: 'check' }), [act]);
  // Play again (the stub) and New order (再落單) both start a fresh slip at line 1.
  const onNewOrder = useCallback(() => act({ type: 'restart', to: 'line1' }), [act]);
  const onCoat = useCallback(() => setCoats((count) => count + 1), []);
  const select = (f: LabField) => (value: string) => act({ type: 'select', field: f, value });

  // ---- derived data --------------------------------------------------------
  const complete: CompleteLabAnswers | null = isComplete(state.answers) ? state.answers : null;
  const mine = useMemo(() => (complete ? matchResult(complete, stops) : null), [complete, stops]);
  const friendResult = useMemo(() => (state.friend ? matchResult(state.friend, stops) : null), [state.friend, stops]);
  const shareUrlOf = (answers: CompleteLabAnswers | null) => {
    if (!answers) return '';
    const path = `${hrefs.lab}?${serialize(answers)}`;
    return typeof window === 'undefined' ? path : new URL(path, window.location.origin).href;
  };
  // The bill's date. BILL.meta() takes the Date, so the English line reads "1 December 2026"
  // and the printed line dd/mm/yyyy.
  const billDay = new Date();
  const enter = moved ? 'lab-enter' : undefined;

  // ---- regions ---------------------------------------------------------------
  const scene = (key: string, content: ReactNode) => (
    <div key={key} className={cx('lab-scene', enter)}>
      {content}
    </div>
  );
  // Kitchen scenes are keyed by place, so the wall, the workbench and the rail persist from
  // line 1 through the pass (their CSS animations start on a class change, .lab-enter does not
  // replay); table scenes follow the phase; the panel follows the step.
  const sceneKey = place === 'kitchen' ? place : phase;

  let backdrop: ReactNode = null;
  let strip: ReactNode = null;
  let hero: ReactNode = null;
  let panel: ReactNode = null;
  let slip: ReactNode = null;
  let bill: ReactNode = null;

  switch (phase) {
    case 'door':
      panel = <DoorScene active recipeCount={recipeCount} recipesHref={hrefs.recipes} onEnter={onEnter} reducedMotion={reducedMotion} />;
      break;

    case 'seat':
      panel = <SeatScene onStart={onStart} menu={menu} reducedMotion={reducedMotion} />;
      slip = <OrderSlip mode="blank" answers={{}} reducedMotion={reducedMotion} />;
      break;

    case 'shareTable':
      if (state.friend && friendResult) {
        panel = <ShareTableScene friend={state.friend} result={friendResult} onOrderMine={onOrderMine} reducedMotion={reducedMotion} />;
        bill = (
          <BillClipboard readOnly reducedMotion={reducedMotion}>
            <Bill answers={state.friend} stops={stops} result={friendResult} shareUrl={shareUrlOf(state.friend)} date={billDay} owner="friend" />
          </BillClipboard>
        );
        slip = <OrderSlip mode="blank" answers={{}} reducedMotion={reducedMotion} />;
      }
      break;

    case 'kitchen': {
      if (!field) break;
      const ids = labIds(field);
      const describedBy = state.error === field ? ids.error : undefined;
      let control: ReactNode;
      if (field === 'marinate') {
        control = (
          <StepPills
            options={LAB_OPTIONS.marinate}
            value={selectionFor(state, 'marinate')}
            onSelect={select('marinate')}
            describedBy={describedBy}
            renderIcon={(option: LabOption<'marinate'>) => <MarinateDial value={option.slug} />}
          />
        );
      } else if (field === 'glaze') {
        control = (
          <GlazeControl
            value={selectionFor(state, 'glaze') ?? DEFAULT_GLAZE}
            onSelect={select('glaze')}
            announce={announce}
            describedBy={describedBy}
            reducedMotion={reducedMotion}
            skipToken={skipToken}
            onCoat={onCoat}
          />
        );
      } else {
        const value = selectionFor(state, field);
        control = (LAB_OPTIONS[field] as readonly LabOption[]).map((option) => (
          <OptionCard
            key={option.slug}
            option={option}
            checked={value === option.slug}
            onSelect={select(field)}
            describedBy={describedBy}
            art={<OptionArt option={option} />}
          />
        ));
      }
      const written = state.justWritten;
      const writtenValue = written ? state.answers[written] : undefined;
      const note = written && writtenValue !== undefined ? writtenNote(written, optionFor(written, writtenValue).label) : null;
      const picked = selectionFor(state, field);
      const selection = (picked === undefined ? {} : { [field]: picked }) as LabAnswers;
      const voice = state.editing ? KITCHEN.editing : KITCHEN.voice[field];

      backdrop = <KitchenBackdrop mode="line" reducedMotion={reducedMotion} />;
      strip = (
        <SlipStrip answers={state.answers} current={field} justWritten={state.justWritten} onEditLine={onEditLine} reducedMotion={reducedMotion} />
      );
      hero = (
        <KitchenScene
          mode="line"
          field={field}
          answers={state.answers}
          selection={selection}
          voice={<WaiterLine speaker="kitchen" tilt={1} en={voice.en} yue={voice.yue} />}
          coats={coats}
          reducedMotion={reducedMotion}
          skipToken={skipToken}
        />
      );
      panel = (
        <>
          <QuestionStep
            field={field}
            error={state.error === field}
            writtenNote={note}
            answered={picked !== undefined}
            editing={editing}
            onPrevious={onPrevious}
            reducedMotion={reducedMotion}
          >
            {control}
          </QuestionStep>
          {/* Phones and tablets: the voice line as a caption after the prep card (C.3). */}
          <WaiterLine speaker="kitchen" variant="caption" en={voice.en} yue={voice.yue} className="lab-compact-only" />
        </>
      );
      slip = (
        <KitchenRail mode="line" arriving={arriving} reducedMotion={reducedMotion}>
          <OrderSlip
            mode="live"
            className="lab-slip--rail"
            answers={state.answers}
            current={field}
            justWritten={state.justWritten}
            onEditLine={onEditLine}
            reducedMotion={reducedMotion}
          />
        </KitchenRail>
      );
      break;
    }

    case 'pass':
      if (complete) {
        backdrop = <KitchenBackdrop mode="pass" look={complete} reducedMotion={reducedMotion} />;
        hero = (
          <KitchenScene mode="pass" field={null} answers={complete} selection={{}} coats={coats} reducedMotion={reducedMotion} skipToken={skipToken} />
        );
        panel = <KitchenPass reducedMotion={reducedMotion} />;
        slip = (
          <KitchenRail mode="pass" arriving={false} reducedMotion={reducedMotion}>
            <OrderSlip
              mode="live"
              className="lab-slip--rail"
              answers={complete}
              current={null}
              justWritten={state.justWritten}
              reducedMotion={reducedMotion}
            />
          </KitchenRail>
        );
      }
      break;

    case 'readback':
      if (complete) {
        panel = (
          <ReadBack answers={complete} onEditLine={onEditLine} onConfirm={onConfirm} note={passNote} reducedMotion={reducedMotion} />
        );
        bill = <MarksDetails answers={complete} />;
      }
      break;

    case 'serve':
      if (complete) {
        // ServeBeat says "Char siu's here!" (its focus target) as the plate lands on the glass.
        panel = <ServeBeat answers={complete} onCheck={onCheck} reducedMotion={reducedMotion} skipToken={skipToken} />;
        slip = (
          <div className="lab-piece lab-piece--pressed">
            <OrderSlip mode="pressed" answers={complete} reducedMotion={reducedMotion} />
          </div>
        );
      }
      break;

    case 'bill':
      if (complete && mine) {
        const shareUrl = shareUrlOf(complete);
        const recap = READBACK.waiter(complete);
        panel = (
          <BillActions
            answers={complete}
            stops={stops}
            result={mine}
            shareUrl={shareUrl}
            recipesHref={hrefs.recipes}
            onEditLine={onEditLine}
            onNewOrder={onNewOrder}
            announce={announce}
            changesOpen={changesOpen}
            reducedMotion={reducedMotion}
          />
        );
        bill = (
          <BillClipboard onPlayAgain={onNewOrder} reducedMotion={reducedMotion}>
            <Bill answers={complete} stops={stops} result={mine} shareUrl={shareUrl} date={billDay} owner="mine" />
          </BillClipboard>
        );
        slip = (
          <>
            <WaiterLine en={recap.en} yue={recap.yue} tilt={1.5} />
            <div className="lab-piece lab-piece--pressed">
              <OrderSlip mode="pressed" answers={complete} reducedMotion={reducedMotion} />
            </div>
          </>
        );
      }
      break;
  }

  // Region wrappers are keyed by place as well as name: going from the kitchen to the table (the
  // pass → read-back, sent by a timer, not by input) inserts new table regions instead of moving
  // the kitchen's, so the browser counts no unexpected layout shift (CLS). Inside a place they
  // persist (the kitchen's from line 1 through the pass).
  const regionKey = (name: RegionName) => `${name}-${place}`;
  const regions: Record<RegionName, ReactNode> = {
    backdrop: backdrop && (
      <div key={regionKey('backdrop')} className="lab-region lab-region--backdrop" aria-hidden="true">
        {scene(sceneKey, backdrop)}
      </div>
    ),
    strip: strip && (
      <div key={regionKey('strip')} className="lab-region lab-region--strip">
        {strip}
      </div>
    ),
    hero: hero && (
      <div key={regionKey('hero')} className="lab-region lab-region--hero">
        {scene(sceneKey, hero)}
      </div>
    ),
    panel: (
      <div key={regionKey('panel')} className="lab-region lab-region--panel">
        {scene(state.step, panel)}
      </div>
    ),
    // In the kitchen (≥ 1280) the slip region scrolls its slip at 200 % text; Chrome then makes it
    // a tab stop when nothing in it is focusable (line 1), so it carries a name. A group, not a
    // region: the kitchen adds no landmark (H.3).
    slip: slip && (
      <div
        key={regionKey('slip')}
        className="lab-region lab-region--slip"
        role={phase === 'kitchen' ? 'group' : undefined}
        aria-label={phase === 'kitchen' ? SLIP.stripLabel : undefined}
      >
        {scene(sceneKey, slip)}
      </div>
    ),
    bill: bill && (
      <div key={regionKey('bill')} className="lab-region lab-region--bill">
        {scene(phase, bill)}
      </div>
    ),
  };
  // DOM order = reading and Tab order = the phone's visual order (contracts.md §4).
  const ORDER: Record<LabPhase, RegionName[]> = {
    door: ['panel'],
    seat: ['panel', 'slip'],
    shareTable: ['panel', 'bill', 'slip'],
    kitchen: ['backdrop', 'strip', 'hero', 'panel', 'slip'],
    pass: ['backdrop', 'hero', 'panel', 'slip'],
    readback: ['panel', 'bill'],
    serve: ['slip', 'panel'],
    bill: ['bill', 'panel', 'slip'],
  };

  // Written lines that are not the open question, so FormData always holds the whole order.
  const echoed = LAB_FIELDS.filter((f) => f !== field && state.answers[f] !== undefined);

  return (
    <form
      ref={rootRef}
      className="lab-play"
      method="get"
      action={hrefs.lab}
      noValidate
      data-step={state.step}
      data-phase={phase}
      data-place={place}
      onSubmit={onSubmit}
      onKeyDown={onKeyDown}
      onPointerDownCapture={onPointerDownCapture}
      onClickCapture={onClickCapture}
      onKeyDownCapture={onKeyDownCapture}
    >
      {/* The page's one h1, first in every phase (the door renders its own, visible). It is
          visually hidden (position absolute), so it is neither a grid nor a flex item. */}
      {phase !== 'door' && (
        <DoorScene active={false} recipeCount={recipeCount} recipesHref={hrefs.recipes} onEnter={onEnter} reducedMotion={reducedMotion} />
      )}
      <input type="hidden" name="v" value="1" />
      {echoed.map((f) => (
        <input key={f} type="hidden" name={f} value={state.answers[f]} />
      ))}
      {state.notice === 'badLink' && (
        <div className="lab-toast">
          <p className="t-small">
            {STATUS.badLink.en}{' '}
            <span className="lab-toast__yue" lang={YUE} aria-hidden="true">
              {STATUS.badLink.yue}
            </span>
          </p>
          <button type="button" className="lab-btn lab-btn--text" onClick={() => act({ type: 'dismissNotice' })}>
            <ControlLabel control={STATUS.dismiss} />
          </button>
        </div>
      )}
      {ORDER[phase].map((name) => regions[name])}
    </form>
  );
}

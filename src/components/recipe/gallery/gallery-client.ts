/**
 * Recipe gallery interactions (Figma: flip storyboard 170:427, interaction notes 171:583).
 *
 * - Each cover front is a <button aria-pressed>; click / tap / Enter / Space turns it over.
 *   The HTML ships it `disabled` without aria-pressed (no JS = nothing flips, no dead tab
 *   stops); setup enables it and sets aria-pressed="false".
 * - One cover open at a time: opening another turns the previous one back.
 * - "↺ Turn back" or Esc returns it. On open, focus goes to the back face itself (a region
 *   labelled by its title, tabindex -1), so the next Tab reaches its first control, Turn back,
 *   then Read the story and Cook it. On close, focus goes back to the front button.
 * - The face that is not showing is inert (not focusable, hidden from assistive tech).
 *   Nothing is inert in the HTML, so the no-JS fallback keeps its links usable.
 * - Below 1024px the turned-over card hangs under its string at string width (.is-wide); its
 *   position and the extra row height are measured here and kept up to date when the width
 *   changes.
 * - While the wall is off-screen, data-offscreen on [data-gallery] pauses the bulb twinkle.
 *
 * Markup hooks (HangingCover.astro / CoverBack.astro):
 *   [data-gallery] > [data-gallery-list] > li[data-hang] > [data-hang-in] >
 *     [data-swing] > [data-flip] > [data-flip-front] + [data-flip-back], and [data-hang-label]
 *   [data-flip-close] (Turn back, inside the back face)
 * Motion (flip, swing, twinkle, reduced motion) is all CSS; this file only toggles state.
 */

/** Below this an open card hangs under its string (HangingCover's phone breakpoint is 767.98px). */
const WIDE_QUERY = '(max-width: 1023.98px)';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
/** Fallback for --wide-gap on [data-gallery-list] (RecipeGallery.astro: --space-24). */
const WIDE_GAP_FALLBACK = 24;
/** Widest a hanging-under card gets on tablets (the phone string is narrower). */
const WIDE_MAX = 520;

interface Parts {
  cell: HTMLElement;
  inner: HTMLElement;
  swing: HTMLElement;
  flip: HTMLElement;
  front: HTMLButtonElement;
  back: HTMLElement;
  label: HTMLElement | null;
}

function partsOf(cell: HTMLElement): Parts | null {
  const inner = cell.querySelector<HTMLElement>('[data-hang-in]');
  const swing = cell.querySelector<HTMLElement>('[data-swing]');
  const flip = cell.querySelector<HTMLElement>('[data-flip]');
  const front = cell.querySelector<HTMLButtonElement>('[data-flip-front]');
  const back = cell.querySelector<HTMLElement>('[data-flip-back]');
  const label = cell.querySelector<HTMLElement>('[data-hang-label]');
  if (!inner || !swing || !flip || !front || !back) {
    console.warn('[recipe gallery] a cover is missing its data-* hooks; it will not flip.', cell);
    return null;
  }
  return { cell, inner, swing, flip, front, back, label };
}

function setupGallery(gallery: HTMLElement) {
  if (gallery.dataset.galleryReady) return;
  gallery.dataset.galleryReady = 'true';

  const list = gallery.querySelector<HTMLElement>('[data-gallery-list]');
  if (!list) return;
  const cells = Array.from(list.querySelectorAll<HTMLElement>('[data-hang]'));
  const parts = new Map<HTMLElement, Parts>();
  for (const cell of cells) {
    const p = partsOf(cell);
    if (!p) continue;
    parts.set(cell, p);
    p.back.inert = true;
    p.back.tabIndex = -1; // focus target on open (set here so the no-JS page keeps plain HTML)
    p.front.setAttribute('aria-pressed', 'false');
    p.front.disabled = false; // disabled in the HTML: without JS nothing flips
  }

  const wideGap = () => {
    const gap = parseFloat(getComputedStyle(list).getPropertyValue('--wide-gap'));
    return Number.isFinite(gap) ? gap : WIDE_GAP_FALLBACK;
  };

  const wide = window.matchMedia(WIDE_QUERY);
  const reduced = window.matchMedia(REDUCED_QUERY);
  let open: Parts | null = null;

  const clearWide = (p: Parts) => {
    p.cell.classList.remove('is-wide');
    for (const name of ['--wide-top', '--wide-left', '--wide-w', '--wide-pad']) p.cell.style.removeProperty(name);
  };

  /**
   * Hang the open card under its string, as wide as the string (up to WIDE_MAX).
   * The open cell's own box already holds the turned-over back, so its resting bottom is
   * rebuilt from its parts (twine, eyelet, front, label); offset* ignore the swing's tilt.
   */
  const layoutWide = (p: Parts) => {
    clearWide(p);
    const cellBox = p.cell.getBoundingClientRect();
    const innerBox = p.inner.getBoundingClientRect();
    const swingX = innerBox.left + p.swing.offsetLeft;
    const swingY = innerBox.top + p.swing.offsetTop;
    const label = p.label;
    const labelH = label ? label.offsetHeight + parseFloat(getComputedStyle(label).marginTop) : 0;
    // resting bottom of this cell: twine + eyelet (= flip.offsetTop in the swing), cover, label
    let rowBottom = swingY + p.flip.offsetTop + p.front.offsetHeight + labelH;
    // the string's lowest point: the tallest other cell on the same row
    for (const other of cells) {
      if (other === p.cell) continue;
      const box = other.getBoundingClientRect();
      if (Math.abs(box.top - cellBox.top) < 2) rowBottom = Math.max(rowBottom, box.bottom);
    }
    const listBox = list.getBoundingClientRect();
    const stringW = list.clientWidth;
    const width = Math.min(stringW, WIDE_MAX);
    const centre = swingX + p.swing.offsetWidth / 2;
    const left = Math.min(Math.max(centre - width / 2, listBox.left), listBox.left + stringW - width);
    const top = Math.round(rowBottom + wideGap() - swingY);

    p.cell.style.setProperty('--wide-top', `${top}px`);
    p.cell.style.setProperty('--wide-left', `${Math.round(left - swingX)}px`);
    p.cell.style.setProperty('--wide-w', `${width}px`);
    p.cell.classList.add('is-wide');
    // grow the row so the next string moves down under the card
    const cardBottom = swingY + top + p.flip.offsetHeight;
    const cellBottom = p.cell.getBoundingClientRect().bottom;
    p.cell.style.setProperty('--wide-pad', `${Math.max(0, Math.ceil(cardBottom - cellBottom))}px`);
  };

  const scrollIntoViewIfNeeded = (el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    if (box.top >= 0 && box.bottom <= window.innerHeight) return;
    el.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
  };

  const close = (p: Parts, restoreFocus: boolean) => {
    p.cell.classList.remove('is-open');
    clearWide(p);
    p.front.setAttribute('aria-pressed', 'false');
    p.back.inert = true;
    p.front.inert = false;
    if (open === p) open = null;
    if (restoreFocus) {
      p.front.focus({ preventScroll: true });
      scrollIntoViewIfNeeded(p.front);
    }
  };

  const openCell = (p: Parts) => {
    if (open === p) return;
    if (open) close(open, false);
    open = p;
    p.cell.classList.add('is-open');
    p.front.setAttribute('aria-pressed', 'true');
    p.back.inert = false;
    p.front.inert = true;
    if (wide.matches) layoutWide(p);
    p.back.focus({ preventScroll: true });
    scrollIntoViewIfNeeded(p.back);
  };

  gallery.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const front = target?.closest<HTMLElement>('[data-flip-front]');
    if (front) {
      const p = parts.get(front.closest<HTMLElement>('[data-hang]')!);
      if (p) openCell(p);
      return;
    }
    const turnBack = target?.closest<HTMLElement>('[data-flip-close]');
    if (turnBack) {
      const p = parts.get(turnBack.closest<HTMLElement>('[data-hang]')!);
      if (p) close(p, true);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open || event.defaultPrevented) return;
    const active = document.activeElement;
    const focusWasInside = !active || active === document.body || open.cell.contains(active);
    close(open, focusWasInside);
  });

  // keep the hanging-under card in place when the layout changes
  let frame = 0;
  const relayout = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!open) return;
      if (wide.matches) layoutWide(open);
      else clearWide(open);
    });
  };
  wide.addEventListener('change', relayout);
  // Only a change of width moves the strings. Phones fire `resize` whenever the URL bar shows
  // or hides while scrolling; skip those (they change the height only).
  let lastWidth = window.innerWidth;
  window.addEventListener(
    'resize',
    () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      relayout();
    },
    { passive: true },
  );
  if ('fonts' in document) document.fonts.ready.then(relayout).catch(() => {});

  // pause the bulb twinkle while the wall is off-screen (FairyString.astro)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      gallery.toggleAttribute('data-offscreen', !entry.isIntersecting);
    }).observe(gallery);
  }
}

/** Wire up every gallery on the page (safe to call more than once). */
export function initGallery(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-gallery]').forEach(setupGallery);
}

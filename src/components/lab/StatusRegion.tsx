/**
 * StatusRegion (core). The page's one polite live region, rendered on the SERVER by
 * src/pages/lab/index.astro (no client directive), so it exists before any update
 * (design doc 键盘与读屏: 首屏就放好一个 role="status"、aria-live="polite" 的区域).
 *
 * It only announces three things (doc): the brush's coats (GlazeControl; "Wiped off. No
 * glaze." counts as one of them, since the wipe resets the coat count the brush announces:
 * kitchen spec decision 0.14), "Link copied" and its fallback
 * (ShareButton), and the broken-link notice (RecipeLab). The glaze meter speaks through its
 * aria-valuetext; written lines speak through the next legend; the kitchen's picture (the pork
 * on the board) is never announced, and the pass beat speaks through the read-back's waiter
 * line ("Line 5 written: … Chop! Chop! Chop!").
 *
 * Contract
 *   <StatusRegion id?: string />            static markup, visually hidden
 *   announce(message: string, id?: string)  replace the region's text (an empty string
 *                                           clears it); the same message twice is
 *                                           announced twice. Components receive it as the
 *                                           `announce` prop; they never import it.
 */
export const STATUS_ID = 'lab-status';

interface StatusRegionProps {
  id?: string;
}

export default function StatusRegion({ id = STATUS_ID }: StatusRegionProps) {
  return <div id={id} className="sr-only lab-status" role="status" aria-live="polite" aria-atomic="true" />;
}

let pending: number | undefined;

/** Put `message` in the live region. Clears first so a repeated message is read again. */
export function announce(message: string, id: string = STATUS_ID): void {
  if (typeof document === 'undefined') return;
  const region = document.getElementById(id);
  if (!region) return;
  if (pending !== undefined) window.clearTimeout(pending);
  region.textContent = '';
  if (!message) return;
  // A short gap after clearing makes screen readers treat the text as new.
  pending = window.setTimeout(() => {
    region.textContent = message;
    pending = undefined;
  }, 60);
}

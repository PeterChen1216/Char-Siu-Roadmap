/**
 * MenuDialog (table group) — the seat's menu (doc 手机流程「睇餐牌」), design spec a.20.
 * Contract: contracts.md.
 *
 * Props
 *   children?: ReactNode        the menu sheets: <UnderGlassMenu variant="dialog" /> passed by
 *                               the page through the island's `menu` slot (RecipeLab ▶ SeatScene ▶
 *                               here; the kitchen has no menu, decision 0.11). Static HTML;
 *                               rendered as given.
 *   triggerClassName?: string   extra classes for the "See the menu" button (e.g. 'lab-btn--sm',
 *                               'lab-btn--block', or a class the caller hides at some widths)
 *
 * Renders the trigger <button type="button" aria-haspopup="dialog"> (MENU.open: "See the menu"
 * + aria-hidden 睇餐牌) and a native <dialog> opened with showModal(), which makes the rest of
 * the page inert and closes on Esc. The dialog is labelled by its h2 (MENU.dialogHeading: "Menu"
 * + aria-hidden 餐牌); its sticky header holds the Close button (MENU.close), which gets focus
 * first. A click on the backdrop closes it too. On every close (button, Esc, backdrop) focus goes
 * back to the trigger: browsers do not do that for us. While it is open the page behind does not
 * scroll (table.css, html:has()). No touch-action: none, so pinch zoom stays.
 *
 * Callers hide the trigger, never the wrapper of the <dialog> (a modal dialog
 * inside a display: none parent has no box but still makes the page inert). As a second guard,
 * when the viewport changes (a tablet turned to landscape, a window widened) and the trigger or
 * the dialog no longer renders, the dialog closes itself, and focus goes to the step's focus
 * target ([data-lab-focus]) instead of the hidden trigger.
 */
import { useCallback, useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { MENU, YUE } from './lab-copy.ts';
import { ControlLabel, cx } from './lab-state.ts';

export interface MenuDialogProps {
  children?: ReactNode;
  triggerClassName?: string;
}

export default function MenuDialog({ children, triggerClassName }: MenuDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const open = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    try {
      dialog.showModal();
    } catch {
      // showModal() throws if the dialog is not connected or already open as non-modal.
      dialog.setAttribute('open', '');
    }
    dialog.scrollTop = 0;
  }, []);

  const close = useCallback(() => {
    dialogRef.current?.close();
  }, []);

  // Focus goes back to the trigger after any close (Close button, Esc, backdrop). If the layout
  // hid the trigger meanwhile, the step's own focus target takes it (never <body>).
  const onClose = useCallback(() => {
    const trigger = triggerRef.current;
    // Unmounted with the scene (Back): RecipeLab moves focus for the new step.
    if (!trigger?.isConnected) return;
    if (trigger.getClientRects().length > 0) {
      trigger.focus();
      return;
    }
    const scope = trigger.closest('form') ?? document;
    const target = Array.from(scope.querySelectorAll<HTMLElement>('[data-lab-focus]')).find((el) => el.getClientRects().length > 0);
    target?.focus();
  }, []);

  // A click whose target is the <dialog> itself, outside its box, is a click on ::backdrop.
  const onDialogClick = useCallback((event: MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  }, []);

  // If a viewport change hides the trigger (or the dialog's own box) while the dialog is open,
  // close it, so the page never stays inert behind a menu nobody can see.
  useEffect(() => {
    const check = () => {
      const dialog = dialogRef.current;
      const trigger = triggerRef.current;
      if (!dialog?.open) return;
      if (dialog.getClientRects().length === 0 || !trigger || trigger.getClientRects().length === 0) dialog.close();
    };
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // If the scene unmounts while the dialog is open (Back button), close it cleanly.
  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={cx('lab-btn', 'lab-btn--secondary', 'lab-menu-trigger', triggerClassName)}
        aria-haspopup="dialog"
        onClick={open}
      >
        <ControlLabel control={MENU.open} />
      </button>
      <dialog ref={dialogRef} className="lab-menu-dialog" aria-labelledby={titleId} onClose={onClose} onClick={onDialogClick}>
        <div className="lab-menu-dialog__head">
          <h2 id={titleId} className="lab-menu-dialog__title t-h3">
            {MENU.dialogHeading.en}{' '}
            <span className="lab-menu-dialog__yue" lang={YUE} aria-hidden="true">
              {MENU.dialogHeading.yue}
            </span>
          </h2>
          <button type="button" className="lab-btn lab-btn--secondary lab-btn--sm lab-menu-dialog__close" onClick={close}>
            <ControlLabel control={MENU.close} />
          </button>
        </div>
        <div className="lab-menu-dialog__body">{children}</div>
      </dialog>
    </>
  );
}
